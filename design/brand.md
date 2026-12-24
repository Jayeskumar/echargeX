# eChargeX Brand Guide

eChargeX is the vendor-neutral way to find a charger. The brand should feel **trustworthy, modern,
electric and neutral**. We never favour one charging network over another, so the brand stays calm
and lets the stations stand out.

All brand rasters in the app are generated from code. Don't edit PNGs by hand. Change the sources in
`design/scripts/lib/*.mjs` and re-run the pipeline (see `design/README.md`).

---

## 1. Logo

| Asset | File (source → app) | Use |
| --- | --- | --- |
| **Mark** (pin + bolt) | `svg/brand/logo-mark.svg` → `assets/images/logo-mark.png` (@1x 128 px, @2x, @3x) | App chrome, avatars, loading, small spaces |
| **Wordmark** | `svg/brand/wordmark-light-bg.svg`, `wordmark-dark-bg.svg` → `logo-wordmark-light.png` / `logo-wordmark-dark.png` (48 px high @1x) | Headers, auth screens, marketing |
| **Lockup** (mark + wordmark) | `svg/brand/lockup-*.svg` → `logo-lockup-light.png` / `logo-lockup-dark.png` (56 px high @1x) | Splash-like hero areas, about screen |
| **Monochrome mark** | `svg/brand/logo-mark-mono.svg`, `android-icon-monochrome.svg` | Single-colour contexts, Android themed icons |
| **App icon** | `svg/brand/app-icon.svg` → `assets/icon.png` | iOS / store icon |

`-light` means *for light backgrounds* (navy text). `-dark` means *for dark backgrounds* (white text).

**The mark:** a map pin with a lightning bolt knocked out of it. It means *find a place* plus
*electric energy*. The pin is a circle head (radius r) with straight tangents meeting at a softly rounded
tip 1.62 r below the centre of the head. The bolt is a 6-point polygon with rounded corners, filling about
71 % of the head's diameter. On the app icon a "location ping" (two ellipses) sits under the tip.

**The wordmark:** "eChargeX" set in Inter Display ExtraBold, tracking −1.2 at 100 px, converted to
outlines (`scripts/lib/wordmark-glyphs.mjs`). The **X** is always Volt Green. On light backgrounds use
Volt 600 so it meets contrast. Never retype the wordmark in a live font. Use the PNG or the outlined SVG.

### Clear space & minimum size
- Clear space around the mark is at least **0.5 × the pin-head diameter** on every side. Around the
  wordmark it is at least the **height of the "C"**.
- Minimum size: mark **20 px** high (16 px for favicons), wordmark **14 px** cap height (≈ 72 px wide).

### Don'ts
- Don't recolour the pin outside the palette, add strokes or outlines, or rotate or skew it.
- Don't put the colour mark on Volt Green or busy photos. Use the monochrome mark on a scrim instead.
- Don't separate the X from the wordmark or change its colour to anything but Volt.
- Don't use a network or operator's colours on eChargeX's own logo.

---

## 2. Colour

| Token | Hex | Use |
| --- | --- | --- |
| **Navy 900** (`navy`) | `#0A1628` | Primary dark, app background (dark mode), splash, text on light |
| Navy 950 | `#060E1B` | Deepest shadow / icon gradient end |
| Navy 800 / 700 / 600 | `#10213A` / `#18304F` / `#22406A` | Elevated dark surfaces, device frames |
| **Volt Green 500** (`primary`) | `#00C27A` | Primary brand, primary buttons, **available** status |
| Volt 400 / 600 / 700 | `#2EE59D` / `#00A366` / `#00854F` | Gradient highlight / pressed / text-on-light |
| Volt 50 | `#E6FAF2` | Available tint background |
| **Electric Blue 500** (`secondary`) | `#1E6BFF` | Secondary actions, links, selected map elements, AC chargers |
| Blue 400 / 600 / 50 | `#4D8DFF` / `#1553D6` / `#EAF1FF` | Hover / pressed / tint |
| **Amber 500** (`warning`) | `#F5A524` | **Busy / occupied**, warnings, pending verification |
| Amber 50 | `#FEF5E6` | Busy tint |
| **Red 500** (`danger`) | `#E5484D` | **Offline / out of order**, destructive actions, errors |
| Red 50 | `#FDECEC` | Error tint |
| Slate 50 → 800 | `#F6F8FB` `#EEF2F7` `#DDE4EE` `#C3CDDB` `#94A3B8` `#64748B` `#475569` `#334155` `#1E293B` | Neutral surfaces, borders, secondary text |

**Station status colours never change between themes:** available = Volt 500, busy = Amber 500,
offline = Red 500, unknown = Slate 400. Always pair colour with an icon or label for colour-blind users.

