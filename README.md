# Compliora — Compliance Website for Research Analysts

A six-page static site built from the Figma design (hero + "Why Compliance Matters").
It adds Three.js 3D scenes, scroll animations and working interactive features.
There is no build step: upload the folder as it is.

## Pages
| Page | What's on it |
|---|---|
| `index.html` | Figma hero and section, partner marquee, animated stats, services, **3D scroll "How it works"**, pricing, testimonials slider, FAQ, CTA |
| `about.html` | Story, mission/vision, values, stats, team |
| `services.html` | Six detailed services (each links to a pre-filled contact form), process |
| `pricing.html` | Monthly/annual toggle, plan comparison table, pricing FAQ |
| `faq.html` | Live search, category filters and accordion |
| `contact.html` | Validated enquiry/booking form (Netlify Forms), contact details, office hours |

## Structure
```
css/style.css           tokens, base, header, drawer, Figma hero + section
css/components.css      new sections, pages, animations, responsive rules
js/main.js              UI: drawer, sticky header, reveal/parallax/tilt, counters,
                        accordion, FAQ filter, pricing toggle, slider, forms, 3D loader
js/router.js            page transitions: swaps <main> without reloading
js/three/shared.js      renderer, render loop (pauses off-screen), pointer tracking
js/three/network-scene.js   hero background: node network + wireframe globe
js/three/morph-scene.js     2,600 particles morphing sphere → pages → orbit → ✓ badge
assets/vendor/three.min.js  Three.js r187, tree-shaken + minified (~138 KB gzipped)
assets/icons/sprite.svg     line icons + placeholder partner marks
assets/icons/logo-mark.svg  Compliora logo mark (also the favicon)
```

## Page transitions
Internal links don't reload the browser. `js/router.js`:
- fetches the next page in the background, prefetching on hover so most clicks are instant;
- swaps only `<main>` with an animated transition (View Transitions API, CSS fallback elsewhere). The header and footer stay put;
- updates the URL, title, active nav link and focus;
- supports back/forward with scroll restoration and `#anchor` links across pages.

Each page's features (3D scenes, observers, timers) are torn down and re-created on every swap. If a fetch fails, the router falls back to a normal page load. Ctrl/⌘-click, new-tab, external, `mailto:` and `tel:` links behave normally.

## Brand
The name **Compliora** and the logo are original placeholders. Before using them publicly, check that the name is available as a trademark and domain in your market. To rename, change the logo markup (`logo__text`) and the `| Compliora` page titles in all six HTML files, then replace `assets/icons/logo-mark.svg`.

## How the effects work
- **3D:** Three.js loads only when a canvas is about to scroll into view and pauses when it's off-screen or the tab is hidden. If WebGL isn't available, the "How it works" section falls back to a plain list.
- **Scroll animations:** elements with `data-reveal` (`left`, `right`, `zoom`, `fade`) animate in once. `data-parallax` and `data-tilt` add depth.
- **Reduced motion:** with the OS "reduce motion" setting on, autoplay, floating and reveal animations are switched off.

## Forms
The contact and newsletter forms use **Netlify Forms** (`data-netlify="true"`). They start working automatically once the site is deployed on Netlify, and submissions appear under *Forms* in the Netlify dashboard.
Locally the forms run in demo mode: validation works and a success screen shows, but nothing is sent.

Links can pre-fill the contact form, for example
`contact.html?service=audit`, `contact.html?topic=consultation` or `contact.html?plan=firm`.

## Placeholder content to replace before launch
- Contact details (`hello@example.com`, `+91 00000 00000`, office address) and social links (`#`)
- Partner names/logos in the marquee (fictional)
- Stats (1,200+ filings, 24h response), testimonials, team roles, plan prices and features

## Run locally
```
python3 -m http.server 5500   # then open http://localhost:5500
```
Use a local server rather than opening the file directly, because ES modules and CSS masks need http.

## Deploy
- **Netlify:** drag this folder onto https://app.netlify.com/drop, or connect the GitHub repo (no build command, publish directory `.`).
- **Vercel:** `npx vercel --prod` from this folder, or import the GitHub repo (framework preset: Other). Netlify Forms won't work on Vercel.

The original pixel-perfect Figma-only build is saved at `../infotech-figma-original/`.
