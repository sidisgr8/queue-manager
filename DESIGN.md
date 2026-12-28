---
name: "QueueSys — Dark Ticket Experience"
description: "Unified QueueSys design system fusing Warm Editorial tactile ticket-stub craft and serif headlines with Dark Ops obsidian surfaces and luminous tabular counters."
---

## Overview

QueueSys — Dark Ticket Experience brings physical boarding-pass and paper-stub tactility into a high-contrast nocturnal dispatch atmosphere. Editorial serif headlines (`Playfair Display`) establish human warmth and authority, while crisp humanist sans (`Instrument Sans`) and tabular monospace (`Red Hat Mono`) keep live wait counts, ticket numbers, and distances scannable at a glance.

## Colors

Deep obsidian and slate surfaces (never pure `#000000`, avoiding halation) paired with luminous signal amber for primary actions and active ticket passes, crisp emerald for live open queues, and sky cyan for location/secondary links.

- `canvas` / `background`: `#0B0E12`
- `lowest` (inset wells, hero ground): `#07090C`
- `surface` (main ticket stub, sidebar, panels): `#12171E`
- `subtle` (tear-off stub, elevated panels): `#181E27`
- `elevated` (hover state): `#202834`
- `line` (hairline / dashed perforation seam): `#26303D`
- `line-strong` (outline): `#475569`
- `ink` (on-surface text): `#F1F5F9`
- `ink-muted` (secondary text): `#94A3B8`
- `accent` / `primary` (amber): `#F59E0B` (pairs strictly with `#1C1000` text)
- `accent-soft`: `#3B2500` / text `#FCD34D`
- `mint` / `live`: `#34D399` / container `#093426` / text `#6EE7B7`
- `sky` / `secondary`: `#38BDF8` / container `#0B2E40` / text `#BAE6FD`
- `danger`: `#F87171` / container `#2D0606`

### Contrast Rules
- Every foreground text token must clear WCAG AA (`>= 4.5:1` for body text, `>= 3.0:1` for large text and UI borders) against its container surface.
- Never place `#475569` on body copy; use `#F1F5F9` or `#94A3B8`.
- `#F59E0B` pairs exclusively with `#1C1000` for crisp button legibility.

## Typography

- **Display / Headlines**: `Playfair Display` (500–700)
- **Body / UI Labels**: `Instrument Sans` (400–600)
- **Ticket Codes / Numbers / Metadata**: `Red Hat Mono` (500–700, `tabular-nums`)

## Ticket-Stub Perforation & Notch Pattern

- **Horizontal queue stubs** split into a main info stub (`#12171E`) and a tear-off action stub (`#181E27`) divided by a `1px` dashed perforation (`border-dashed border-line`).
- **Stub notches** are carved at the perforation seam using semicircular cutouts matching the surrounding ground color (`bg-canvas border border-line rounded-full`).
- **Vertical ticket passes** separate header from body with a horizontal dashed perforation and left/right edge notches.

## Anti-Patterns (Strictly Forbidden)
- No purple/violet/indigo AI SaaS gradients or glowing neon blobs.
- No glassmorphism (`backdrop-blur`) or heavy drop shadows.
- No uniform 3-column icon-box card grids or decorative numbering badges.
- No invented customer logos, fake testimonials, fake adoption stats, or fake accuracy percentages.
