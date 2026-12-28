---
name: Sensorium
colors:
  surface: '#fff8f6'
  surface-dim: '#e5d7d2'
  surface-bright: '#fff8f6'
  surface-lowest: '#ffffff'
  surface-low: '#fff1ec'
  surface-container: '#faebe6'
  surface-high: '#f4e5e0'
  surface-highest: '#eedfda'
  on-surface: '#2e211c'
  on-surface-variant: '#764c3c'
  inverse-surface: '#372f2b'
  inverse-on-surface: '#fdeee8'
  outline: '#a5857a'
  outline-variant: '#ddc0b8'
  primary: '#9d3d1c'
  on-primary: '#ffffff'
  primary-container: '#bd5532'
  on-primary-container: '#fffbff'
  inverse-primary: '#ffb59e'
  secondary: '#615e58'
  on-secondary: '#ffffff'
  secondary-container: '#e7e2da'
  on-secondary-container: '#67645e'
  tertiary: '#695851'
  on-tertiary: '#ffffff'
  tertiary-container: '#837069'
  on-tertiary-container: '#fffaff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  like: '#ba1a1a'
  chat-outgoing: '#B5573A'
  primary-fixed: '#ffdbd0'
  primary-fixed-dim: '#ffb59e'
  on-primary-fixed: '#3a0b00'
  on-primary-fixed-variant: '#802908'
  secondary-fixed: '#e7e2da'
  secondary-fixed-dim: '#cbc6be'
  on-secondary-fixed: '#1d1b17'
  on-secondary-fixed-variant: '#494641'
  tertiary-fixed: '#f6ddd5'
  tertiary-fixed-dim: '#d9c2b9'
  on-tertiary-fixed: '#251913'
  on-tertiary-fixed-variant: '#53433d'
  background: '#fff8f6'
  on-background: '#211a17'
  surface-variant: '#eedfda'
colors-dark:
  background: '#181818'
  on-background: '#fcf9f2'
  surface: '#181818'
  surface-dim: '#181818'
  surface-bright: '#2a2a2a'
  surface-lowest: '#111111'
  surface-low: '#1f1f1f'
  surface-container: '#222222'
  surface-high: '#2a2a2a'
  surface-highest: '#333333'
  on-surface: '#fcf9f2'
  on-surface-variant: '#A8A29E'
  inverse-surface: '#fcf9f2'
  inverse-on-surface: '#181818'
  inverse-primary: '#818cf8'
  outline: '#78736F'
  outline-variant: '#404040'
  primary: '#2F6BEE'
  on-primary: '#ffffff'
  primary-container: '#1E3A8A'
  on-primary-container: '#DBEAFE'
  primary-fixed: '#DBEAFE'
  primary-fixed-dim: '#93C5FD'
  on-primary-fixed: '#172554'
  on-primary-fixed-variant: '#1D4ED8'
  secondary: '#cbc6be'
  on-secondary: '#33312c'
  secondary-container: '#4a4842'
  on-secondary-container: '#e7e2da'
  secondary-fixed: '#e7e2da'
  secondary-fixed-dim: '#cbc6be'
  on-secondary-fixed: '#1d1b17'
  on-secondary-fixed-variant: '#494641'
  tertiary: '#d9c2b9'
  on-tertiary: '#3b2d27'
  tertiary-container: '#53433d'
  on-tertiary-container: '#f6ddd5'
  tertiary-fixed: '#f6ddd5'
  tertiary-fixed-dim: '#d9c2b9'
  on-tertiary-fixed: '#251913'
  on-tertiary-fixed-variant: '#53433d'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  like: '#e5484d'
  chat-outgoing: '#3568C9'
typography:
  display:
    fontFamily: Plus Jakarta Sans
    className: font-display
  sans:
    fontFamily: Plus Jakarta Sans
    className: font-sans
  brand:
    fontFamily: Special Elite
    className: font-brand
  body-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  label-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: 0.01em
  label-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
rounded:
  sm: 0.25rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  2xl: 2rem
  pill: 9999px
spacing:
  unit: 8px
  container-margin: 24px
  gutter: 16px
  section-gap: 40px
---

## Brand & Style

This design system is built for a brand centered on intimacy, slow-living, and meaningful human connection. The visual narrative balances **Tactile Modernism** with **Minimalism**, creating an environment that feels like a digital sanctuary. 

The emotional response is one of calm, safety, and groundedness. This is achieved through a "warm-light" interface that avoids the sterile coldness of typical tech platforms. The aesthetic prioritizes human faces, natural elements, and soft transitions to encourage vulnerability and reflection.

