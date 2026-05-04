import { chromium, type Browser, type Page } from "playwright";
import {
  type ProjectConfig,
  type DiscoveryInventoryItem,
  hashElementId,
} from "@mtest/core";

export interface CrawlOptions {
  /** Max link-following depth from any startPath. Default 2. */
  maxDepth?: number;
  /** Hard cap on pages visited per crawl. Default 50. */
  maxPages?: number;
  /** Per-page goto timeout in ms. Default 15_000. */
  timeoutMs?: number;
  /** Extra wait after domcontentloaded for SPA hydration. Default 500ms. */
  postLoadWaitMs?: number;
}

interface QueueEntry {
  url: string;
  depth: number;
}

interface CollectedElement {
  kind: "button" | "link" | "form" | "input" | "select" | "textarea";
  selector: string;
  text: string;
  tag: string;
}

/**
 * Crawl a project's web target and return every interactive element found.
 *
 * Strategy: BFS in-domain links from each startPath up to maxDepth/maxPages.
 * Each visited page is scraped for buttons, links, forms, inputs, selects, and
 * textareas. Selectors prefer data-testid -> id -> role+name -> tag+nth-of-type
 * so downstream tests are resilient to cosmetic UI churn.
 *
 * Returns an empty array if config.web is not set.
 */
export async function crawlWeb(
  config: ProjectConfig,
  options: CrawlOptions = {}
): Promise<DiscoveryInventoryItem[]> {
  if (!config.web) return [];

  const { maxDepth = 2, maxPages = 50, timeoutMs = 15_000, postLoadWaitMs = 500 } = options;
  const base = new URL(config.web.baseUrl);
  const startPaths = config.web.startPaths.length ? config.web.startPaths : ["/"];
  const excludeMatchers = config.web.excludePaths.map(globToPathRegex);

  const visited = new Set<string>();
  const queue: QueueEntry[] = startPaths.map((p) => ({
    url: new URL(p, base).href,
    depth: 0,
  }));
  const items: DiscoveryInventoryItem[] = [];

  // Sandboxed Linux containers (CI, devcontainers) need --no-sandbox.
  const needsNoSandbox =
    process.env.MTEST_NO_BROWSER_SANDBOX === "1" || !!process.env.CI;
  const browser: Browser = await chromium.launch({
    headless: true,
    args: needsNoSandbox
      ? ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
      : [],
  });
  const context = await browser.newContext();

  try {
    while (queue.length > 0 && visited.size < maxPages) {
      const next = queue.shift()!;
      const visitKey = canonicalUrl(next.url);
      if (visited.has(visitKey)) continue;
      const pathname = new URL(next.url).pathname;
      if (excludeMatchers.some((rx) => rx.test(pathname))) {
        visited.add(visitKey);
        continue;
      }
      visited.add(visitKey);

      const page = await context.newPage();
      try {
        await page.goto(next.url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
        if (postLoadWaitMs > 0) await page.waitForTimeout(postLoadWaitMs);
      } catch {
        await page.close();
        continue;
      }

      const elements = await collectInteractiveElements(page);
      for (const el of elements) {
        items.push({
          id: hashElementId({
            layer: "web",
            kind: el.kind,
            route: pathname,
            selector: el.selector,
            text: el.text,
          }),
          layer: "web",
          kind: el.kind,
          selector: el.selector,
          url: next.url,
          metadata: {
            route: pathname,
            accessibleName: el.text || undefined,
            tag: el.tag,
          },
        });
      }

      if (next.depth < maxDepth) {
        const hrefs: string[] = await page
          .$$eval("a[href]", (as) =>
            (as as HTMLAnchorElement[]).map((a) => a.href)
          )
          .catch(() => []);
        for (const href of hrefs) {
          let u: URL;
          try {
            u = new URL(href, base);
          } catch {
            continue;
          }
          if (u.host !== base.host) continue;
          const norm = canonicalUrl(u.href);
          if (visited.has(norm)) continue;
          queue.push({ url: u.origin + u.pathname, depth: next.depth + 1 });
        }
      }

      await page.close();
    }
  } finally {
    await browser.close();
  }

  return items;
}

function canonicalUrl(href: string): string {
  const u = new URL(href);
  return u.origin + u.pathname;
}

/**
 * Translate a path glob (`/admin/*`, `/api/**`) into a regex matching the
 * full URL pathname. Single `*` matches one path segment, `**` matches many.
 */
function globToPathRegex(glob: string): RegExp {
  const escaped = glob.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  const re = escaped
    .replace(/\*\*/g, " DOUBLESTAR ")
    .replace(/\*/g, "[^/]*")
    .replace(/ DOUBLESTAR /g, ".*");
  return new RegExp("^" + re + "$");
}

async function collectInteractiveElements(page: Page): Promise<CollectedElement[]> {
  return page.evaluate(() => {
    const cssAttrValue = (v: string) => `"${v.replace(/[\\"]/g, "\\$&")}"`;

    const bestSelector = (el: Element): string => {
      const testid = el.getAttribute("data-testid");
      if (testid) return `[data-testid=${cssAttrValue(testid)}]`;
      if (el.id) return `#${CSS.escape(el.id)}`;
      const role = el.getAttribute("role");
      const ariaName =
        el.getAttribute("aria-label") ||
        el.getAttribute("aria-labelledby") ||
        "";
      const visibleText = (el.textContent || "").trim().slice(0, 60);
      const name = ariaName || visibleText;
      if (role && name) {
        return `[role=${cssAttrValue(role)}][aria-label=${cssAttrValue(name)}]`;
      }
      // Last-resort positional selector.
      const tag = el.tagName.toLowerCase();
      let idx = 1;
      let sib = el.previousElementSibling;
      while (sib) {
        if (sib.tagName === el.tagName) idx++;
        sib = sib.previousElementSibling;
      }
      return `${tag}:nth-of-type(${idx})`;
    };

    const seen = new Set<string>();
    const out: CollectedElement[] = [];
    const collect = (
      selector: string,
      kind: CollectedElement["kind"]
    ): void => {
      document.querySelectorAll(selector).forEach((el) => {
        const sel = bestSelector(el);
        const text = (
          el.getAttribute("aria-label") ||
          (el as HTMLElement).innerText ||
          ""
        )
          .trim()
          .slice(0, 200);
        const key = `${kind}|${sel}|${text}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push({ kind, selector: sel, text, tag: el.tagName.toLowerCase() });
      });
    };

    collect("button, [role='button']", "button");
    collect("a[href]", "link");
    collect("form", "form");
    collect("input:not([type='hidden'])", "input");
    collect("select", "select");
    collect("textarea", "textarea");
    return out;
  });
}
