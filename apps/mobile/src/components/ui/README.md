# eChargeX design system (`@/components/ui`)

Import everything from the barrel: `import { Button, HeroCard, MoneyText } from '@/components/ui';`
Theme: `const t = useTheme()` → `t.colors`, `t.spacing`, `t.radii`, `t.typography`, `t.motion`, `t.layout`,
`t.elevation(level)`, `t.gradients`. Never hard-code colours, spacing or font sizes in feature code.

## Theme additions (super app)

| Token | Use |
| --- | --- |
| `t.colors.category[cat]` → `{ accent, soft, onSoft }` | Accent per `PartnerCategory` (chips, tiles, pins, headers). `onSoft` text on `soft` bg passes contrast. |
| `t.gradients.{brand,hero,wallet,rewards,partner,promo,night,success,warning,danger}` | `LinearGradient` colour tuples, tuned per scheme. White text (`colors.onGradient`) is safe on all. |
| `t.colors.onGradient / onGradientMuted / glass` | Text and translucent chips on gradient surfaces. |
| `t.colors.highlight` | 1px top border for raised dark surfaces. `t.colors.scrim` behind sheets, `t.colors.track` for rings/bars. |
| `t.elevation(n)` | Now scheme-aware: deeper black shadows in dark mode (light values unchanged). |
| `typography.hero` (40) / `typography.amount` (20) | Big numbers. Always pair with `tabular`. |
| `radii.xxxl` (36), `motion.stagger/pressScale/enterOffset`, `layout.comfortableTouchTarget/gridGap` | |
| `OPENFREEMAP_STYLES`, `resolveMapStyleUrl(scheme, light, dark)` (`@/theme`) | Dark basemap for MapLibre. |

## New components

| Component | Key props | Notes |
| --- | --- | --- |
| `GradientCard` | `gradient` (name or stops), `padding`, `radius`, `elevation`, `decorated`, `onPress`, `accessibilityLabel` | Pressable variant scales on press. Use `color="onGradient"` text inside. |
| `HeroCard` | `eyebrow`, `title`, `subtitle`, `icon`, `value` (node), `right`, `footer`, + GradientCard props | Wallet balance / live session / partner hero. Default gradient `hero`. |
| `StatTile` | `label`, `value` (string or node), `icon`, `tone` \| `category`, `delta {label, direction, invert?}`, `caption`, `variant: surface\|tonal`, `onPress` | Auto a11y summary "label, value, delta". |
| `MoneyText` / `formatMoney()` | `amountMinor` (integer paise/cents), `currency`, `locale`, `sign: auto\|always\|never`, `compact`, `toneBySign`, Text props | Tabular; drops `.00` on whole amounts. |
| `ProgressRing` | `progress` 0–1, `size`, `strokeWidth`, `color` \| `gradient`, `trackColor`, `animated`, `children`, **`accessibilityLabel`** | `progressbar` role + `accessibilityValue` 0–100. |
| `Sheet` | `visible`, `onClose`, `title`, `subtitle`, `footer`, `dismissible`, `showClose`, `maxHeightRatio`, `scrollable`, `closeLabel`, `testID` | Modal bottom sheet, keyboard-safe, safe-area aware. testIDs `${testID}-close/-backdrop`. |
| `ActionTile` / `ActionGrid` | `icon`, `label`, `onPress`, `category` \| `accent`, `badge`, `size: md\|lg` / `columns` | Service grid tiles (56–64dp wells). `ActionGrid` pads the last row. |
| `PromoBanner` | `title`, `message`, `eyebrow`, `ctaLabel`, `onPress`, `icon`, `image`, `gradient`, `onDismiss`, `dismissLabel` | Offers/rewards. testID `${testID}-dismiss`. |
| `Stepper` / `Timeline` | `steps: { key, title, status: complete\|current\|upcoming\|error, description?, meta?, icon? }[]` | Stepper = horizontal flow progress; Timeline = vertical status history. |
| `SegmentedTabs` | `options` (+`count`), `value`, `onChange`, `variant: pill\|underline`, `scrollable`, `testID` | Animated indicator; `tab` semantics; 44dp targets. |
| `PressableScale` / `usePressScale(to?)` | Pressable props + `style` (inner) / `containerStyle` (outer) | Native-driver spring; no-op under reduce motion. |
| `FadeInUp` / `FadeIn` | `index` (stagger), `delay`, `duration`, `offset` | Mount animation for sections; instant under reduce motion. Don't wrap every row of long lists. |
| `useReducedMotion()` | | Live OS "reduce motion" flag. |

Existing components gained optional props only: `Card` (`variant: surface|elevated|tonal`, `radius`),
`SegmentedControl` (`testID`, `accessibilityLabel`; segments now ≥ 44dp effective target).

## Rules of thumb

- Motion uses React Native `Animated` (native driver), **not Reanimated**: importing
  `react-native-reanimated` in jest crashes (`[Worklets] Native part … not initialized`) unless `jest.setup.ts`
  mocks it, and every test importing `@/components/ui` would break.
- Every touchable: `accessibilityRole` + `accessibilityLabel`, ≥ 44×44 (use `hitSlop` for compact text links).
- Money is integer minor units end to end → render with `MoneyText`, never `toFixed`.
- Dark mode: prefer `Card variant="elevated"` / `colors.surfaceElevated` + `colors.highlight` border for raised
  surfaces; gradients come from `t.gradients` (already tuned per scheme).