Key pillars:
- **Serenity:** Generous whitespace and a muted, earthy palette.
- **Humanity:** High-contrast, editorial typography that feels "written" rather than "programmed."
- **Depth:** Subtle layers and soft-edged containers that mimic physical paper or smooth stones.

## Colors

The palette is inspired by the "Golden Hour" (the transition between day and night). 

- **Primary (Terracotta):** A warm, clay-inspired earth tone used for primary actions, progress indicators, and key brand moments. It evokes the warmth of a campfire.
- **Secondary (Cream/Parchment):** The foundational surface color. It is softer on the eyes than pure white, providing a tactile, organic feel.
- **Tertiary (Deep Cocoa):** A muted warm brown used for tertiary containers and supporting text, keeping the warm tonal profile.
- **Neutral (Warm Slate):** Used for secondary text (`on-surface-variant`), borders, and inactive states (`outline`/`outline-variant`).
- **Status (semantic):** Cluster and time-of-day cues use Tailwind status colors rather than custom tokens: `emerald` for active, `amber` for in-progress or warning, and `sky` for time-of-day accents. Error states use the Material `error` roles (`#ba1a1a` light, `#ffb4ab` dark); the liked heart uses `like` and destructive actions use the platform `destructive` token on mobile.

## Dark Mode

Dark mode is **"Ink & Parchment"**, a warm inversion inspired by the Brutal Luxury treatment of emmanuelmathew.dev. The warm cream surfaces of the light theme become a neutral warm charcoal (`#181818`), text becomes warm cream (`#fcf9f2`), and interactive elements use blue (`#2F6BEE`, white text 4.71:1, AA) that holds contrast on dark while staying comfortable for prolonged nighttime use. Dark borders use `outline-variant` (`#404040`) so cards and inputs stay visibly bounded on `#181818`. Surfaces stay **neutral** (not brown-tinted) so the dark theme reads clean, editorial, and calm, never cold, never muddy.

Behavior:

- **Three modes:** `light`, `system` (default), and `dark`. `system` follows the OS `prefers-color-scheme` and reacts to live changes.
- **Mechanism:** a `dark` class on `<html>` swaps the design tokens; components never branch on theme. A `sensorium:theme` value in `localStorage` persists the choice. A tiny inline script in `index.html` applies the saved/system theme before first paint to prevent flash of the wrong theme.
- **Tokens:** the dark values live in the `colors-dark` front-matter above and mirror the light set with two known exceptions: `surface-variant` is light-only and the `tertiary-fixed` family is dark-only (neither is emitted into `src/index.css`). No new hue families are introduced.
- **Accent:** `--color-primary: #2F6BEE` (blue) is the single vivid moment on dark, used for actions, active states, and brand highlights including the themeable logo mark (which inherits `primary`, so it renders terracotta `#9d3d1c` in light mode and blue in dark mode). Semantic colors stay independent of the accent: the liked heart uses `--color-like` (red `#ba1a1a` in light, luminous red `#e5484d` in dark), destructive stays on the `error` roles, success green, warning amber. Mobile adds a `destructive` token (`#ba1a1a` light, `#ff5c5c` dark) for destructive actions such as delete icons and confirmation labels, where the `error` tone reads as pink on dark surfaces. Entry buttons such as Delete account and Leave cluster stay neutral; red text appears on the confirmation action, in destructive menus and sheets, and on destructive icons.
- **Elevation:** shadows go deeper and more neutral in dark mode; prefer the same token classes over `dark:shadow-*` variants.
- **Identity preserved:** typography (Plus Jakarta Sans / Special Elite), radii, and the soft, tactile tone of the light theme are unchanged in dark mode; only the color treatment inverts.
- **Toggle placement:** a theme toggle is available on the app shell header (top nav desktop, slim bar mobile) and on public pages (landing, auth) via a compact icon menu (Light / System / Dark).

## Typography

The typographic system pairs a humanist sans-serif with a single typewriter accent used sparingly for brand moments.

