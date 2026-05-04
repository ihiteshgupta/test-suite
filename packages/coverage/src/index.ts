/**
 * @mtest/coverage — cross the inventory with manifest entries and Playwright
 * JSON results to produce a (item × category) coverage matrix.
 */
export {
  computeCoverage,
  listOrphanedItems,
  type CoverageCell,
  type CoverageMatrix,
  type CellStatus,
  type PlaywrightJsonReport,
  type ComputeCoverageInput,
} from "./compute.js";
export { renderDashboard } from "./renderer.js";
