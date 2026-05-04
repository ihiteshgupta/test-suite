---
description: Start work on the next unfinished phase from PLAN.md.
---

Pick up where the project left off. Steps:

1. Read `CLAUDE.md` and `PLAN.md` to find the current phase status.
2. Identify the next phase that is not marked complete.
3. Outline the concrete tasks for that phase as a TodoList.
4. Confirm the plan with the user before starting implementation.
5. Once confirmed, execute the tasks in order.

Constraints:
- Don't skip phases without explicit approval.
- After every code change to `packages/core`, `packages/adapter-*`, or `paths.ts`, run `npm run verify` to confirm the foundation still holds.
- Keep changes small and committed often — one focused commit per task.
