import type { DiscoveryInventoryItem, ProjectConfig } from "@mtest/core";

/**
 * Prompt-template version. Bumping invalidates every manifest entry across
 * all projects — use semver-ish dates so a change reads as "system prompt
 * changed on YYYY-MM-DD".
 */
export const PROMPT_VERSION = "2026.05.04-v1";

export interface PageGroup {
  /** Stable group key, e.g. "web:/login" or "api:/users". */
  key: string;
  /** Display label used in the spec's describe() block. */
  label: string;
  /** Items in this group. */
  items: DiscoveryInventoryItem[];
}

export interface ProjectContext {
  name: string;
  description?: string;
  baseUrl: string;
  auth: ProjectConfig["auth"];
}

export interface BuildPromptInput {
  pageGroup: PageGroup;
  projectContext: ProjectContext;
  categories: ReadonlyArray<string>;
}

export interface BuiltPrompt {
  /** Cacheable, project-stable system prompt. */
  system: string;
  /** Per-call user prompt — small, varies per page group. */
  user: string;
}

/**
 * Assemble the (system, user) pair for one page group's spec generation.
 *
 * The system prompt is intentionally large and project-stable: Playwright
 * conventions, output-format contract, category guidance, and project-level
 * context (name, baseUrl, auth strategy) — all of which live above the
 * `cache_control: ephemeral` breakpoint so subsequent calls in the same run
 * read from cache at ~10% of base price.
 *
 * The user prompt carries only the per-page variability (route, items,
 * categories selected) so each page-group call has minimal uncached tokens.
 */
export function buildPrompt(input: BuildPromptInput): BuiltPrompt {
  const { pageGroup, projectContext, categories } = input;

  const system = renderSystemPrompt(projectContext);
  const user = renderUserPrompt(pageGroup, categories);

  return { system, user };
}

