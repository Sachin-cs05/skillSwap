# SkillSwap UI Component Guide

All core reusable primitives live under `apps/web/src/components/ui/` and are re-exported from `apps/web/src/components/ui/index.ts`.

---

## 1. Actions & Navigation (`Button.tsx`)

### `Button`
- **Variants:** `primary`, `secondary`, `outline`, `ghost`, `danger`, `destructive` (alias of `danger`), `accent`
- **Sizes:** `sm` (`h-8`), `md` (`h-9`), `lg` (`h-11`), `icon` (`h-9 w-9`, or combine `size="sm" | "md" | "lg"` with `iconOnly`)
- **Defaults & Accessibility:** Defaults to `type="button"`. Setting `isLoading` disables clicks and sets `aria-busy="true"`. Icon-only buttons require `aria-label`.

```tsx
<Button variant="primary" size="md" isLoading={saving} type="submit">
  Save Changes
</Button>

<Button variant="ghost" size="icon" aria-label="Close panel" onClick={onClose}>
  <X className="w-4 h-4" />
</Button>
```

### `ButtonLink` & `buttonVariants`
Use `ButtonLink` instead of nesting `<Button>` inside `<Link>` so navigation links render valid `<a>` semantics without nested interactive elements.

```tsx
<ButtonLink to="/discover" variant="outline" size="sm" leftIcon={<Compass className="w-4 h-4" />}>
  Find Partners
</ButtonLink>
```

---

## 2. Form Controls (`FormField.tsx`, `Input.tsx`, `Textarea.tsx`, `Select.tsx`, `Checkbox.tsx`)

Every form control automatically generates a unique `id` via `useId()` (when `id` is omitted), binds `<label htmlFor>`, shows accessible required indicators (`*` + screen-reader `(required)`), sets `aria-invalid`, and connects error/helper copy via `aria-describedby`.

### `Input` & `PasswordInput`
- Supports `label`, `error`, `helperText`, `leftIcon`, `rightElement`, `required`, and `showPasswordToggle`.
- `PasswordInput` enables a keyboard-accessible show/hide toggle button with dynamic `aria-label`.

### `Textarea`, `Select`, `Checkbox`, `RadioGroup`
- `Select`: accepts `options: SelectOption[]` or `<option>` children with semantic border/focus states.
- `Checkbox`: pairs a native checkbox with optional `description` and `FormError`.
- `RadioGroup`: renders an accessible `<fieldset>` + `<legend>` card radio list.

```tsx
<Input
  label="Student Email"
  type="email"
  required
  value={email}
  onChange={(e) => setEmail(e.target.value)}
  error={errors.email}
  helperText="Use your university or college address."
/>
```

---

## 3. Content & Display (`Card.tsx`, `Badge.tsx`, `Avatar.tsx`, `PageHeader.tsx`)

- **`Card`**: variants `default` (`bg-card`), `muted` (`bg-surface-muted`), `elevated` (`bg-surface-elevated` with `shadow-md`), and legacy compatibility alias `glass` (mapped cleanly to `elevated`).
- **`Badge`**: semantic status tones `brand`, `accent`, `neutral`, `outline`, `success`, `warning`, `danger`; optional static `dot` indicator.
- **`Avatar`**: accepts `src`, `name`, `size` (`xs` | `sm` | `md` | `lg` | `xl`). Automatically falls back to uppercase initials inside an accessible `role="img"` badge if `src` is missing or fails to load (`onError`).
- **`PageHeader` & `SectionHeader`**: enforce typographic hierarchy (`h1` / `h2`), subtitle formatting, and responsive action button wrapping.
- **`Divider` & `Skeleton`**: section separators (`horizontal` / `vertical`, optional centered label) and loading placeholders.

---

## 4. Feedback & Overlays (`Alert.tsx`, `EmptyState.tsx`, `Spinner.tsx`, `Dialog.tsx`, `DropdownMenu.tsx`, `Tabs.tsx`)

- **`Alert`**: variants `info`, `success`, `warning`, `error` with `role="alert"` and optional `onClose`.
- **`EmptyState`**: icon container, clear heading/description, and non-nested `ButtonLink` / `Button` action.
- **`Spinner`**: `role="status"` + `aria-live="polite"` with screen-reader fallback label.
- **`Dialog` & `ConfirmDialog`**:
  - Traps initial focus on open, locks body scroll, prevents background click-through, closes on `Escape` unless `closeDisabled={true}`, and restores focus to the triggering element when closed.
  - Exposes `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, and `aria-describedby`.
- **`DropdownMenu`**: keyboard-dismissible (`Escape`), click-outside closed, `aria-haspopup="menu"`, `aria-expanded`, `role="menu"`, and `role="menuitem"`.
- **`Tabs`, `Tooltip`, `Toast`**: accessible `role="tablist"` / `role="tab"` / `aria-selected`, `role="tooltip"` hover/focus hints, and `role="status"` notifications.

---

## 5. Compatibility Notes

All existing Phase 1–3 imports (`Button`, `Input`, `Card`, `Badge`, `Alert`, `EmptyState`, `Spinner`) remain backward-compatible. Legacy variant names (`Button variant="danger"`, `Card variant="glass"`) continue to work cleanly without breaking callers.
