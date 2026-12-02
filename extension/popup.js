const $ = (id) => document.getElementById(id);

const KIND_LABEL = { hls: "HLS", dash: "DASH", file: "FILE" };

function formatBytes(n) {
  if (!n) return "";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)} ${u[i]}`;
}

function kindOf(item) {
  if (item.kind !== "file") return KIND_LABEL[item.kind];
  const ext = (item.name.match(/\.([a-z0-9]{2,4})$/i) || [])[1];
  return ext ? ext.toUpperCase() : "FILE";
}

const ICON_DOWN = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v12m0 0-5-5m5 5 5-5M5 20h14"/></svg>`;
const ICON_CHECK = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>`;

async function main() {
  // ?tabId= lets the popup be opened as a page for testing; normally it's the active tab.
  const forced = Number(new URLSearchParams(location.search).get("tabId"));
  const [tab] = forced ? [await chrome.tabs.get(forced)] : await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  const state = await chrome.runtime.sendMessage({ type: "state", tabId: tab.id });

  const status = $("status");
  if (state.keepsy && state.keepsy.ok) {
    status.textContent = `Connected to Keepsy ${state.keepsy.version}`;
    status.className = "status ok";
  } else {
    status.textContent = "Keepsy app not found";
    status.className = "status bad";
  }

  if (state.blocked) {
    $("blocked").hidden = false;
    return;
  }
  if (!state.keepsy || !state.keepsy.ok) {
    $("install").hidden = false;
    $("get-app").onclick = () => chrome.runtime.sendMessage({ type: "open-install" });
  }

  const web = /^https?:/i.test(state.tab.url || "");
  if (web) {
    $("actions").hidden = false;
    $("page-hint").textContent = "Keepsy checks the page and lets you pick the quality.";
    $("download-page").disabled = !(state.keepsy && state.keepsy.ok);
    $("download-page").onclick = async () => {
      const btn = $("download-page");
      btn.disabled = true;
      const r = await chrome.runtime.sendMessage({ type: "download-item", tabId: tab.id });
      if (r && r.ok) window.close();
      else {
        btn.disabled = false;
        $("page-hint").textContent = (r && r.error) || "Couldn't reach Keepsy.";
      }
    };
  }

  const items = state.items || [];
  if (items.length === 0) {
    $("empty").hidden = !web;
    return;
  }
  $("found").hidden = false;
  $("count").textContent = `· ${items.length}`;
  const list = $("list");
  for (const item of items) {
    const li = document.createElement("li");
    li.innerHTML = `
      <span class="kind"></span>
      <div class="meta"><div class="name"></div><div class="sub"></div></div>
      <button class="go" title="Send to Keepsy">${ICON_DOWN}</button>`;
    li.querySelector(".kind").textContent = kindOf(item);
    li.querySelector(".name").textContent = item.name;
    li.querySelector(".name").title = item.url;
    const host = (() => { try { return new URL(item.url).hostname; } catch { return ""; } })();
    li.querySelector(".sub").textContent = [item.kind === "hls" ? "Stream" : item.kind === "dash" ? "Stream" : formatBytes(item.size), host]
      .filter(Boolean).join(" · ");
    const go = li.querySelector(".go");
    go.disabled = !(state.keepsy && state.keepsy.ok);
    go.onclick = async () => {
      go.disabled = true;
      const r = await chrome.runtime.sendMessage({ type: "download-item", tabId: tab.id, url: item.url });
      if (r && r.ok) { go.classList.add("done"); go.innerHTML = ICON_CHECK; }
      else go.disabled = false;
    };
    list.appendChild(li);
  }
}

main().catch((e) => {
  $("status").textContent = String(e);
});