- **Headlines:** all headings (`h1`-`h6`) render in Plus Jakarta Sans via the `font-display` token, weighted Semibold (`600`) in the app shell. Headlines stay tight and contemporary rather than decorative.
- **Body & Labels:** Plus Jakarta Sans (`font-sans`) with open counters and friendly, rounded terminals. It keeps the UI feeling modern and accessible.
- **Brand:** the "Sensorium" wordmark (on the landing page, auth layouts, and the app shell header) uses **Special Elite** (`font-brand`), a typewriter-style face with monospace fallback, with wide letter-spacing (`0.15em` to `0.2em`). It is reserved for the wordmark only; it is never used for body copy or interface text.
- **Styling:** generous line heights (1.5x body) keep the UI from feeling cluttered. The two fonts are loaded from `@fontsource` (Plus Jakarta Sans 400-700, Special Elite 400) in `src/main.tsx`.
- **Mobile app:** body text and most headings use the platform system font. Plus Jakarta Sans is loaded in `mobile/app/_layout.tsx` and used through the `fonts` tokens in `mobile/src/lib/theme-tokens.ts`; post titles use the SemiBold face at 17px with -0.2 letter spacing. Post cards use 16px padding; the header stacks the author over a meta line (cluster name, then a short age such as `3h` or `2d` in feeds and the full date and time on the post detail view, then `edited`), and the post actions button sits in the top-right corner, outside the card link. The body is 15px, 4px below the title. Like and Comment split the action row into equal halves, each a 48px pill with a 22px icon and a label centered in its half; only the icon and word are centered and the count hangs off the word, so the icon and word never move as the count changes (`Like · 3`, `Comment · 0`: counts always show, including zero); a liked post fills the heart in `like` while the label stays `on-surface-variant`. Set `fontFamily` alone on these, never `fontWeight`, because Android falls back to the system font when a weight is added to a single-weight custom family.

## Layout & Spacing

The layout philosophy follows a **Fluid Content Model** with strict safe-area margins. 

- **Grid:** On mobile, use a 4-column layout. On desktop, a 12-column centered layout with a max-width of 1200px.
- **Rhythm:** An 8px base unit drives all spacing. For vertical rhythm between components, favor "breathable" gaps (e.g., 24px or 32px) over dense packing.
- **Safe Areas:** Screens should feature a 24px horizontal margin to ensure content doesn't feel cramped against device edges.
- **Image Integration:** Photography often breaks the container or uses organic, curved masks (e.g., the campfire arc) to blend the UI with the natural world.

## Elevation & Depth

Hierarchy is established through **Tonal Layering** and **Soft Shadows** rather than stark borders.

- **Surfaces:** The base layer is the primary cream surface color. On mobile, content cards and floating elements use the raised surface (white in light, near-black in dark), while grouped tiles use the tonal `surface-container`. On the web, content cards use the page surface with a 1px outline, and elevated panels use `surface-lowest`.
- **Shadows:** Two tokens: `soft` (`0 4px 20px`, tinted terracotta) for resting elevation and `lift` (`0 8px 32px`, deeper brown) for floating/popover elements. In light mode shadows are tinted with the primary terracotta or deep brown rather than pure black to maintain color harmony.
- **Depth Masks:** Use soft gradients or "mist" effects at the edges of photos to create a seamless transition between imagery and the interface.

## Shapes

The shape language is characterized by **Generous Radii**, mimicking organic forms like river stones.

- **Standard Elements:** Buttons and small cards use a 16px (1rem) radius.
- **Large Containers:** Section containers and top-level cards use 24px (1.5rem) or 32px (2rem) radii to emphasize softness and safety.
- **Interactive Elements:** Action-oriented items (chips, small buttons) may use pill-shaped (full-round) styling to distinguish them from structural layout components.
- **Mobile app:** cards and rows use the 24px (`xl`) radius. General content cards, sheets, dialogs, menus and auth panels keep one raised fill on `surfaceRaised` (white in light, `#111111` in dark) with a soft shadow and no border; post cards, the post composer, member and profile cards, Signals, queue cards and Settings sections all use that role, so light mode never mixes white and cream cards on the same screen. Notifications use `surface-container` for unread rows and `surfaceRaised` for read rows; nested elements inside a card use tonal surfaces rather than another outline; full pills are reserved for buttons, chips, and segmented controls. Cluster cards and mode cards use the `surfaceCard` role (`surface-container` in both themes), and nested chips and icon buttons stay tonal. The selected segment of a segmented control uses `surfaceSelected` (white in light, `surface-highest` in dark) on the `surface-container` track, and the switch thumb uses `surfaceRaised`. In mobile light mode the page stays the cream `#fff8f6` (`background` and `surface`), the chat room sits on that page cream, the chat composer input uses `surfaceRaised` in both schemes, and the mobile-only cream override of `surface-lowest` is gone. Modal scrims use the `scrim` token: a warm deep brown at 32% in light, so the cream page recedes without the muddy grey a neutral black scrim leaves, and neutral black at 40% in dark, where it disappears against the charcoal. Confirmation dialogs keep two stacked actions, confirming above Cancel. Only the confirming action carries a style: filled `primary` when it is safe, outlined in `destructive` when it removes something. Cancel is always a plain text row, so a destructive action is never the filled primary. Cluster appearances override the raised and tonal card roles too, so cluster screens no longer choose card colors by hand. The Android window background follows the theme (`expo-system-ui`) so the transparent system bars never show a white band. Secondary icon actions on cards are borderless icon buttons. In light mode both apps use a softer `on-surface` (`#2e211c`, 12:1 or better on every light surface) and a warmer `on-surface-variant` (`#764c3c`) for secondary text and icons instead of the older `#211a17` and `#56423c`, which read as a muddy gray on phone screens; it keeps at least 5.6:1 contrast on every light surface. Form fields (`Field`, `PasswordField`, the status message) rest on a soft `outline-variant` border and switch to `primary` while focused; other input borders use a lighter warm `outline` (`#a5857a`, 3.2:1 on the page cream, shared with the web), and form field labels are medium weight in `on-surface-variant` so forms are not a wall of bold near-black. Every tappable element is at least 48px in both dimensions (Android 48dp, above the iOS 44pt minimum) through its real size, not `hitSlop`, because Android ignores touches outside the parent view.

