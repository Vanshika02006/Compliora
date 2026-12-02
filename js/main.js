/* ==========================================================================
   Site behaviour — ES module loaded once.
   • Global features (header, drawer, footer) initialise once.
   • Page features initialise for each <main> the router swaps in and
     register their cleanup in a Scope, which is disposed on navigation.
   ========================================================================== */
import { initRouter } from "./router.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** Collects teardown work for one page. */
class Scope {
  constructor() {
    this.fns = [];
    this.disposed = false;
  }
  add(fn) {
    this.fns.push(fn);
    return fn;
  }
  on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this.add(() => target.removeEventListener(type, fn, opts));
  }
  observer(obs) {
    this.add(() => obs.disconnect());
    return obs;
  }
  dispose() {
    this.disposed = true;
    this.fns.splice(0).reverse().forEach((fn) => {
      try {
        fn();
      } catch (e) {
        console.warn(e);
      }
    });
  }
}

/* ==========================================================================
   GLOBAL (once)
   ========================================================================== */
let closeDrawer = () => {};

function initDrawer() {
  const drawer = $("#drawer");
  const toggle = $(".menu-toggle");
  if (!drawer || !toggle) return;

  const setOpen = (open, restoreFocus = true) => {
    drawer.classList.toggle("is-open", open);
    drawer.setAttribute("aria-hidden", String(!open));
    toggle.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("no-scroll", open);
    if (open) $(".drawer__close", drawer).focus();
    else if (restoreFocus) toggle.focus();
  };
  closeDrawer = () => drawer.classList.contains("is-open") && setOpen(false, false);

  toggle.addEventListener("click", () => setOpen(true));
  $$("[data-close]", drawer).forEach((el) => el.addEventListener("click", () => setOpen(false)));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drawer.classList.contains("is-open")) setOpen(false);
  });
  window.matchMedia("(min-width: 1101px)").addEventListener("change", (e) => {
    if (e.matches) closeDrawer();
  });
}

function initScrollUI() {
  const header = $(".header");
  const bar = $(".scroll-progress");
  const top = $(".to-top");

  const update = () => {
    const y = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    header && header.classList.toggle("is-scrolled", y > 24);
    bar && bar.style.setProperty("--p", max > 0 ? y / max : 0);
    top && top.classList.toggle("is-visible", y > window.innerHeight * 0.8);
  };
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  update();

  top && top.addEventListener("click", () => window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }));
  return update;
}

/* ---------- Forms shared by global newsletter + page contact form ---------- */
const isLocal = ["localhost", "127.0.0.1", ""].includes(window.location.hostname);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function submitForm(form) {
  const body = new URLSearchParams(new FormData(form)).toString();
  if (isLocal) {
    // No backend locally — simulate. On Netlify the POST is captured by Netlify Forms.
    await new Promise((r) => setTimeout(r, 900));
    return { demo: true };
  }
  const res = await fetch("/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { demo: false };
}

function initNewsletter() {
  $$(".newsletter").forEach((form) => {
    const input = $("input[type=email]", form);
    const note = $(".newsletter__note", form);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!EMAIL_RE.test(input.value.trim())) {
        note.textContent = "Please enter a valid email.";
        note.dataset.state = "error";
        input.focus();
        return;
      }
      note.textContent = "Subscribing…";
      note.dataset.state = "";
      try {
        await submitForm(form);
        note.textContent = "Thanks! You're on the list.";
        note.dataset.state = "success";
        form.reset();
      } catch {
        note.textContent = "Couldn't subscribe right now. Please try again.";
        note.dataset.state = "error";
      }
    });
  });
}

function initYear() {
  $$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
}

/* ==========================================================================
   PAGE (per <main>)
   ========================================================================== */
function initReveal(root, scope) {
  const items = $$("[data-reveal]", root);
  if (!items.length) return;
  if (reduceMotion || !("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("is-visible"));
    return;
  }
  const io = scope.observer(
    new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.add("is-visible");
          io.unobserve(e.target);
        }),
      { threshold: 0.15, rootMargin: "0px 0px -6% 0px" }
    )
  );
  items.forEach((el) => io.observe(el));
}

function initParallax(root, scope) {
  const items = $$("[data-parallax]", root);
  if (!items.length || reduceMotion) return;
  let ticking = false;
  const update = () => {
    ticking = false;
    const vh = window.innerHeight;
    items.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      const speed = parseFloat(el.dataset.parallax) || 0.1;
      const offset = (r.top + r.height / 2 - vh / 2) * -speed;
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    });
  };
  scope.on(window, "scroll", () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  update();
}