Volt Green on white is 2.3:1, so it's for graphics and large text only. For green text on light
backgrounds use Volt 700 (`#00854F`, 4.6:1). White text on Volt 500 buttons must be semibold ≥ 16 px.
Navy text on Volt 500 is 7.9:1.

Third-party network colours in illustrations and map pins (violet `#7C5CFF`, teal `#14B8A6`,
pink `#E5489A`) stand for "other operators". They are never used for eChargeX UI.

---

## 3. Typography

The **system fonts** are SF Pro (iOS) and Roboto (Android). We ship no font files and use
`fontWeight` only. Suggested scale: Display 32/700, Title 24/700, Headline 20/600, Body 16/400,
Callout 15/500, Caption 13/400, Overline 11/600 uppercase +0.5 tracking. Respect Dynamic Type and font
scaling.

The wordmark is the only place Inter Display appears, and only as outlines.

---

## 4. Iconography

- UI icons come from **MaterialCommunityIcons** (`@expo/vector-icons`). Enum metadata in
  `@echargex/shared` already names the icon for each connector, amenity and status.
- Use the outline variants in navigation and filled variants for selected and active states.
- Sizes: 20 inline, 24 standard, 28 in tab bars. Touch targets are at least 44 × 44.
- Connectors: `ev-plug-ccs2`, `ev-plug-type2`, `ev-plug-chademo`, `ev-plug-type1`, `ev-plug-ccs1`,
  `ev-plug-tesla`. Speed uses `lightning-bolt`. Status uses `check-circle`, `clock-outline`, `alert-circle`.
- Map markers: `assets/images/marker-station.png` is a white silhouette with the bolt knocked out, made
  for tinting by status (`iconColor` / SDF). `marker-station-filled.png` is a ready-made colour pin.
  `marker-cluster.png` is a white disc with a halo, tinted, with the count drawn by MapLibre.

---

## 5. Illustration style

- **Flat-geometric with depth:** rounded geometry, 2-stop gradients (Volt 400 → 600, Blue 400 → 600,
  Navy 700 → 900), soft navy drop shadows (≤ 24 % opacity) and white "cards" with slate keylines.
- **Transparent backgrounds** with a soft Volt→Blue blob (10–16 % opacity) behind the subject, so
  every illustration works on white *and* on Navy (dark mode). Check both before shipping.
- **No words** in illustrations. Text is drawn as rounded "text bars", so art stays language-neutral
  for i18n.
- Small accents: four-point sparkles, plus signs and rings in Volt, Blue and Amber.
- Supporting objects (cars, trees, people) come from **Microsoft Fluent Emoji (Flat), MIT licence**,
  recoloured to our palette (see `vendor/` and `apps/mobile/assets/ATTRIBUTIONS.md`).
- Sizes: onboarding 1200 × 900, empty states 600 × 450. Show them at about 70–85 % of the screen width.

| File | Story |
| --- | --- |
| `onboarding-1.png` | Every charger, one app: networks feeding one map |
| `onboarding-2.png` | Filter by plug & speed: connector picker, power slider, gauge, CCS2 gun |
| `onboarding-3.png` | Operators list their stations: dashboard, verified operator, add-station FAB |
| `empty-favorites.png` | No saved stations yet |
| `empty-search.png` | No results: map with a dashed "?" pin and a magnifier |
| `no-connection.png` | Offline: cloud, Wi-Fi off, unplugged cable |
| `vendor-pending.png` | Verification in progress: checklist, hourglass, shield |
| `vendor-empty-stations.png` | Operator has no stations yet: empty bay with a ghost charger and "+" |
| `error.png` | Something went wrong: offline charger with a warning triangle |

---

## 6. Photography

Station photos are real, openly licensed photographs from Wikimedia Commons (CC0 / CC BY / CC BY-SA)
where available. Credits are in `apps/mobile/assets/ATTRIBUTIONS.md` and the app's About/Licences
screen must surface them. The rest use our generated placeholder scenes
(`scripts/lib/scenes.mjs`). Format is 1200 × 800 JPEG, ≤ 180 KB, landscape 3:2, with the charger in
the centre third. Show them with a gradient scrim when text overlays the photo.

---

## 7. Voice & tone

- **Clear before clever.** "3 fast chargers free nearby", not "Juice up, road warrior!".
- **Neutral and factual about operators.** We report status, price and speed. We don't rank brands.
- **Calm under failure.** Say what happened and what to do next: "Couldn't load stations. Check your
  connection and try again."
- **Confident, never hype.** No exclamation marks in system copy. Use sentence case everywhere.
- **Inclusive.** Use plain language, avoid jargon, and explain units the first time (e.g. "kW: charging speed").
- Terms: *station* (a location), *charger* (a device), *connector* (a plug type), *operator* (the
  business). Don't say "vendor" to drivers.
