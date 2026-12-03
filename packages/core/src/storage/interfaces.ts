// SPDX-License-Identifier: MIT

/**
 * Platform-agnostic persistence interfaces for Postapad.
 * Zero DOM, browser, or Electron dependencies.
 */

import type { NoteRecord, RecentNoteEntry } from "../note/types.js";

export interface StorageUsageBreakdown {
  appCacheBytes: number;
  userDataBytes: number;
  totalBytes: number;
}

export interface DocumentStore {
  get(noteId: string, slotId?: string): Promise<NoteRecord | null>;
  put(note: NoteRecord): Promise<void>;
  delete(noteId: string, slotId?: string): Promise<void>;
  list(): Promise<NoteRecord[]>;
  listRecent?(): Promise<RecentNoteEntry[]>;
  estimateUsageBytes(): Promise<number>;
  close?(): Promise<void> | void;
}

export interface BlobRecord {
  id: string;
  mimeType: string;
  data: Uint8Array;
  sha256?: string;
}

export interface BlobStore {
  get(id: string): Promise<BlobRecord | null>;
  put(record: BlobRecord): Promise<void>;
  delete(id: string): Promise<void>;
  has(id: string): Promise<boolean>;
  listIds(): Promise<string[]>;
  estimateUsageBytes(): Promise<number>;
}

export interface FileSourceEntry {
  path: string;
  name: string;
  sizeBytes: number;
  updatedAt: string;
}

export interface FileSource {
  readonly kind: "memory" | "idb" | "opfs" | "fs-access" | "local-dir";
  listFiles(): Promise<FileSourceEntry[]>;
  readText(path: string): Promise<string>;
  writeText(path: string, content: string): Promise<void>;
  readBinary?(path: string): Promise<Uint8Array>;
  writeBinary?(path: string, data: Uint8Array): Promise<void>;
  deleteFile(path: string): Promise<void>;
  watch?(onChange: (changedPaths: string[]) => void): () => void;
}