function initTilt(root, scope) {
  if (reduceMotion || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  $$("[data-tilt]", root).forEach((el) => {
    const max = parseFloat(el.dataset.tilt) || 8;
    scope.on(el, "pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty("--rx", `${(-y * max).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${(x * max).toFixed(2)}deg`);
      el.style.setProperty("--mx", `${((x + 0.5) * 100).toFixed(1)}%`);
      el.style.setProperty("--my", `${((y + 0.5) * 100).toFixed(1)}%`);
    });
    scope.on(el, "pointerleave", () => {
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
    });
  });
}

function initCounters(root, scope) {
  const items = $$("[data-count]", root);
  if (!items.length) return;
  const fmt = (n, dec) => n.toLocaleString("en-IN", { minimumFractionDigits: dec, maximumFractionDigits: dec });

  const run = (el) => {
    const end = parseFloat(el.dataset.count);
    const dec = (el.dataset.count.split(".")[1] || "").length;
    const suffix = el.dataset.suffix || "";
    if (reduceMotion) {
      el.textContent = fmt(end, dec) + suffix;
      return;
    }
    const t0 = performance.now();
    const step = (now) => {
      if (scope.disposed) return;
      const p = clamp01((now - t0) / 1600);
      el.textContent = fmt(end * (1 - Math.pow(1 - p, 3)), dec) + suffix;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const io = scope.observer(
    new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          run(e.target);
          io.unobserve(e.target);
        }),
      { threshold: 0.6 }
    )
  );
  items.forEach((el) => io.observe(el));
}

function initMarquee(root) {
  $$(".marquee__track", root).forEach((track) => {
    [...track.children].forEach((el) => {
      const clone = el.cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      track.appendChild(clone);
    });
  });
}

function initAccordion(root, scope) {
  const setItem = (item, open) => {
    const btn = $(".accordion__trigger", item);
    const panel = $(".accordion__panel", item);
    item.classList.toggle("is-open", open);
    btn.setAttribute("aria-expanded", String(open));
    panel.style.maxHeight = open ? `${panel.scrollHeight}px` : "0px";
  };

  $$(".accordion", root).forEach((acc) => {
    const single = acc.hasAttribute("data-single");
    $$(".accordion__trigger", acc).forEach((btn) => {
      scope.on(btn, "click", () => {
        const item = btn.closest(".accordion__item");
        const open = !item.classList.contains("is-open");
        if (single && open) $$(".accordion__item.is-open", acc).forEach((o) => setItem(o, false));
        setItem(item, open);
      });
    });
  });

  scope.on(window, "resize", () =>
    $$(".accordion__item.is-open .accordion__panel", root).forEach((p) => (p.style.maxHeight = `${p.scrollHeight}px`))
  );
}

function initFaqFilter(root, scope) {
  const box = $("[data-faq]", root);
  if (!box) return;
  const input = $(".faq-search__input", box);
  const chips = $$(".chip", box);
  const items = $$(".accordion__item", box);
  const empty = $(".faq-empty", box);
  const count = $(".faq-count", box);
  let cat = "all";

  const apply = () => {
    const q = input.value.trim().toLowerCase();
    let shown = 0;
    items.forEach((item) => {
      const show = (cat === "all" || item.dataset.cat === cat) && (!q || item.textContent.toLowerCase().includes(q));
      item.hidden = !show;
      if (show) shown++;
    });
    empty.hidden = shown > 0;
    count.textContent = `${shown} question${shown === 1 ? "" : "s"}`;
  };

  scope.on(input, "input", apply);
  chips.forEach((chip) =>
    scope.on(chip, "click", () => {
      chips.forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
      cat = chip.dataset.cat;
      apply();
    })
  );
  const clear = $(".faq-clear", box);
  clear && scope.on(clear, "click", () => {
    input.value = "";
    chips[0].click();
    input.focus();
  });
  apply();
}

function initPricing(root, scope) {
  $$("[data-billing]", root).forEach((box) => {
    const sw = $(".billing-switch", box);
    if (!sw) return;
    const labels = $$(".billing-label", box);
    const set = (annual) => {
      sw.setAttribute("aria-checked", String(annual));
      labels.forEach((l) => l.classList.toggle("is-active", (l.dataset.period === "annual") === annual));
      $$("[data-monthly]", box).forEach((el) => {
        el.classList.remove("is-changing");
        void el.offsetWidth;
        el.classList.add("is-changing");
        el.textContent = annual ? el.dataset.annual : el.dataset.monthly;
      });
      $$("[data-period-text]", box).forEach((el) => (el.textContent = annual ? "/mo, billed yearly" : "/month"));
    };
    scope.on(sw, "click", () => set(sw.getAttribute("aria-checked") !== "true"));
    labels.forEach((l) => scope.on(l, "click", () => set(l.dataset.period === "annual")));
  });
}

