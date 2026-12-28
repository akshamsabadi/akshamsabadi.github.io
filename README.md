# akshamsabadi.github.io — Static Site

Zero-build static personal website for **André Kütahya Shamsabadi** (includes `.nojekyll` so GitHub Pages skips Jekyll processing).

## Structure

- `index.html` — Semantic single-page layout with strict meta CSP (no executable inline scripts or inline styles; includes a static non-executable `application/ld+json` `Person` block), Open Graph / Twitter Card metadata, and SVG + PNG favicons.
- `styles/main.css` — Deep midnight-navy + luminous CMY dark theme (default) and warm archival-paper CMYK-ink light theme, responsive down to mobile.
- `scripts/theme-init.js` — Restores an explicit saved theme choice before first paint (always defaults to `dark`).
- `scripts/canvas-journey.js` — Full-bleed DPR-aware 2D Canvas scroll engine (`Matrix binary rain → expanding fully-connected [3, 6, 12] CMY neural network → 12-stream amino acid field → coalesced PDB 1Q2N ASCII fold → smooth 3D 1Q2N ribbon`).
- `scripts/plates.js` — Fallback SVG artwork and contact icons constructed via `document.createElementNS` (zero `innerHTML`).
- `scripts/app.js` — Loads `data/*.json` and builds the DOM via safe `createElement` / `textContent` APIs (zero `innerHTML`), linking to Google Scholar for the full publication list and handling `aria-current="location"` scroll-spy.
- `data/profile.json`, `data/publications.json`, `data/projects.json`, `data/protein.json` — Editable content files and real PCA-aligned `1Q2N` Cα coordinates.
- `assets/` — Optimised portrait, `og-card.jpg` (`1200×630` social share card), `favicon.svg`, `logos/`, `icons/` (8 toolkit SVGs), `papers/`, and `projects/`.

## Local preview

Serve strictly on `127.0.0.1`:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

If running on a remote machine, forward the port locally before opening `http://127.0.0.1:8765`:

```bash
ssh -L 8765:127.0.0.1:8765 <remote-host>
```
