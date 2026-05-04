---
description: Run the self-check to verify the framework is wired up correctly.
---

Run the self-check end-to-end. Steps:

1. Run `npm run verify`.
2. Report whether all checks passed (Phase 0 covers 4 checks, Phase 1 adds 1 more = 5 total).
3. If any failed, read the failing check's source in `scripts/verify.mjs` and explain the failure mode.

Don't modify code unless asked — this is a diagnostic command.