function initSlider(root, scope) {
  $$("[data-slider]", root).forEach((box) => {
    const track = $(".slider__track", box);
    const slides = $$(".slider__slide", box);
    const dotsWrap = $(".slider__dots", box);
    let index = 0;
    let timer;

    const perView = () => (window.innerWidth >= 1101 ? 2 : 1);
    const maxIndex = () => Math.max(0, slides.length - perView());

    const go = (i, user) => {
      index = (i + maxIndex() + 1) % (maxIndex() + 1);
      track.style.transform = `translate3d(${-slides[index].offsetLeft}px,0,0)`;
      $$(".slider__dot", dotsWrap).forEach((d, n) => d.setAttribute("aria-current", String(n === index)));
      slides.forEach((s, n) => s.setAttribute("aria-hidden", String(n < index || n >= index + perView())));
      if (user) restart();
    };
    const makeDots = () => {
      dotsWrap.innerHTML = "";
      for (let n = 0; n <= maxIndex(); n++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "slider__dot";
        b.setAttribute("aria-label", `Go to slide ${n + 1}`);
        b.addEventListener("click", () => go(n, true));
        dotsWrap.appendChild(b);
      }
    };
    const restart = () => {
      clearInterval(timer);
      if (!reduceMotion) timer = setInterval(() => go(index + 1), 6000);
    };
    scope.add(() => clearInterval(timer));

    scope.on($(".slider__prev", box), "click", () => go(index - 1, true));
    scope.on($(".slider__next", box), "click", () => go(index + 1, true));
    scope.on(box, "pointerenter", () => clearInterval(timer));
    scope.on(box, "pointerleave", restart);

    let x0 = null;
    scope.on(track, "pointerdown", (e) => (x0 = e.clientX));
    scope.on(track, "pointerup", (e) => {
      if (x0 === null) return;
      const dx = e.clientX - x0;
      if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1), true);
      x0 = null;
    });

    let lastPer = perView();
    scope.on(window, "resize", () => {
      if (perView() !== lastPer) {
        lastPer = perView();
        makeDots();
      }
      go(Math.min(index, maxIndex()));
    });

    makeDots();
    go(0);
    restart();
  });
}

/* ---------- Contact form ---------- */
function fieldError(field, msg) {
  const wrap = field.closest(".field");
  if (!wrap) return;
  const out = $(".field__error", wrap);
  wrap.classList.toggle("has-error", !!msg);
  field.setAttribute("aria-invalid", String(!!msg));
  if (out) out.textContent = msg || "";
}

function validate(field) {
  const v = field.type === "checkbox" ? field.checked : field.value.trim();
  let msg = "";
  if (field.required && !v) msg = field.type === "checkbox" ? "Please accept to continue." : "This field is required.";
  else if (field.type === "email" && v && !EMAIL_RE.test(v)) msg = "Enter a valid email address.";
  else if (field.type === "tel" && v && !/^[+\d][\d\s()-]{6,}$/.test(v)) msg = "Enter a valid phone number.";
  else if (field.minLength > 0 && v && v.length < field.minLength) msg = `Please write at least ${field.minLength} characters.`;
  fieldError(field, msg);
  return !msg;
}

function initContactForm(root, scope) {
  const form = $("#contact-form", root);
  if (!form) return;
  const els = form.elements;
  const fields = $$("input:not([type=hidden]):not([name=bot-field]), select, textarea", form);
  const btn = $("button[type=submit]", form);
  const status = $(".form-status", form);
  const success = $(".form-success", root);
  const counter = $(".field__count", form);
  const msg = els.message;

  // Pre-fill from the URL: ?service=audit  ?topic=consultation  ?plan=firm
  const params = new URLSearchParams(window.location.search);
  const service = params.get("service");
  if (service && els.service) els.service.value = service;
  if (params.get("topic") === "consultation" && els.topic) els.topic.value = "consultation";
  const plan = params.get("plan");
  if (plan && /^[a-z]+$/.test(plan) && msg && !msg.value) {
    if (els.topic) els.topic.value = "quote";
    msg.value = `Hi, I'm interested in the ${plan[0].toUpperCase() + plan.slice(1)} plan. `;
  }

  if (els.date) els.date.min = new Date().toISOString().split("T")[0];

  const updCount = () => counter && (counter.textContent = `${msg.value.length}/${msg.maxLength}`);
  if (msg) {
    scope.on(msg, "input", updCount);
    updCount();
  }

  fields.forEach((f) => {
    scope.on(f, "blur", () => validate(f));
    scope.on(f, "input", () => f.closest(".has-error") && validate(f));
  });

  scope.on(form, "submit", async (e) => {
    e.preventDefault();
    if (!fields.map(validate).every(Boolean)) {
      const first = $("[aria-invalid=true]", form);
      first && first.focus();
      status.textContent = "Please fix the highlighted fields.";
      status.dataset.state = "error";
      return;
    }
    btn.disabled = true;
    btn.classList.add("is-loading");
    status.textContent = "";
    try {
      const { demo } = await submitForm(form);
      if (scope.disposed) return;
      form.hidden = true;
      success.hidden = false;
      $(".form-success__name", success).textContent = els.fullname.value.trim().split(" ")[0];
      $(".form-success__demo", success).hidden = !demo;
      success.focus();
    } catch {
      status.textContent = "Something went wrong sending your message. Please try again or email us directly.";
      status.dataset.state = "error";
    } finally {
      btn.disabled = false;
      btn.classList.remove("is-loading");
    }
  });

  const again = $(".form-success__again", success);
  again && scope.on(again, "click", () => {
    form.reset();
    updCount();
    success.hidden = true;
    form.hidden = false;
    els.fullname.focus();
  });
}

