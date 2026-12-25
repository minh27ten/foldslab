# FoldSlab (Mini / Core)

Offline single-file HTML TTRPG zine & pamphlet workbench (Mini/Core, MIT). 3D fold preview, 8 paper formats, 300 DPI PNG & PDF.

This repository publishes the standalone **FoldSlab Mini (Core)** source code under the [MIT License](LICENSE). Optional Pro/Full batch production modules are maintained privately and available as a compiled build on [itch.io](https://minh27ten.itch.io/foldslab).

## Highlights

- 100% offline single-file HTML build (file:///, zero external requests, zero telemetry)
- 8 paper formats across Trifold (6-panel), Bi-Fold (4-panel), One-Page Landscape, and One-Page Portrait (A4 & US Letter)
- TTRPG blocks: headings, body, roll tables (d4-d20 with built-in roller), multi-system statblocks, clocks/checklists, callouts, dividers, procedural maps & pins
- Interactive 3D Fold Preview (C-Fold, Z-Fold, Bi-Fold) with high-res 3D PNG mockup export
- 300 DPI Print Spread PNG, Digital Reader PDF, Low-Ink print mode, custom {ICON}/font libraries, and fail-closed SVG sanitizer

## Links

- **Live Browser App & Downloads:** https://minh27ten.itch.io/foldslab
- **GitHub Releases (Offline HTML & ZIP):** https://github.com/minh27ten/foldslab/releases
- **Launch Demo Video:** https://www.youtube.com/watch?v=Bi6MB9fYRBA
- **Repository:** https://github.com/minh27ten/foldslab
- **Creator Hub:** https://minh27ten.itch.io/tools
- **Support (Async):** `minh27ten@gmail.com`

## Quick Start

Requires Node.js:

```bash
npm install
npm run dev
```

## Commands

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Vite dev server on port 3000. |
| `npm run lint` | Run TypeScript type-check (`tsc --noEmit`). |
| `npm test` | Run unit tests under `src/`. |
| `npm run build` | Build offline single-file HTML (`dist/FoldSlab-Mini.html`). |
| `npm run clean` | Remove `dist/`. |

## Offline & Security Architecture

- Builds to a single self-contained offline HTML file via `vite-plugin-singlefile` with bundled `.woff2` fonts.
- Zero external CDN requests, zero accounts, zero telemetry, and isolated client-side browser storage (`localStorage` / `IndexedDB`).

## Samples

Reference fixtures for supported import/upload slots live in `samples/` (`README_SAMPLES.txt`).

## License

[MIT](LICENSE) — Copyright (c) 2026 minh27ten. Optional Full/Pro batch production modules remain private and are distributed as compiled builds on [itch.io](https://minh27ten.itch.io/foldslab).

[![As seen on Open Source Alternatives](https://www.opensourcealternatives.to/badge-osa.svg)](https://www.opensourcealternatives.to)

<!-- slug: foldslab | edition: mini | version: v0.3.4 -->
