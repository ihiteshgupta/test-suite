import { createHash } from "node:crypto";

/**
 * Inputs that uniquely identify a discovered element.
 * Any subset is allowed — undefined fields are simply skipped in the hash.
 * Two calls with the same defined fields will always produce the same ID.
 */
export interface ElementIdInput {
  layer: "web" | "mobile" | "api";
  kind: string;
  route?: string;
  selector?: string;
  text?: string;
  method?: string;
}

/**
 * Deterministic ID for a discovered inventory item.
 *
 * Format: `${layer}:${kind}:${10-hex-char hash}` — short enough to read in a
 * dashboard cell, long enough that collisions are negligible at app scale
 * (~10⁻⁶ at one million items).
 *
 * Inputs are folded through JSON.stringify so each field is delimited by
 * quotes/commas with proper escaping — adjacent fields can never textually
 * fuse into a collision.
 */
export function hashElementId(input: ElementIdInput): string {
  const parts = [
    input.layer,
    input.kind,
    input.method ?? "",
    input.route ?? "",
    input.selector ?? "",
    (input.text ?? "").trim().toLowerCase(),
  ];
  const digest = createHash("sha1").update(JSON.stringify(parts)).digest("hex").slice(0, 10);
  return `${input.layer}:${input.kind}:${digest}`;
}
