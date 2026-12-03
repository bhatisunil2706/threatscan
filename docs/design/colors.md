# ThreatScan colour palette

Tokens live in `src/app/globals.css`; severity, status and category class maps in `src/lib/ui/palette.ts`. Use those instead of raw Tailwind colours so light and dark mode stay in step.

## Principles

1. **Severity is one warm ramp, darker = more severe** (as in GitLab's and PatternFly's severity scales). Critical is crimson, High red-orange, Medium amber, Low neutral grey. The order holds in dark mode, where Critical stays the most intense.
2. **Green means resolved / success only.** Low severity is never green.
3. **Categories never look like severity.** Engines use cool tints: security indigo, privacy teal, AI violet. STRIDE categories are neutral labels.
4. **Don't rely on colour alone.** Severity always has a text label; cards use a coloured left edge plus a labelled badge. Chart colours keep at least 3:1 contrast against the surface (WCAG 1.4.11).
5. **Scales with roles.** The primary is the Radix indigo scale: tinted backgrounds (steps 2–4), borders (6–8), solid fills that carry white text (9–10), and readable text (11–12).

## Tokens

| Role | Light | Dark |
|---|---|---|
| Primary | `#3e63dd` | `#5472e4` |
| Page / surface / subtle | `#f7f8fa` / `#ffffff` / `#f0f1f4` | `#111318` / `#18191f` / `#212329` |
| Text primary / secondary / muted | `#1c2024` / `#4b5162` / `#80838d` | `#edeef0` / `#b0b4ba` / `#7c808a` |
| Sidebar | `#10162a` | `#0b0e1a` |
| Critical (solid / text) | `#a4161a` / `#8a1116` | `#e5484d` / `#ffb3b0` |
| High | `#e5522b` / `#b8391a` | `#f0703f` / `#ffa585` |
| Medium | `#d97706` / `#925106` | `#e8a33a` / `#f5c26b` |
| Low | `#8b8d98` / `#55596a` | `#6e727d` / `#b0b4ba` |
| Success | `#2a7e3b` on `#e9f6ec` | `#71d083` on `#13261a` |

Existing pages that use Tailwind's `blue`, `yellow` and `slate` classes pick the palette up automatically: those three families are remapped in `@theme`. New code should use the tokens and `palette.ts`.

## Dark mode

The theme toggle sets `.dark` on `<html>`; `dark:` utilities follow that class (`@custom-variant dark`), not the operating-system setting.
