import type { CoverageMatrix, CellStatus } from "./compute.js";

const STATUS_COLORS: Record<CellStatus, string> = {
  passing: "#22c55e",
  failing: "#ef4444",
  flaky: "#eab308",
  stale: "#a855f7",
  uncovered: "#6b7280",
};

const STATUS_LABELS: Record<CellStatus, string> = {
  passing: "Passing",
  failing: "Failing",
  flaky: "Flaky",
  stale: "Stale",
  uncovered: "Uncovered",
};

/**
 * Render a self-contained HTML dashboard for a coverage matrix.
 * No external assets — inline CSS + a single <table>. Open in any browser.
 */
export function renderDashboard(matrix: CoverageMatrix): string {
  const itemIds = [...new Set(matrix.cells.map((c) => c.itemId))].sort();
  const categories = [...new Set(matrix.cells.map((c) => c.category))].sort();
  const cellLookup = new Map<string, (typeof matrix.cells)[number]>();
  for (const c of matrix.cells) cellLookup.set(`${c.itemId}|${c.category}`, c);

  const totalCovered =
    matrix.byStatus.passing + matrix.byStatus.flaky + matrix.byStatus.failing;
  const coveragePct = matrix.totalCells === 0
    ? 0
    : Math.round((totalCovered / matrix.totalCells) * 100);

  const summaryCards = (Object.keys(matrix.byStatus) as CellStatus[])
    .map((s) => {
      const count = matrix.byStatus[s];
      return `<div class="card" style="border-left: 4px solid ${STATUS_COLORS[s]}">
        <div class="card-num">${count}</div>
        <div class="card-label">${STATUS_LABELS[s]}</div>
      </div>`;
    })
    .join("\n");

  const headerCells = categories
    .map((c) => `<th>${escapeHtml(c)}</th>`)
    .join("");

  const rows = itemIds
    .map((itemId) => {
      const cells = categories
        .map((cat) => {
          const cell = cellLookup.get(`${itemId}|${cat}`);
          if (!cell) return `<td></td>`;
          const color = STATUS_COLORS[cell.status];
          const tooltip = `${STATUS_LABELS[cell.status]}${cell.specPath ? ` — ${cell.specPath}` : ""}${typeof cell.testCount === "number" ? ` (${cell.testCount - (cell.failingTestCount ?? 0)}/${cell.testCount} passed)` : ""}`;
          return `<td class="cell" style="background:${color}" title="${escapeHtml(tooltip)}">${STATUS_LABELS[cell.status][0]}</td>`;
        })
        .join("");
      return `<tr><th class="row-label" title="${escapeHtml(itemId)}">${escapeHtml(itemId)}</th>${cells}</tr>`;
    })
    .join("\n");

  const uncoveredList = matrix.uncoveredItems.length === 0
    ? `<p class="dim">All inventory items are present in at least one generated spec.</p>`
    : `<ul>${matrix.uncoveredItems.map((id) => `<li><code>${escapeHtml(id)}</code></li>`).join("")}</ul>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(matrix.project)} — coverage</title>
  <style>
    * { box-sizing: border-box; }
    body { font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; color: #111; background: #f9fafb; margin: 0; padding: 24px; }
    h1 { margin: 0 0 4px; font-weight: 600; }
    .meta { color: #6b7280; margin-bottom: 24px; font-size: 13px; }
    .summary { display: flex; gap: 12px; margin-bottom: 24px; flex-wrap: wrap; }
    .card { background: white; padding: 12px 16px; border-radius: 6px; box-shadow: 0 1px 2px rgba(0,0,0,.05); min-width: 110px; }
    .card-num { font-size: 24px; font-weight: 600; }
    .card-label { color: #6b7280; font-size: 12px; text-transform: uppercase; letter-spacing: .5px; }
    .pct { font-size: 28px; font-weight: 700; color: #22c55e; }
    .pct.low { color: #ef4444; }
    .pct.mid { color: #eab308; }
    table { border-collapse: collapse; background: white; box-shadow: 0 1px 2px rgba(0,0,0,.05); border-radius: 6px; overflow: hidden; }
    th, td { padding: 6px 10px; text-align: center; font-size: 12px; }
    thead th { background: #f3f4f6; border-bottom: 1px solid #e5e7eb; }
    .row-label { text-align: left; font-family: ui-monospace, "SF Mono", Menlo, monospace; font-weight: 400; color: #374151; max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cell { color: white; font-weight: 600; min-width: 48px; cursor: help; }
    .legend { margin-top: 16px; display: flex; gap: 16px; font-size: 12px; flex-wrap: wrap; }
    .legend span { display: inline-block; width: 12px; height: 12px; border-radius: 2px; vertical-align: middle; margin-right: 4px; }
    .dim { color: #6b7280; }
    h2 { margin-top: 32px; font-size: 16px; }
    code { background: #e5e7eb; padding: 1px 4px; border-radius: 3px; font-size: 12px; }
  </style>
</head>
<body>
  <h1>${escapeHtml(matrix.project)} — coverage matrix</h1>
  <div class="meta">Generated ${escapeHtml(matrix.generatedAt)} · ${matrix.totalCells} cells (${itemIds.length} items × ${categories.length} categories)</div>

  <div class="summary">
    <div class="card">
      <div class="card-num pct ${coveragePct >= 80 ? "" : coveragePct >= 50 ? "mid" : "low"}">${coveragePct}%</div>
      <div class="card-label">Covered</div>
    </div>
    ${summaryCards}
  </div>

  <table>
    <thead><tr><th>Item</th>${headerCells}</tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>

  <div class="legend">
    ${(Object.keys(STATUS_COLORS) as CellStatus[]).map((s) => `<div><span style="background:${STATUS_COLORS[s]}"></span>${STATUS_LABELS[s]}</div>`).join("")}
  </div>

  <h2>Uncovered items</h2>
  ${uncoveredList}
</body>
</html>
`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
