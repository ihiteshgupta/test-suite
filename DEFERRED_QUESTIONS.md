# Deferred Questions — autonomous Phase 3-7 run

> Started 2026-05-04. Logged here per the autonomous-mode protocol so judgment
> calls don't block progress but stay reviewable. Surface these at the next
> session-resume.

## Phase 3 — Coverage Matrix

(none yet — populated as I go)

## Phase 4 — Mobile + API

- **Mobile inventory generation is unimplemented.** The Maestro emitter takes whatever mobile-layer items already exist in the inventory, but the discovery side never produces any (the crawler is web-only). Generating a mobile inventory needs accessibility-tree introspection of a running app, which needs an iOS simulator / Android emulator I don't have here. **Open question:** when you have a physical device or emulator available, should mobile discovery use Maestro's `view hierarchy` command, or Appium's accessibility tree, or both? Phase 4 leaves this as a stub — clarify before building the mobile crawler.
- **Body generation for POST/PUT/PATCH contract tests.** Currently sent with no body, so APIs that require bodies will return 4xx; if 4xx is in the declared set we pass, else we fail. Could auto-generate sample bodies from the OpenAPI schema. Deferred — works for now but worth revisiting once we have a real API to test against.

## Phase 5 — Self-Healing + CI

(none yet)

## Phase 6 — Agentic Feedback Loop

(none yet)

## Phase 7 — Dronacharya Drop-In

(none yet)
