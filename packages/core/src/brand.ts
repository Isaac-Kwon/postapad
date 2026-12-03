// SPDX-License-Identifier: MIT

/**
 * Single-source brand icon geometry and color tokens for Postapad.
 * Shared across inline UI marks, PWA icons, and Electron icon generation.
 */

export const BRAND_COLORS = {
  /** Primary sticky-note fill (warm amber gold). */
  noteFill: "#F5C542",
  /** Slightly deeper tone for the folded bottom-right corner flap. */
  foldFill: "#D99B1E",
  /** Subtle crease shadow under the folded corner. */
  foldShadow: "#B67D0E",
  /** Crisp border and ruled-line ink color. */
  ink: "#231F20",
  /** Soft highlight strip along the top edge of the note. */
  topHighlight: "#FCE08B",
  /** Maskable icon / tile background surface. */
  background: "#1E293B",
} as const;

export const BRAND_SVG_VIEWBOX = "0 0 64 64" as const;

/**
 * Vector paths describing a crisp sticky-note-with-folded-corner icon on a 64x64 grid.
 */
export const BRAND_MARK_PATHS = {
  /** Main sticky-note silhouette with rounded corners and clipped bottom-right corner. */
  noteBody:
    "M12 8 H52 A4 4 0 0 1 56 12 V42 L42 56 H12 A4 4 0 0 1 8 52 V12 A4 4 0 0 1 12 8 Z",
  /** Top adhesive strip highlight for subtle sticky-note depth. */
  topBand: "M12 8 H52 A4 4 0 0 1 56 12 V17 H8 V12 A4 4 0 0 1 12 8 Z",
  /** Folded triangular corner flap at the bottom-right. */
  foldedCorner: "M42 56 V45 A3 3 0 0 1 45 42 H56 Z",
  /** Diagonal crease shadow beneath the fold. */
  foldCrease: "M42 56 L56 42",
  /** Three clean content lines representing note text. */
  contentLines: [
    "M17 25 H47",
    "M17 34 H43",
    "M17 43 H34",
  ] as readonly string[],
} as const;
