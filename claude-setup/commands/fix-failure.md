---
description: Phase 6 — fix a failing test by treating the failure bundle as a prompt. Delegates to the test-fixer subagent.
argument-hint: <failure-bundle-id>
---

The user is asking you to fix a test failure. The failure bundle ID is: $ARGUMENTS

Steps:

1. Locate the bundle at `projects/<project>/failure-bundles/$ARGUMENTS/`.
2. Read `manifest.json` to learn the test ID, severity, and likely source files.
3. Read `prompt.md` — the auto-generated prompt for this failure.
4. Delegate the actual fix to the `test-fixer` subagent with that prompt as context.
5. After the subagent reports back, re-run the failing test to verify.
6. If green, summarize the fix for the user. If red, report iteration status (was budget hit?).

Hard limits:
- Source files only. Never modify test files unless flake is confirmed.
- Stay within `agenticLoop.writableGlobs` from the project's `config.yaml`.
- If the subagent reports "budget exhausted", escalate to the user with the work-in-progress diff.
