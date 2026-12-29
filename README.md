# akshamsabadi.github.io

Source for my personal website, hosted at [akshamsabadi.github.io](https://akshamsabadi.github.io/).

Built with plain HTML, CSS, and vanilla JavaScript, with a scroll-linked 2D Canvas background that transitions from binary streams through a neural network and amino acid sequence into a 3D protein ribbon.

## Layout

- `index.html` - page markup and metadata
- `styles/main.css` - dark and light themes, layout, and print styles
- `scripts/theme.js` - applies the saved theme before first paint
- `scripts/background.js` - scroll-linked 2D Canvas background
- `scripts/icons.js` - inline SVG social icons
- `scripts/main.js` - loads JSON data and handles navigation and theme switching
- `data/` - JSON files for profile, publications, projects, and backbone coordinates
- `assets/` - images, favicons, logos, and icons

## Running locally

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8000`.
