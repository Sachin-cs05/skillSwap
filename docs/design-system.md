# SkillSwap Design System

**Version:** Phase 4.1  
**Applies to:** `@skillswap/web` (`apps/web/src/index.css`, `apps/web/tailwind.config.js`, `apps/web/src/context/ThemeContext.tsx`)

---

## 1. Visual Identity & Design Principles

**SkillSwap** is a peer-to-peer academic learning and student collaboration platform. Its visual system is built for daily university study sessions, long reading/coding blocks, and focused partner collaboration:

- **Content-first clarity:** Calm neutral surfaces (`#F7F8FA` light canvas, `#101318` dark canvas) keep code editors, whiteboards, schedules, and messages legible.
- **Single coherent accent:** Academic Indigo (`#4F46E5` in light mode, `#818CF8` in dark mode) highlights primary actions and active navigation state without neon glows or competing gradients.
- **Structural restraint:** Visual hierarchy comes from 1px borders, predictable 4px/8px spacing, alignment, and typographic weight rather than heavy shadows or decorative motion.

---

## 2. Semantic Color Tokens

All color tokens are defined as space-delimited RGB triplets in `apps/web/src/index.css` (`:root` and `.dark`) and mapped in `apps/web/tailwind.config.js` so Tailwind opacity modifiers (`bg-primary/15`, `border-danger/25`) work uniformly.

### Light Theme (`:root`)

| Token | CSS Variable | Hex | Usage |
|---|---|---|---|
| Canvas Background | `--color-bg` | `#F7F8FA` | Primary application viewport background |
| Secondary Background | `--color-bg-secondary` | `#F1F3F6` | Footers, secondary panels, modal footers |
| Surface / Card | `--color-surface` / `--color-card` | `#FFFFFF` | Cards, inputs, topbar, sidebar |
| Elevated Surface | `--color-surface-elevated` | `#FFFFFF` | Dialogs, dropdown menus, tooltips |
| Muted Surface | `--color-surface-muted` | `#F1F3F6` | Secondary containers, tab rails, subtle chips |
| Surface Hover | `--color-surface-hover` | `#EBEEF2` | Interactive row/button hover background |
| Border | `--color-border` | `#E2E8F0` | Standard 1px strokes and section dividers |
| Subtle Border | `--color-border-subtle` | `#EEF2F6` | List separators and skeleton borders |
| Strong Border | `--color-border-strong` | `#CBD5E1` | Hover borders and scrollbar thumbs |
| Primary Text | `--color-foreground` | `#202B3C` | Headings and primary body copy |
| Secondary Text | `--color-foreground-secondary` | `#526074` | Supporting labels and descriptions |
| Muted Text | `--color-foreground-muted` | `#5C6A7E` | Timestamps, keyboard hints, metadata |
| Primary Action | `--color-primary` | `#4F46E5` | Primary buttons, focus indicators, links |
| Primary Hover | `--color-primary-hover` | `#4338CA` | Primary hover fill |
| Primary Ink | `--color-primary-foreground` | `#FFFFFF` | Foreground on filled `bg-primary` |
| Accent Background | `--color-accent-bg` | `#EEF2FF` | Active sidebar items, selected options |
| Accent Ink | `--color-accent-fg` | `#4338CA` | Text/icons on `bg-accent-subtle` |
| Focus Ring | `--color-ring` | `#4F46E5` | `:focus-visible` outline (`2px` + `2px` offset) |
| Success | `--color-success` / `-bg` / `-fg` | `#16836B` / `#ECFDF5` / `#0F6E59` | Verified status, confirmations |
| Warning | `--color-warning` / `-bg` / `-fg` | `#B45309` / `#FFFBEB` / `#92400E` | Verification reminders, caution banners |
| Error / Danger | `--color-error` / `-bg` / `-fg` | `#DC2626` / `#FEF2F2` / `#B91C1C` | Form errors, destructive actions |

### Dark Theme (`.dark`)

| Token | CSS Variable | Hex | Usage |
|---|---|---|---|
| Canvas Background | `--color-bg` | `#101318` | Primary application viewport background |
| Secondary Background | `--color-bg-secondary` | `#14181F` | Secondary containers |
| Surface / Card | `--color-surface` / `--color-card` | `#181D25` | Cards, inputs, topbar, sidebar |
| Elevated Surface | `--color-surface-elevated` | `#202631` | Dialogs, popovers, dropdowns |
| Muted Surface | `--color-surface-muted` | `#202631` | Tab rails, secondary buttons |
| Surface Hover | `--color-surface-hover` | `#262D3A` | Interactive hover fill |
| Border | `--color-border` | `#303846` | Standard 1px borders |
| Subtle Border | `--color-border-subtle` | `#242A36` | Subtle list rules |
| Strong Border | `--color-border-strong` | `#475366` | Hover borders |
| Primary Text | `--color-foreground` | `#F1F5F9` | Primary headings and body text |
| Secondary Text | `--color-foreground-secondary` | `#A1ACBA` | Supporting labels |
| Muted Text | `--color-foreground-muted` | `#8C98A8` | Metadata & secondary captions |
| Primary Action | `--color-primary` | `#818CF8` | Primary accent and dark-mode buttons |
| Primary Hover | `--color-primary-hover` | `#A5B4FC` | Hover state for primary actions |
| Primary Ink | `--color-primary-foreground` | `#101318` | High-contrast ink on filled `#818CF8` |
| Accent Background | `--color-accent-bg` | `#25284D` | Active sidebar items |
| Accent Ink | `--color-accent-fg` | `#C7D2FE` | Active label/icon ink |
| Focus Ring | `--color-ring` | `#818CF8` | Accessible keyboard focus indicator |
| Success | `--color-success` / `-bg` / `-fg` | `#34D399` / `#103A2E` / `#6EE7B7` | Verified status, confirmations |
| Warning | `--color-warning` / `-bg` / `-fg` | `#FBBF24` / `#422C0E` / `#FDE68A` | Reminders and offline status |
| Error / Danger | `--color-error` / `-bg` / `-fg` | `#F87171` / `#451619` / `#FECACA` | Errors and destructive actions |

