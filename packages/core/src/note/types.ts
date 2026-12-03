// SPDX-License-Identifier: MIT

/**
 * Core domain types for Postapad notes, metadata persistence, attachments, and revisions.
 */

export type MetadataFormat = "frontmatter" | "sidecar";

export type NoteColor =
  | "default"
  | "yellow"
  | "blue"
  | "green"
  | "pink"
  | "purple"
  | "orange";

export type NoteShape = "rounded" | "sharp" | "sticky" | "card";

export type CodeFormatMode = "markdown" | "code";

export const METADATA_FORMATS: readonly MetadataFormat[] = [
  "frontmatter",
  "sidecar",
] as const;

export const NOTE_COLORS: readonly NoteColor[] = [
  "default",
  "yellow",
  "blue",
  "green",
  "pink",
  "purple",
  "orange",
] as const;

export const NOTE_SHAPES: readonly NoteShape[] = [
  "rounded",
  "sharp",
  "sticky",
  "card",
] as const;

export const CODE_FORMAT_MODES: readonly CodeFormatMode[] = [
  "markdown",
  "code",
] as const;

export interface ExportHistoryEntry {
  author: string;
  /** ISO calendar date in YYYY-MM-DD format. */
  date: string;
}

export interface NoteAttachmentRef {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: "text" | "binary";
  sha256?: string;
}

export interface NoteRevisionEntry {
  revHash: string;
  prevHash?: string;
  updatedAt: string;
  author?: string;
}

export interface NoteMeta {
  id: string;
  title: string;
  created: string;
  updated: string;
  topics: string[];
  group: string;
  color: NoteColor;
  shape: NoteShape;
  codeMode: CodeFormatMode;
  formatVersion: 1;
  sourceFile?: string;
  authors?: string[];
  exportHistory?: ExportHistoryEntry[];
  revHash?: string;
  prevHash?: string;
  unknownFields?: Record<string, unknown>;
}

export interface NoteRecord {
  meta: NoteMeta;
  body: string;
  slotId?: string;
  attachments?: NoteAttachmentRef[];
  revisions?: NoteRevisionEntry[];
}

export interface RecentNoteEntry {
  id: string;
  title: string;
  updated: string;
  sizeBytes: number;
  retentionMode: "copy" | "session" | "handle";
  sourceFile?: string;
}

export interface SerializedNoteBundle {
  format: MetadataFormat;
  filename: string;
  markdown: string;
  sidecarFilename?: string;
  sidecarJson?: string;
}
