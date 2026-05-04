import Anthropic from "@anthropic-ai/sdk";

/**
 * Phase 5 self-healing helpers. These functions wrap the Anthropic SDK
 * directly (separate from the generator orchestrator's callClaude) because
 * they have different prompts and shorter outputs — no need for caching.
 *
 * Both honor MTEST_GENERATE_DRY_RUN=1: in dry-run, return a clearly-marked
 * placeholder so callers can wire up the flow end-to-end without burning
 * tokens.
 */

export interface ProposeSelectorFixInput {
  /** The selector that no longer matches anything. */
  failingSelector: string;
  /** Full page HTML at the moment of failure. Cap at ~50KB to keep prompts cheap. */
  pageHtml: string;
  /** Accessible name we ORIGINALLY wanted to find (from the inventory item). */
  accessibleName?: string;
  /** Element kind hint, e.g. "button", "input". */
  kind?: string;
  /** Optional model override. Defaults to claude-sonnet-4-6. */
  model?: string;
}

export interface ProposeSelectorFixOutput {
  /** Suggested replacement selector. */
  selector: string;
  /** Short rationale (one sentence). */
  rationale: string;
  /** True if dry-run mode was active. */
  dryRun: boolean;
}

const SELECTOR_FIX_SYSTEM = `You are a Playwright selector repair assistant.

Given a selector that no longer matches anything in the current DOM, plus the
full page HTML and the original accessible name, propose a new selector that
points at the SAME logical element.

Selector strategy priority (use the first that fits):
1. data-testid (most stable across UI churn)
2. id (if stable-looking — avoid auto-generated like "id-12345")
3. role + accessible name via [role="..."][aria-label="..."]
4. tag + nth-of-type (last resort)

Output format (strict): a single JSON object on one line with the keys
"selector" and "rationale" (≤ 80 chars). No prose. No code fences. No
explanation. Just the JSON.`;

export interface TriageFailureInput {
  /** Test name that failed, for context. */
  testName: string;
  /** Stack trace from Playwright. */
  stack: string;
  /** Optional brief excerpt of console output / network errors. */
  excerpt?: string;
  /** Optional model override. */
  model?: string;
}

export interface TriageFailureOutput {
  /** One-line summary of what broke. */
  summary: string;
  /** Likely cause category — one of selector-drift, network, assertion, timeout, unknown. */
  category: "selector-drift" | "network" | "assertion" | "timeout" | "unknown";
  dryRun: boolean;
}

const TRIAGE_SYSTEM = `You are a Playwright test failure triage assistant.

Given a failing test's name, stack trace, and optional console excerpt,
produce a one-line summary (≤ 100 chars) of what broke and classify the
likely cause.

Categories (pick exactly one):
- selector-drift: a locator failed to find its target
- network:       fetch / route / API call failed or timed out
- assertion:     an expect(...) assertion failed (wrong value, wrong state)
- timeout:       waitForX hit its timeout
- unknown:       none of the above clearly apply

Output format (strict): single JSON object on one line with keys "summary"
and "category". No prose. No code fences.`;

export async function proposeSelectorFix(
  input: ProposeSelectorFixInput
): Promise<ProposeSelectorFixOutput> {
  if (process.env.MTEST_GENERATE_DRY_RUN === "1") {
    return {
      selector: `[data-testid="DRY_RUN_${input.kind ?? "element"}"]`,
      rationale: "dry-run placeholder; set ANTHROPIC_API_KEY for a real fix",
      dryRun: true,
    };
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set (or run with MTEST_GENERATE_DRY_RUN=1).");
  }

  const userPrompt =
    `Failing selector: ${JSON.stringify(input.failingSelector)}\n` +
    (input.accessibleName ? `Original accessible name: ${JSON.stringify(input.accessibleName)}\n` : "") +
    (input.kind ? `Element kind: ${input.kind}\n` : "") +
    `\nPage HTML (truncated to 50KB):\n` +
    input.pageHtml.slice(0, 50_000);

  const client = new Anthropic();
  const response = await client.messages.create({
    model: input.model ?? "claude-sonnet-4-6",
    max_tokens: 512,
    system: SELECTOR_FIX_SYSTEM,
    messages: [{ role: "user", content: userPrompt }],
  });
  const text = (response.content.find((b): b is Anthropic.TextBlock => b.type === "text"))?.text ?? "";
  const parsed = parseJsonLine(text);
  return {
    selector: String(parsed.selector ?? ""),
    rationale: String(parsed.rationale ?? "").slice(0, 200),
    dryRun: false,
  };
}

export async function triageFailure(
  input: TriageFailureInput
): Promise<TriageFailureOutput> {
  if (process.env.MTEST_GENERATE_DRY_RUN === "1") {
    return {
      summary: `[DRY-RUN] ${input.testName} failed (set ANTHROPIC_API_KEY for real triage)`,
      category: "unknown",
      dryRun: true,
    };
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set (or run with MTEST_GENERATE_DRY_RUN=1).");
  }

  const userPrompt =
    `Test: ${input.testName}\n\nStack:\n${input.stack.slice(0, 8_000)}\n` +
    (input.excerpt ? `\nExcerpt:\n${input.excerpt.slice(0, 4_000)}` : "");

  const client = new Anthropic();
  const response = await client.messages.create({
    model: input.model ?? "claude-sonnet-4-6",
    max_tokens: 256,
    system: TRIAGE_SYSTEM,
    messages: [{ role: "user", content: userPrompt }],
  });
  const text = (response.content.find((b): b is Anthropic.TextBlock => b.type === "text"))?.text ?? "";
  const parsed = parseJsonLine(text);
  const category = String(parsed.category ?? "unknown");
  const validCategories = ["selector-drift", "network", "assertion", "timeout", "unknown"] as const;
  return {
    summary: String(parsed.summary ?? "").slice(0, 200),
    category: (validCategories.includes(category as typeof validCategories[number])
      ? category
      : "unknown") as TriageFailureOutput["category"],
    dryRun: false,
  };
}

function parseJsonLine(text: string): Record<string, unknown> {
  // Claude sometimes wraps JSON in ```json fences despite the strict-output
  // instruction. Strip them defensively.
  const stripped = text.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "").trim();
  try {
    return JSON.parse(stripped);
  } catch {
    return {};
  }
}
