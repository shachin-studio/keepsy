// Keepsy for Chrome - background service worker.
// Watches network traffic for video files and streams, keeps a list per tab,
// and hands videos to the Keepsy desktop app through native messaging.

const HOST = "studio.shachin.keepsy";
const INSTALL_URL = "https://shachin-studio.github.io/keepsy/";
const MAX_ITEMS = 30;

// The Chrome Web Store doesn't allow YouTube downloading in extensions,
// so Keepsy for Chrome stays out of YouTube completely.
const BLOCKED_HOSTS = /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com|googlevideo\.com|ytimg\.com)$/i;

const MEDIA_EXT = /\.(m3u8|mpd|mp4|m4v|webm|mov|mkv|flv|ogv|3gp|mp3|m4a|aac|ogg|oga|opus|wav|flac)(?:[?#]|$)/i;
const SEGMENT_HINT = /\.(ts|m4s|m4f|cmfv|cmfa|vtt|webvtt|srt)(?:[?#]|$)|[/_-](seg|segment|chunk|frag|fragment)[-_]?\d+|\/range\/|[?&](range|bytes)=/i;

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

export function isBlocked(url) {
  return BLOCKED_HOSTS.test(hostOf(url));
}

function header(list, name) {
  const h = (list || []).find((x) => x.name.toLowerCase() === name);
  return h ? h.value : "";
}

function classify(url, contentType) {
  const ct = (contentType || "").toLowerCase().split(";")[0].trim();
  if (/\.m3u8(?:[?#]|$)/i.test(url) || /mpegurl/.test(ct)) return "hls";
  if (/\.mpd(?:[?#]|$)/i.test(url) || ct === "application/dash+xml") return "dash";
  if (SEGMENT_HINT.test(url)) return null;
  if (ct.startsWith("video/") || ct.startsWith("audio/")) return "file";
  if (MEDIA_EXT.test(url) && !/^(text|image)\//.test(ct)) return "file";
  return null;
}

function fullSize(responseHeaders) {
  const range = header(responseHeaders, "content-range"); // bytes 0-1023/123456
  const m = range.match(/\/(\d+)\s*$/);
  if (m) return Number(m[1]);
  const len = Number(header(responseHeaders, "content-length"));
  return Number.isFinite(len) && len > 0 ? len : null;
}

function nameFromUrl(url) {
  try {
    const u = new URL(url);
    const last = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || u.hostname);
    return last.length > 60 ? last.slice(0, 57) + "…" : last;
  } catch {
    return url.slice(0, 60);
  }
}

// ---------------------------------------------------------------- per-tab storage

const key = (tabId) => `tab:${tabId}`;

async function getItems(tabId) {
  const r = await chrome.storage.session.get(key(tabId));
  return r[key(tabId)] || [];
}

async function setItems(tabId, items) {
  await chrome.storage.session.set({ [key(tabId)]: items });
  const n = items.length;
  chrome.action.setBadgeText({ tabId, text: n ? String(n) : "" }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color: "#8B5CF6" }).catch(() => {});
}

async function clearTab(tabId) {
  await chrome.storage.session.remove(key(tabId));
  chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {});
}

// Referer / Origin the page used for each media request (kept briefly in memory).
const requestHeaders = new Map();

chrome.webRequest.onSendHeaders.addListener(
  (d) => {
    if (d.tabId < 0) return;
    const referer = header(d.requestHeaders, "referer");
    const origin = header(d.requestHeaders, "origin");
    if (referer || origin) {
      requestHeaders.set(d.requestId, { referer, origin });
      if (requestHeaders.size > 500) requestHeaders.delete(requestHeaders.keys().next().value);
    }
  },
  { urls: ["http://*/*", "https://*/*"], types: ["media", "xmlhttprequest", "other", "object"] },
  ["requestHeaders", "extraHeaders"],
);

chrome.webRequest.onHeadersReceived.addListener(
  (d) => {
    if (d.tabId < 0 || d.statusCode >= 400) return;
    if (isBlocked(d.url) || (d.initiator && isBlocked(d.initiator))) return;
    const kind = classify(d.url, header(d.responseHeaders, "content-type"));
    if (!kind) return;
    const size = fullSize(d.responseHeaders);
    if (kind === "file" && size != null && size < 200 * 1024) return; // icons, previews, ads
    const sent = requestHeaders.get(d.requestId) || {};
    requestHeaders.delete(d.requestId);
    addItem(d.tabId, {
      url: d.url,
      kind,
      size,
      name: nameFromUrl(d.url),
      referer: sent.referer || "",
      origin: sent.origin || "",
      time: Date.now(),
    });
  },
  { urls: ["http://*/*", "https://*/*"], types: ["media", "xmlhttprequest", "other", "object"] },
  ["responseHeaders"],
);

let queue = Promise.resolve();
function addItem(tabId, item) {
  // Serialize writes so quick bursts of requests don't overwrite each other.
  queue = queue.then(async () => {
    const items = await getItems(tabId);
    const base = item.url.split("#")[0];
    const existing = items.find((x) => x.url.split("#")[0] === base);
    if (existing) {
      if (item.size && (!existing.size || item.size > existing.size)) existing.size = item.size;
    } else {
      items.unshift(item);
      if (items.length > MAX_ITEMS) items.length = MAX_ITEMS;
    }
    await setItems(tabId, items);
  });
  return queue;
}

chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === "loading" && info.url) clearTab(tabId);
});
chrome.tabs.onRemoved.addListener((tabId) => clearTab(tabId));

// ---------------------------------------------------------------- choosing what to send

const RANK = { hls: 3, dash: 2, file: 1 };

/** Best guess for "the" video on a page: a stream manifest first, then the biggest file. */
export function pickBest(items) {
  return [...items].sort((a, b) => (RANK[b.kind] - RANK[a.kind]) || ((b.size || 0) - (a.size || 0)) || (a.time - b.time))[0] || null;
}

function buildPayload(tab, item, extra = {}) {
  const headers = {};
  if (item) {
    headers.Referer = item.referer || extra.frameUrl || tab.url;
    if (item.origin) headers.Origin = item.origin;
    headers["User-Agent"] = navigator.userAgent;
  }
  return {
    pageUrl: tab.url,
    pageTitle: tab.title,
    frameUrl: extra.frameUrl && extra.frameUrl !== tab.url ? extra.frameUrl : undefined,
    mediaUrl: item ? item.url : undefined,
    mediaType: item ? item.kind : undefined,
    headers: item ? headers : undefined,
    // The user picked this exact video: download it, not whatever the page offers first.
    preferMedia: !!(item && extra.preferMedia),
  };
}

// ---------------------------------------------------------------- native messaging

function sendNative(message) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendNativeMessage(HOST, message, (reply) => {
        const err = chrome.runtime.lastError;
        if (err) {
          const missing = /not found|host not found|specified native messaging host/i.test(err.message || "");
          resolve({ ok: false, notInstalled: missing, error: err.message });
        } else {
          resolve(reply || { ok: false, error: "No answer from Keepsy" });
        }
      });
    } catch (e) {
      resolve({ ok: false, error: String(e) });
    }
  });
}

async function sendToKeepsy(tab, item, extra) {
  if (!tab || !tab.url || isBlocked(tab.url)) {
    return { ok: false, blocked: true, error: "Keepsy for Chrome doesn't work on YouTube." };
  }
  const reply = await sendNative({ type: "download", payload: buildPayload(tab, item, extra) });
  if (reply.notInstalled) chrome.tabs.create({ url: INSTALL_URL });
  return reply;
}

// ---------------------------------------------------------------- messages from popup / content

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    if (msg.type === "state") {
      const tab = await chrome.tabs.get(msg.tabId);
      const items = await getItems(msg.tabId);
      const keepsy = await sendNative({ type: "ping" });
      sendResponse({ tab: { url: tab.url, title: tab.title }, blocked: isBlocked(tab.url || ""), items, keepsy });
    } else if (msg.type === "download-item") {
      const tab = await chrome.tabs.get(msg.tabId);
      const items = await getItems(msg.tabId);
      const item = msg.url ? items.find((x) => x.url === msg.url) || null : pickBest(items);
      sendResponse(await sendToKeepsy(tab, item, { preferMedia: !!msg.url }));
    } else if (msg.type === "download-video") {
      // From the button on a video.
      const tab = sender.tab;
      const items = tab ? await getItems(tab.id) : [];
      let item = null;
      if (msg.src && /^https?:/i.test(msg.src)) {
        item = items.find((x) => x.url === msg.src) || { url: msg.src, kind: classify(msg.src, "") || "file", referer: msg.frameUrl, origin: "" };
      } else {
        item = pickBest(items);
      }
      // Several videos on the page and this one has a real file: send exactly this one.
      const preferMedia = !!(msg.src && msg.videoCount > 1);
      sendResponse(await sendToKeepsy(tab, item, { frameUrl: msg.frameUrl, preferMedia }));
    } else if (msg.type === "open-install") {
      chrome.tabs.create({ url: INSTALL_URL });
      sendResponse({ ok: true });
    }
  })();
  return true; // async response
});

// ---------------------------------------------------------------- right-click menu

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "keepsy-download",
      title: "Download video with Keepsy",
      contexts: ["video", "audio", "page", "frame", "link"],
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "keepsy-download" || !tab) return;
  const items = await getItems(tab.id);
  let item = null;
  const src = info.srcUrl || (info.linkUrl && classify(info.linkUrl, "") ? info.linkUrl : null);
  if (src && /^https?:/i.test(src)) item = { url: src, kind: classify(src, "") || "file", referer: info.frameUrl || tab.url };
  else item = pickBest(items);
  sendToKeepsy(tab, item, { frameUrl: info.frameUrl, preferMedia: !!src });
});
