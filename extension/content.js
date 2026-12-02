// Keepsy for Chrome - shows a "Download" button on videos you point at.
(() => {
  if (window.__keepsyLoaded) return;
  window.__keepsyLoaded = true;

  const MIN_W = 200;
  const MIN_H = 112;

  const host = document.createElement("keepsy-overlay");
  host.style.cssText = "all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>
      .btn {
        position: fixed; display: none; align-items: center; gap: 7px;
        height: 34px; padding: 0 14px 0 8px; border: 0; border-radius: 999px; cursor: pointer;
        font: 600 13px/1 "Segoe UI", system-ui, sans-serif; color: #fff; letter-spacing: .1px;
        background: linear-gradient(135deg, #8b5cf6, #ec4899);
        box-shadow: 0 8px 24px -6px rgba(139,92,246,.65), 0 0 0 1px rgba(255,255,255,.15) inset;
        transition: transform .12s ease, filter .12s ease, opacity .15s ease;
        opacity: 0;
      }
      .btn.show { display: inline-flex; opacity: 1; }
      .btn:hover { filter: brightness(1.08); transform: translateY(-1px); }
      .btn:active { transform: scale(.97); }
      .btn .logo { width: 20px; height: 20px; border-radius: 6px; background: rgba(255,255,255,.95); display: grid; place-items: center; }
      .btn .logo svg { width: 12px; height: 12px; }
      .btn.ok { background: #059669; }
      .btn.err { background: #dc2626; }
      .x { position: absolute; right: -6px; top: -6px; width: 16px; height: 16px; border-radius: 50%;
        background: rgba(0,0,0,.65); color: #fff; font: 11px/16px system-ui; text-align: center; display: none; }
      .btn:hover .x { display: block; }
    </style>
    <button class="btn" part="btn" title="Download this video with Keepsy">
      <span class="logo"><svg viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v12m0 0-5-5m5 5 5-5M5 20h14"/></svg></span>
      <span class="label">Download</span>
      <span class="x" title="Hide on this page">×</span>
    </button>`;
  const btn = root.querySelector(".btn");
  const label = root.querySelector(".label");
  const closeX = root.querySelector(".x");

  let current = null; // the video the button belongs to
  let hideTimer = 0;
  let hiddenForPage = false;
  let busy = false;

  function attach() {
    if (!host.isConnected) (document.body || document.documentElement).appendChild(host);
  }

  function visibleVideos() {
    return [...document.querySelectorAll("video")].filter((v) => {
      const r = v.getBoundingClientRect();
      return r.width >= MIN_W && r.height >= MIN_H && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
    });
  }

  function place(video) {
    const r = video.getBoundingClientRect();
    const top = Math.max(8, r.top + 12);
    const right = Math.max(8, innerWidth - r.right + 12);
    btn.style.top = `${top}px`;
    btn.style.right = `${right}px`;
    btn.style.left = "auto";
  }

  function show(video) {
    if (hiddenForPage || document.fullscreenElement) return;
    attach();
    current = video;
    place(video);
    btn.classList.add("show");
    clearTimeout(hideTimer);
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (busy) return;
      btn.classList.remove("show");
      current = null;
    }, 1500);
  }

  let raf = 0;
  document.addEventListener(
    "mousemove",
    (e) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const hit = visibleVideos().find((v) => {
          const r = v.getBoundingClientRect();
          return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        });
        if (hit) show(hit);
        else if (current) scheduleHide();
      });
    },
    { passive: true, capture: true },
  );

  addEventListener("scroll", () => current && place(current), { passive: true, capture: true });
  addEventListener("resize", () => current && place(current), { passive: true });
  btn.addEventListener("mouseenter", () => clearTimeout(hideTimer));
  btn.addEventListener("mouseleave", scheduleHide);

  closeX.addEventListener("click", (e) => {
    e.stopPropagation();
    hiddenForPage = true;
    btn.classList.remove("show");
  });

  function flash(text, cls) {
    label.textContent = text;
    btn.classList.remove("ok", "err");
    if (cls) btn.classList.add(cls);
    setTimeout(() => {
      label.textContent = "Download";
      btn.classList.remove("ok", "err");
      busy = false;
      scheduleHide();
    }, 2200);
  }

  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy || !current) return;
    busy = true;
    label.textContent = "Sending…";
    const src = current.currentSrc || current.src || "";
    chrome.runtime
      .sendMessage({
        type: "download-video",
        src: /^https?:/i.test(src) ? src : "",
        frameUrl: location.href,
        videoCount: visibleVideos().length,
      })
      .then((r) => {
        if (r && r.ok) flash("Sent to Keepsy", "ok");
        else if (r && r.notInstalled) flash("Install Keepsy app", "err");
        else flash("Couldn't send", "err");
      })
      .catch(() => flash("Couldn't send", "err"));
  });
})();