/* ---------- Pinned "How it works" section ---------- */
function initProcess(root, scope) {
  const section = $("[data-process]", root);
  if (!section) return null;
  const track = $(".process__track", section);
  const steps = $$(".process__step", section);
  const bar = $(".process__bar", section);
  let active = -1;
  let scene = null;

  const progress = () => {
    const r = track.getBoundingClientRect();
    const total = r.height - window.innerHeight;
    return total > 0 ? clamp01(-r.top / total) : 0;
  };

  const update = () => {
    const p = progress();
    bar && bar.style.setProperty("--p", p);
    const idx = Math.min(steps.length - 1, Math.floor(p * steps.length * 0.999));
    if (idx !== active) {
      active = idx;
      steps.forEach((s, n) => {
        s.classList.toggle("is-active", n === idx);
        s.classList.toggle("is-done", n < idx);
      });
    }
    scene && scene.setProgress(p);
  };

  steps.forEach((step, n) =>
    scope.on(step, "click", () => {
      const r = track.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      window.scrollTo({
        top: window.scrollY + r.top + (total * (n + 0.5)) / steps.length,
        behavior: reduceMotion ? "auto" : "smooth",
      });
    })
  );

  scope.on(window, "scroll", update, { passive: true });
  scope.on(window, "resize", update);
  update();

  return {
    attach(s) {
      scene = s;
      update();
    },
  };
}

/* ---------- Three.js: loaded lazily, torn down on navigation ---------- */
let webgl;
function webglAvailable() {
  if (webgl !== undefined) return webgl;
  try {
    const c = document.createElement("canvas");
    webgl = !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    webgl = false;
  }
  return webgl;
}

function initThree(root, scope, process) {
  const canvases = $$("canvas[data-three]", root);
  if (!canvases.length) return;
  if (!webglAvailable()) {
    document.documentElement.classList.add("no-webgl");
    return;
  }

  const load = async (canvas) => {
    const type = canvas.dataset.three;
    try {
      if (type === "network") {
        const { createNetwork } = await import("./three/network-scene.js");
        if (scope.disposed) return;
        const scene = createNetwork(canvas, {
          density: parseFloat(canvas.dataset.density) || 1,
          globe: canvas.dataset.globe !== "false",
          globeX: parseFloat(canvas.dataset.globeX) || 0.3,
        });
        scope.add(() => scene.destroy());
      } else if (type === "morph") {
        const { createMorph } = await import("./three/morph-scene.js");
        if (scope.disposed) return;
        const scene = createMorph(canvas);
        scope.add(() => scene.destroy());
        process && process.attach(scene);
      }
    } catch (err) {
      console.warn("3D scene unavailable:", err);
      document.documentElement.classList.add("no-webgl");
    }
  };

  const io = scope.observer(
    new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          io.unobserve(e.target);
          load(e.target);
        }),
      { rootMargin: "300px 0px" }
    )
  );
  canvases.forEach((c) => io.observe(c));
}

/* ==========================================================================
   Boot
   ========================================================================== */
let pageScope = null;

function initPage(root) {
  pageScope = new Scope();
  const s = pageScope;
  initMarquee(root);
  initReveal(root, s);
  initParallax(root, s);
  initTilt(root, s);
  initCounters(root, s);
  initAccordion(root, s);
  initFaqFilter(root, s);
  initPricing(root, s);
  initSlider(root, s);
  initContactForm(root, s);
  initThree(root, s, initProcess(root, s));
}

initDrawer();
const refreshScrollUI = initScrollUI();
initNewsletter();
initYear();
initPage($("main"));

initRouter({
  beforeSwap() {
    closeDrawer();
    pageScope && pageScope.dispose();
  },
  afterSwap(main) {
    initPage(main);
    refreshScrollUI();
  },
});

document.documentElement.classList.add("is-loaded");