function renderSystemPrompt(ctx: ProjectContext): string {
  const authBlock = renderAuthBlock(ctx.auth);
  return `# Role

You are a senior QA engineer generating Playwright Test specs for the project "${ctx.name}".${
    ctx.description ? `\n\nProject description: ${ctx.description}` : ""
  }

The base URL of the system under test is ${ctx.baseUrl}. Every test you write
will run against this base URL — paths in the inventory are relative to it.

# Test framework

You are writing tests for **Playwright Test** (the @playwright/test runner),
not Mocha, Jest, Vitest, or Cypress. Use ONLY APIs from @playwright/test.

Required imports at the top of every spec you generate:

\`\`\`ts
import { test, expect } from '@playwright/test';
\`\`\`

# Output format — strict contract

Your entire response must be a SINGLE fenced TypeScript code block, opened with
\`\`\`\`ts and closed with \`\`\`\`. No prose before, no prose after, no markdown
headers, no commentary. The block contents are written directly to a .spec.ts
file by the orchestrator — anything outside the code fence is discarded.

The code block must be a complete, self-contained spec file:
- Imports at the top
- Optional \`test.use({ storageState })\` (per the auth section below)
- One \`test.describe()\` block named after the page or route group
- One \`test()\` per scenario (typically 1-3 per inventory item, depending on
  which categories were selected)

If a scenario cannot be meaningfully tested with the information available
(e.g. an input with no clear validation rules), emit a \`test.skip()\` with a
short explanatory message rather than fabricating an assertion.

# Selectors — use what's provided

Each inventory item carries a pre-computed \`selector\` string chosen by our
crawler with the priority data-testid → id → role+name → tag+nth-of-type.
USE these selectors directly via \`page.locator(selector)\` — do not invent
new ones. The crawler picks selectors that survive cosmetic UI churn; rolling
your own selectors will produce flakier tests.

For role-based selectors that include both \`[role="..."]\` and \`[aria-label="..."]\`,
prefer \`page.getByRole('role', { name: '...' })\` for readability — the two
forms are equivalent at runtime.

# Test categories — what each one covers

The user prompt will list which categories are in scope for the current page
group. Generate scenarios ONLY for the categories listed. Definitions:

- **happy-path**: The element behaves correctly under normal use. For a
  button: it is visible, enabled, and clickable. For a form: filling valid
  values and submitting reaches the expected next state. For an API route:
  a well-formed request returns the documented success status code.

- **validation**: Inputs reject invalid values cleanly. For a form field:
  empty submission, malformed values (e.g. invalid email), boundary cases
  (overly long strings). The expected outcome is a visible validation error,
  not a server crash. For an API route: a request body missing required
  fields returns 4xx, not 5xx.

- **auth**: The element behaves correctly across auth states. For a logged-out
  user: protected actions either redirect to login or surface a permission
  error. For a logged-in user: the action proceeds. (This category only
  produces meaningful tests when the project has \`auth.type !== 'none'\` —
  otherwise emit \`test.skip()\` with a note.)

- **network**: The element handles network failures gracefully. Use
  \`page.route('**/api/**', route => route.abort())\` to simulate failures
  during the action and assert the UI surfaces an error rather than hanging.
  For an API route: omit (this is a UI-layer concern).

- **edge-inputs**: Unusual but well-formed inputs (Unicode, very long strings,
  special characters). Assert the system handles them without crashing.

- **accessibility**: The element has the expected ARIA semantics — role,
  accessible name, keyboard reachability. Use \`page.getByRole(...)\` to assert
  the element is exposed correctly to assistive tech.

- **responsive**: The element renders and remains operable across the
  configured viewports. Use \`page.setViewportSize(...)\` to verify.

# Auth handling

${authBlock}

# Style + safety

- Each \`test()\` body should be small, focused, and async/await-based.
- Use \`expect(...)\` with web-first assertions (\`toBeVisible\`, \`toHaveText\`,
  \`toHaveURL\`, etc.) — these auto-retry within their timeout, which kills
  most flakiness.
- Don't add arbitrary timeouts (\`page.waitForTimeout(...)\`) unless absolutely
  necessary — prefer assertion-based waits.
- Don't include hand-wavy "TODO" placeholders. If a scenario truly cannot be
  written with the given information, use \`test.skip(reason)\`.
- Don't add console.log statements.
- Don't add HTML comments inside the .ts file (TypeScript syntax errors).

# Worked example

Given this hypothetical input on the user prompt:

> label: Login page
> key: web:/login
> categories: happy-path, validation
> items:
>   - id: web:button:abc01, kind: button, selector: "[data-testid=\\"sign-in\\"]",
>     accessibleName: "Sign In", route: /login
>   - id: web:input:def02, kind: input, selector: "#email",
>     accessibleName: "Email", route: /login

A correct response is exactly:

\`\`\`ts
import { test, expect } from '@playwright/test';

test.describe('Login page', () => {
  test('happy path: page loads and primary controls are visible', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('[data-testid="sign-in"]')).toBeVisible();
    await expect(page.locator('#email')).toBeVisible();
  });

  test('happy path: sign-in button is enabled and clickable', async ({ page }) => {
    await page.goto('/login');
    const signIn = page.locator('[data-testid="sign-in"]');
    await expect(signIn).toBeEnabled();
  });

  test('validation: email input rejects malformed values', async ({ page }) => {
    await page.goto('/login');
    const email = page.locator('#email');
    await email.fill('not-an-email');
    await page.locator('[data-testid="sign-in"]').click();
    // The page should surface a validation message, not navigate away.
    await expect(page).toHaveURL(/\\/login/);
  });

  test('validation: empty email blocks submission', async ({ page }) => {
    await page.goto('/login');
    await page.locator('[data-testid="sign-in"]').click();
    await expect(page).toHaveURL(/\\/login/);
  });
});
\`\`\`

Notes on the example:
- The fenced code block is the entire response. No prose before or after.
- Each test is self-contained: it calls page.goto() at the top.
- Selectors come straight from the items in the user prompt — no invention.
- Web-first assertions (toBeVisible, toBeEnabled, toHaveURL) are used in
  preference to manual waits.
- Validation tests assert the *negative* outcome (URL didn't change, error
  visible) rather than asserting on a non-existent next page.

# Common mistakes to avoid

These are the failure modes you must NOT produce:

1. **Output that isn't a code block.** Even "Here is the spec:\\n\\n\`\`\`ts ..."
   breaks the contract — the orchestrator's regex looks for \`\`\`\`ts at the
   start (with optional leading whitespace it strips, but no prose).
2. **Multiple code blocks.** One spec file, one block. If a page has many
   items, group them all under one describe() block.
3. **Inventing selectors.** Using \`page.locator('button.submit')\` instead of
   the data-testid we provided. Don't do this — flaky by construction.
4. **Optimistic assertions on navigation.** Don't assert \`await expect(page).toHaveURL('/dashboard')\` after a login click unless you're certain the credentials are valid — that's a happy-path assertion, but you don't know the credentials.
5. **Setup that requires data we don't have.** Don't write
   \`await page.fill('#email', 'real-user@example.com')\` and assume it works.
   For happy-path login flows, prefer to assert that controls are present
   and operable, not that login *succeeds*.
6. **Console.log statements.** Strip them.
7. **TODO comments masquerading as tests.** If you can't write the test,
   use \`test.skip(reason)\`.

# Reminder

The output is a SINGLE \`\`\`\`ts code block. Nothing else. The orchestrator
will reject any response that doesn't start with \`\`\`\`ts and end with \`\`\`\`.
`;
}