## Components

### Buttons
- **Primary:** Solid primary background (terracotta in light, blue in dark) with white text. High roundedness (pill-shaped). 
- **Secondary/Ghost:** Outlined with 1px primary or neutral borders. Use the `font-brand` (Special Elite) treatment sparingly for wordmark moments; interface buttons stay in Plus Jakarta Sans.

### Cards

- **Web parity:** the web app mirrors the mobile cards. Post cards sit on `surface-lowest` (white in light, `#111111` in dark) with no border, a header of author over a meta line (cluster name, a short age such as `3h` in feeds, `edited`), the actions button in the top-right corner, a 5-line preview that ends with an inline `… more`, and evenly spaced `Like · n` and `Comment · n` items. Cluster cards drop the status line: mode and member count on top, then a chat circle with the unread badge and the cluster name.
- **Cluster themes:** a member can give each cluster a personal chat theme (Default, Lavender, Sage, Ocean) from the cluster's Appearance section. The mobile palettes live in `mobile/src/lib/cluster-appearance.ts`. In light mode each one also replaces the warm supporting colors (text, input borders, shadows, scrim) with its own hue and keeps cards white, like Default; in dark mode those stay the app's own. On mobile, the themed chat and cluster pages share a nearly white background in light mode, so color stays on bubbles, buttons, icons and small labels: large quiet boxes such as empty states use `surfaceLow`. In dark mode every gray and black (page, cards, boxes, labels, outlines, received bubbles) is the app theme's own in every cluster theme; only the accent, sent bubbles and the cluster card on Home change. In both modes cards have no outline and rows inside a card are filled with `surfaceLow`, except the Governance actions in light mode, which use `surface-container` with white icon squares. The web palettes are `[data-cluster-appearance]` token overrides in `src/index.css` that still use the earlier light and dark colors, applied to the cluster area (and the modals opened from it) and to its cluster card. The app navigation around a cluster keeps the app theme. The choice is stored on the device only.
- Surfaces should be white or a very light cream.
- Padding should be generous (20px or 24px) to ensure internal elements breathe.
- Content within cards is organized by soft dividers (1px, low-opacity neutral).

### Input Fields
- Subtle, light-colored backgrounds with no heavy borders.
- Labels are small, uppercase or bolded `label-md` for clarity.

### Chips & Tags
- Used for status (e.g., "8/8 members") or categories. 
- Use semi-transparent versions of the primary color or soft neutral backgrounds.

### Navigation
- Bottom navigation uses a clean, line-icon style. On mobile the active tab switches to the filled weight of its icon, except Notifications, whose bell stays an outline with only the clapper filled.
- The active state is indicated by a primary color shift and a subtle label change.

### Icons
- Use thin to medium stroke weights with rounded caps. The web app uses Lucide; the mobile app uses Phosphor (`phosphor-react-native`) at the regular weight, bold where a heavier stroke is needed, and fill only for active or selected states (active tab, liked heart) and for the play and pause icons of voice notes. The Home tab, Posts tab, trash, pencil, gear, post comment, and cluster chat icons are custom on mobile (`TabIcons.tsx`, `TrashIcon.tsx`, `PencilIcon.tsx`, `GearIcon.tsx`, `CommentIcon.tsx`, `ChatIcon.tsx`): use them instead of Phosphor's.
- Icons should feel illustrative and light, never heavy or blocky.