---

## 3. Light, Dark, and Theme Persistence

- Theme mode supports `'light' | 'dark' | 'system'` via `ThemeProvider` (`ThemeContext.tsx`).
- Preferences persist in `localStorage` (`skillswap_theme`, `skillswap_reduced_motion`) and sync to backend user preferences when authenticated.
- `apps/web/index.html` runs a blocking inline script before React mounts to set `.dark`, `.reduce-motion`, and `<meta name="theme-color">` (`#F7F8FA` or `#101318`) with zero theme flash.

---

## 4. Typography Scale

Font stack: `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif` (local Inter preferred without blocking external font requests).

| Role | Size | Weight | Tracking / Line Height |
|---|---|---|---|
| Marketing Hero Heading | `40px–56px` | `700`–`800` | Tight (`-0.025em`) |
| Application Page Title (`PageHeader`) | `24px–28px` | `700` | Tight (`1.2`) |
| Section Heading (`SectionHeader`) | `18px–20px` | `600` | Snug (`1.3`) |
| Card Title | `14px–16px` | `600` | Standard (`1.4`) |
| Body Text | `14px–16px` | `400` | Comfortable (`1.5`) |
| Secondary / Form Label | `12px–14px` | `500` | `1.4` |
| Supporting Metadata / Kbd | `12px` minimum for body/labels (`11px` only for compact `<kbd>`) | `500` | `1.3` |

---

## 5. Spacing, Sizing & Layout Scale

Standardized `4px / 8px` rhythm:

- **Micro gaps:** `4px` (`gap-1`), `8px` (`gap-2`), `12px` (`gap-3`)
- **Card / form padding:** `16px` (`p-4`) to `24px` (`p-6`)
- **Section rhythm:** `24px` (`space-y-6`) to `32px` (`py-8`)
- **Shell dimensions:** Topbar `56px` (`h-14`), Desktop sidebar expanded `240px` (`w-60`), Collapsed / Tablet rail `68px` (`w-[68px]`), Mobile touch targets `>= 44px`.
- **Container widths (`PageContainer`):**
  - `narrow`: `max-w-4xl` (`896px`)
  - `standard`: `max-w-7xl` (`1280px`)
  - `wide`: `max-w-[1440px]` (`1440px`)
  - `full`: Full-width flex workspace (`/chat`, `/code/:workspaceId`, `/study-rooms/:roomId`)

---

## 6. Border Radii & Elevation

- **Small controls (badges, small chips):** `6px` (`rounded-md`)
- **Buttons, inputs, selects, alerts:** `8px` (`rounded-lg` / `rounded-control`)
- **Cards and dropdown menus:** `12px` (`rounded-xl` / `rounded-card`)
- **Dialogs and drawers:** `16px` (`rounded-2xl` / `rounded-panel`)
- **Elevation:** 1px semantic borders are primary (`border-border`); subtle elevation (`shadow-xs`, `shadow-sm`, `shadow-md`, `shadow-lg`) is reserved for cards, active tabs, and modal overlays. Legacy neon glows and decorative background orbs are disabled.

---

## 7. Icons & Motion

- **Icons:** Exclusively `lucide-react` at standard stroke width (`2`), sized `14px`–`16px` inside controls and `18px`–`20px` in sidebar/navigation and empty states. Decorative icons use `aria-hidden="true"`.
- **Motion:** Functional transitions use `150ms–200ms`. Both OS `@media (prefers-reduced-motion: reduce)` and SkillSwap's in-app `reduce-motion` preference disable animations and transitions globally.

---

## 8. Accessibility & Responsive Rules

- Keyboard focus uses `:focus-visible` `2px` `--color-ring` outlines with `2px` offset.
- A `"Skip to main content"` link targets `#main-content` inside `AuthLayout` and `AppShell`.
- Color pairings between text (`--color-foreground`, `--color-foreground-secondary`, `--color-foreground-muted`) and backgrounds (`--color-bg`, `--color-surface`) are calibrated for WCAG AA contrast and never rely on color alone for status or errors.
- Responsive breakpoints target zero horizontal overflow across `320px`, `375px`, `390px`, `768px`, `1024px`, `1280px`, and `1440px`.
