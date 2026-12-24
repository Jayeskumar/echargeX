# design/: eChargeX brand sources & asset pipeline

Every raster in `apps/mobile/assets/` can be rebuilt from this folder.

```
design/
├── brand.md                 brand guide (logo, colour, type, icons, illustration, voice)
├── photos.json              provenance + licence for the real station photos (Wikimedia Commons)
├── svg/                     generated SVG sources (brand/, markers/, illustrations/, scenes/)
├── vendor/fluent-emoji-flat third-party emoji SVGs (MIT) used inside illustrations
└── scripts/
    ├── render-assets.mjs    SVG → PNG/JPEG renderer (Playwright Chromium + sharp)
    ├── process-photos.mjs   Commons originals → 1200×800 station JPEGs (≤ 180 KB)
    ├── outline-wordmark.mjs Inter Display ExtraBold → outlined wordmark paths (one-off)
    ├── vendor-icons.mjs     re-extracts the Fluent emoji from @iconify-json/fluent-emoji-flat
    └── lib/                 brand.mjs (palette, logo geometry), kit.mjs + illustrations.mjs,
                             scenes.mjs (placeholder station scenes), render.mjs, svg.mjs, tools.mjs
```

## Rebuilding

The tools aren't app dependencies. Install them in a scratch folder and point `ASSET_TOOLS` at it:

```bash
mkdir -p /tmp/asset-tools && (cd /tmp/asset-tools && npm init -y && npm i sharp playwright opentype.js @iconify-json/fluent-emoji-flat)
npx --prefix /tmp/asset-tools playwright install chromium   # if Chromium isn't already available
ASSET_TOOLS=/tmp/asset-tools node design/scripts/render-assets.mjs            # brand logos markers illustrations
ASSET_TOOLS=/tmp/asset-tools node design/scripts/render-assets.mjs scenes     # placeholder photos (skips real photos)
```

Groups: `brand` (icon, adaptive layers, splash, favicon), `logos` (mark/wordmark/lockup @1x/@2x/@3x),
`markers`, `illustrations`, `scenes`. Station slots listed in `photos.json` are real photographs, and
`scenes` never overwrites them unless you pass `--force`.

## Rules

- Change geometry or colours in `scripts/lib/brand.mjs` only. Everything else derives from it.
- Check every illustration on **white and on Navy #0A1628** (the app supports dark mode).
- Adaptive-icon foreground and monochrome content must stay inside the 66 dp safe circle (radius ≈ 313 px
  on the 1024 canvas). Splash content must stay inside the inscribed circle (Android 12+ masks it).
- If you add or replace third-party material, update `apps/mobile/assets/ATTRIBUTIONS.md`.