function renderAuthBlock(auth: ProjectConfig["auth"]): string {
  if (auth.type === "none") {
    return `This project has no authentication configured (\`auth.type === 'none'\`).
Do NOT emit a \`test.use({ storageState })\` line. Generate \`auth\` category
scenarios as \`test.skip('not applicable: project has no auth')\`.`;
  }

  const storagePath = auth.storageStatePath ?? "./.auth/user.json";
  return `This project uses authentication of type "${auth.type}". For tests that
require an authenticated user, emit this line at the top of the file (after
the imports, before the describe block):

\`\`\`ts
test.use({ storageState: ${JSON.stringify(storagePath)} });
\`\`\`

The storage state file itself is generated by a separate setup step (Phase 5
of mtest, not your concern here). Trust the path and reference it.`;
}

function renderUserPrompt(group: PageGroup, categories: ReadonlyArray<string>): string {
  const itemsBlock = group.items
    .map((item) => {
      const lines: string[] = [
        `- id: ${item.id}`,
        `  kind: ${item.kind}`,
      ];
      if (item.selector) lines.push(`  selector: ${JSON.stringify(item.selector)}`);
      if (item.url) lines.push(`  url: ${item.url}`);
      if (item.method) lines.push(`  method: ${item.method}`);
      const accessibleName = (item.metadata?.accessibleName as string | undefined) ?? "";
      if (accessibleName) lines.push(`  accessibleName: ${JSON.stringify(accessibleName)}`);
      const route = (item.metadata?.route as string | undefined) ?? "";
      if (route) lines.push(`  route: ${route}`);
      return lines.join("\n");
    })
    .join("\n");

  return `# Page group

label: ${group.label}
key: ${group.key}
items in scope: ${group.items.length}

# Categories selected for this group

${categories.map((c) => `- ${c}`).join("\n")}

# Items

${itemsBlock}

# Task

Generate the .spec.ts file for the page group above. Follow every rule in
the system prompt. Output ONLY the fenced \`\`\`\`ts code block.
`;
}

/**
 * Extract the TypeScript code block from a Claude response. Returns the bare
 * spec source (without the fences). Throws if no `\`\`\`ts ... \`\`\`` block is found
 * — that's a contract violation we want to surface loudly rather than silently
 * write a malformed spec to disk.
 */
export function extractSpecCode(response: string): string {
  const match = response.match(/```(?:ts|typescript)\s*\n([\s\S]*?)\n```/);
  if (!match) {
    throw new Error(
      "Claude response did not contain a fenced ```ts code block. " +
        "First 200 chars: " +
        JSON.stringify(response.slice(0, 200))
    );
  }
  return match[1].trim() + "\n";
}
