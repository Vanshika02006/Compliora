/* ==========================================================================
   Client-side page transitions.
   Internal links are fetched in the background and only <main> is swapped,
   so the header, footer and scroll UI stay put and nothing "reloads".
   Uses the View Transitions API where available, a CSS fallback elsewhere.
   Any failure falls back to a normal page load, so links never break.
   ========================================================================== */
const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Normalise "/", "/index.html", "/about", "/about.html" → comparable keys. */
const pageKey = (pathname) => {
  let p = pathname.replace(/\/index(\.html)?$/, "/").replace(/\.html$/, "");
  if (p.length > 1) p = p.replace(/\/$/, "");
  return p || "/";
};

function isInternalLink(a) {
  if (!a || !a.href) return false;
  if (a.target && a.target !== "_self") return false;
  if (a.hasAttribute("download") || a.dataset.noRouter !== undefined) return false;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return false;
  if (!/^https?:$/.test(url.protocol)) return false;
  // pages only — no assets like .pdf / .svg / .png
  const last = url.pathname.split("/").pop();
  if (last.includes(".") && !last.endsWith(".html")) return false;
  return true;
}

/* ---------- Top loading bar ---------- */
function createProgress() {
  const bar = document.createElement("div");
  bar.className = "route-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);
  let t;
  return {
    start() {
      clearTimeout(t);
      bar.classList.remove("is-done");
      // only show it if the page isn't already cached / instant
      t = setTimeout(() => bar.classList.add("is-loading"), 120);
    },
    done() {
      clearTimeout(t);
      if (!bar.classList.contains("is-loading")) return;
      bar.classList.add("is-done");
      t = setTimeout(() => bar.classList.remove("is-loading", "is-done"), 400);
    },
  };
}

export function initRouter({ beforeSwap, afterSwap }) {
  if (!window.fetch || !window.history.pushState || !window.DOMParser) return;

  const cache = new Map();
  const parser = new DOMParser();
  const progress = createProgress();
  let navId = 0;
  let currentKey = pageKey(location.pathname);
  let currentSearch = location.search;

  history.scrollRestoration = "manual";
  history.replaceState({ ...(history.state || {}), scroll: window.scrollY }, "");

  const fetchPage = (url) => {
    const key = pageKey(url.pathname);
    if (!cache.has(key)) {
      const req = fetch(url.pathname, { headers: { "X-Requested-With": "router" } })
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.text();
        })
        .catch((err) => {
          cache.delete(key);
          throw err;
        });
      cache.set(key, req);
    }
    return cache.get(key);
  };

  function updateNav(pathname) {
    const key = pageKey(pathname);
    document.querySelectorAll(".nav__link, .drawer__link").forEach((a) => {
      const active = pageKey(new URL(a.href).pathname) === key;
      a.classList.toggle("is-active", active);
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function swapContent(doc, url, { push, scroll }) {
    const newMain = doc.querySelector("main");
    const oldMain = document.querySelector("main");
    beforeSwap(oldMain);

    if (push) history.pushState({ scroll: 0 }, "", url.href);
    currentKey = pageKey(url.pathname);
    currentSearch = url.search;
    document.title = doc.title;
    const desc = doc.querySelector('meta[name="description"]');
    const curDesc = document.querySelector('meta[name="description"]');
    if (desc && curDesc) curDesc.setAttribute("content", desc.getAttribute("content"));

    const fresh = document.importNode(newMain, true);
    oldMain.replaceWith(fresh);
    updateNav(url.pathname);

    const target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (target) target.scrollIntoView();
    else window.scrollTo(0, scroll || 0);

    afterSwap(fresh);
    return fresh;
  }

  async function navigate(url, { push = true, scroll = 0 } = {}) {
    const id = ++navId;

    // remember where we were on the page we're leaving
    history.replaceState({ ...(history.state || {}), scroll: window.scrollY }, "");

    progress.start();
    let html;
    try {
      html = await fetchPage(url);
    } catch {
      location.href = url.href; // network/server problem → normal navigation
      return;
    }
    if (id !== navId) return; // a newer click won

    const doc = parser.parseFromString(html, "text/html");
    if (!doc.querySelector("main")) {
      location.href = url.href;
      return;
    }

    let fresh;
    if (document.startViewTransition && !reduceMotion()) {
      document.documentElement.dataset.nav = push ? "forward" : "back";
      const vt = document.startViewTransition(() => {
        fresh = swapContent(doc, url, { push, scroll });
      });
      await vt.finished.catch(() => {});
      delete document.documentElement.dataset.nav;
    } else if (!reduceMotion()) {
      const main = document.querySelector("main");
      main.classList.add("page-leave");
      await new Promise((r) => setTimeout(r, 220));
      fresh = swapContent(doc, url, { push, scroll });
      fresh.classList.add("page-enter");
      fresh.addEventListener("animationend", () => fresh.classList.remove("page-enter"), { once: true });
    } else {
      fresh = swapContent(doc, url, { push, scroll });
    }
    progress.done();

    // move focus to the new page's heading for keyboard / screen-reader users
    const h1 = fresh && fresh.querySelector("h1");
    if (h1) {
      h1.setAttribute("tabindex", "-1");
      h1.focus({ preventScroll: true });
    }
  }

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest("a");
    if (!isInternalLink(a)) return;
    const url = new URL(a.href, location.href);

    const samePage = pageKey(url.pathname) === pageKey(location.pathname) && url.search === location.search;
    if (samePage && url.hash) return; // in-page anchor: let the browser handle it
    e.preventDefault();
    if (samePage) {
      window.scrollTo({ top: 0, behavior: reduceMotion() ? "auto" : "smooth" });
      return;
    }
    navigate(url, { push: true });
  });

  // Prefetch on hover / touch so most navigations are instant
  const prefetch = (e) => {
    const a = e.target.closest && e.target.closest("a");
    if (isInternalLink(a)) fetchPage(new URL(a.href, location.href)).catch(() => {});
  };
  document.addEventListener("pointerover", prefetch, { passive: true });
  document.addEventListener("touchstart", prefetch, { passive: true });

  window.addEventListener("popstate", (e) => {
    const url = new URL(location.href);
    // Same document, only the #hash changed (in-page anchor or back/forward between anchors):
    // just scroll, don't re-render the page.
    if (pageKey(url.pathname) === currentKey && url.search === currentSearch) {
      const target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (target) target.scrollIntoView();
      else if (e.state && typeof e.state.scroll === "number") window.scrollTo(0, e.state.scroll);
      return;
    }
    navigate(url, { push: false, scroll: (e.state && e.state.scroll) || 0 });
  });
}
