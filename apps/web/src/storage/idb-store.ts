// SPDX-License-Identifier: MIT
import {
  type BlobRecord,
  type BlobStore,
  CACHE_NAMES,
  type DocumentStore,
  IDB_NAMES,
  type NoteRecord,
  type RecentNoteEntry,
  type StorageUsageBreakdown,
} from "@postapad/core";

const DEFAULT_SLOT_ID = "default";
const DOCS_DB_VERSION = 1;
const APP_DB_VERSION = 1;

const DOCS_STORE_NOTES = "notes";
const APP_STORE_META = "meta";
const APP_STORE_RECENT = "recent";
const APP_STORE_BLOBS = "blobs";
const OPFS_BLOBS_DIR = "postapad-blobs";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export interface IndexedDbStoreOptions {
  onVersionChange?: () => void;
}

interface StoredNoteRow {
  id: string;
  slotId: string;
  meta: NoteRecord["meta"];
  body: NoteRecord["body"];
  attachments?: NoteRecord["attachments"];
  revisions?: NoteRecord["revisions"];
}

interface StoredMetaRow {
  key: string;
  value: unknown;
}

interface StoredBlobRow {
  id: string;
  mimeType: string;
  data: Uint8Array;
  sha256?: string;
}

interface OpfsWritableStream {
  write(data: Uint8Array | ArrayBuffer): Promise<void>;
  close(): Promise<void>;
}

interface OpfsFileHandle {
  getFile(): Promise<File>;
  createWritable(): Promise<OpfsWritableStream>;
}

interface OpfsDirectoryHandle {
  getDirectoryHandle(
    name: string,
    options?: { create?: boolean },
  ): Promise<OpfsDirectoryHandle>;
  getFileHandle(
    name: string,
    options?: { create?: boolean },
  ): Promise<OpfsFileHandle>;
  removeEntry(name: string): Promise<void>;
  entries(): AsyncIterableIterator<[string, OpfsFileHandle | OpfsDirectoryHandle]>;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () =>
      reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function ensureIndexedDbAvailable(): IDBFactory {
  if (typeof indexedDB === "undefined") {
    throw new Error("IndexedDB is not available in this environment.");
  }
  return indexedDB;
}

function openDatabase(
  name: string,
  version: number,
  onUpgrade: (db: IDBDatabase) => void,
  onVersionChange?: () => void,
  onClosed?: () => void,
): Promise<IDBDatabase> {
  const idb = ensureIndexedDbAvailable();
  return new Promise((resolve, reject) => {
    const req = idb.open(name, version);
    req.onupgradeneeded = () => {
      onUpgrade(req.result);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        onClosed?.();
        onVersionChange?.();
      };
      resolve(db);
    };
    req.onerror = () => {
      reject(req.error ?? new Error(`Failed to open IndexedDB "${name}".`));
    };
    req.onblocked = () => {
      onVersionChange?.();
    };
  });
}

function openAppDatabase(
  onVersionChange?: () => void,
  onClosed?: () => void,
): Promise<IDBDatabase> {
  return openDatabase(
    IDB_NAMES.app,
    APP_DB_VERSION,
    (db) => {
      if (!db.objectStoreNames.contains(APP_STORE_META)) {
        db.createObjectStore(APP_STORE_META, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(APP_STORE_RECENT)) {
        db.createObjectStore(APP_STORE_RECENT, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(APP_STORE_BLOBS)) {
        db.createObjectStore(APP_STORE_BLOBS, { keyPath: "id" });
      }
    },
    onVersionChange,
    onClosed,
  );
}

function unwrapNoteRow(row: StoredNoteRow): NoteRecord {
  const record: NoteRecord = {
    meta: row.meta,
    body: row.body,
    slotId: row.slotId,
  };
  if (row.attachments !== undefined) {
    record.attachments = row.attachments;
  }
  if (row.revisions !== undefined) {
    record.revisions = row.revisions;
  }
  return record;
}

/**
 * IndexedDB persistence backed by `postapad-docs` (notes with composite key `["id", "slotId"]`)
 * and `postapad-app` (`meta`, `recent`, `blobs`).
 */
export class IndexedDbDocumentStore implements DocumentStore {
  private readonly onVersionChange?: () => void;
  private docsDbPromise: Promise<IDBDatabase> | null = null;
  private appDbPromise: Promise<IDBDatabase> | null = null;

  constructor(options: IndexedDbStoreOptions = {}) {
    this.onVersionChange = options.onVersionChange;
  }

  private getDocsDb(): Promise<IDBDatabase> {
    if (!this.docsDbPromise) {
      this.docsDbPromise = openDatabase(
        IDB_NAMES.docs,
        DOCS_DB_VERSION,
        (db) => {
          if (!db.objectStoreNames.contains(DOCS_STORE_NOTES)) {
            db.createObjectStore(DOCS_STORE_NOTES, {
              keyPath: ["id", "slotId"],
            });
          }
        },
        this.onVersionChange,
        () => {
          this.docsDbPromise = null;
        },
      );
    }
    return this.docsDbPromise;
  }

  private getAppDb(): Promise<IDBDatabase> {
    if (!this.appDbPromise) {
      this.appDbPromise = openAppDatabase(this.onVersionChange, () => {
        this.appDbPromise = null;
      });
    }
    return this.appDbPromise;
  }

  async get(noteId: string, slotId = DEFAULT_SLOT_ID): Promise<NoteRecord | null> {
    const db = await this.getDocsDb();
    const tx = db.transaction(DOCS_STORE_NOTES, "readonly");
    const store = tx.objectStore(DOCS_STORE_NOTES);
    const row = await requestToPromise<StoredNoteRow | undefined>(
      store.get([noteId, slotId]),
    );
    await transactionDone(tx);
    return row ? unwrapNoteRow(row) : null;
  }

  async put(note: NoteRecord): Promise<void> {
    const db = await this.getDocsDb();
    const slotId = note.slotId ?? DEFAULT_SLOT_ID;
    const row: StoredNoteRow = {
      id: note.meta.id,
      slotId,
      meta: note.meta,
      body: note.body,
      ...(note.attachments !== undefined ? { attachments: note.attachments } : {}),
      ...(note.revisions !== undefined ? { revisions: note.revisions } : {}),
    };
    const tx = db.transaction(DOCS_STORE_NOTES, "readwrite");
    tx.objectStore(DOCS_STORE_NOTES).put(row);
    await transactionDone(tx);
  }

  async delete(noteId: string, slotId = DEFAULT_SLOT_ID): Promise<void> {
    const db = await this.getDocsDb();
    const tx = db.transaction(DOCS_STORE_NOTES, "readwrite");
    tx.objectStore(DOCS_STORE_NOTES).delete([noteId, slotId]);
    await transactionDone(tx);
  }

  async list(): Promise<NoteRecord[]> {
    const db = await this.getDocsDb();
    const tx = db.transaction(DOCS_STORE_NOTES, "readonly");
    const rows = await requestToPromise<StoredNoteRow[]>(
      tx.objectStore(DOCS_STORE_NOTES).getAll(),
    );
    await transactionDone(tx);
    return rows.map(unwrapNoteRow);
  }

  async listRecent(): Promise<RecentNoteEntry[]> {
    const db = await this.getAppDb();
    const tx = db.transaction(APP_STORE_RECENT, "readonly");
    const rows = await requestToPromise<RecentNoteEntry[]>(
      tx.objectStore(APP_STORE_RECENT).getAll(),
    );
    await transactionDone(tx);
    return rows.sort((a, b) => b.updated.localeCompare(a.updated));
  }

  async upsertRecent(entry: RecentNoteEntry): Promise<void> {
    const db = await this.getAppDb();
    const tx = db.transaction(APP_STORE_RECENT, "readwrite");
    tx.objectStore(APP_STORE_RECENT).put(entry);
    await transactionDone(tx);
  }

  async deleteRecent(noteId: string): Promise<void> {
    const db = await this.getAppDb();
    const tx = db.transaction(APP_STORE_RECENT, "readwrite");
    tx.objectStore(APP_STORE_RECENT).delete(noteId);
    await transactionDone(tx);
  }

  async getMeta<T = unknown>(key: string): Promise<T | null> {
    const db = await this.getAppDb();
    const tx = db.transaction(APP_STORE_META, "readonly");
    const row = await requestToPromise<StoredMetaRow | undefined>(
      tx.objectStore(APP_STORE_META).get(key),
    );
    await transactionDone(tx);
    return row ? (row.value as T) : null;
  }

  async setMeta(key: string, value: unknown): Promise<void> {
    const db = await this.getAppDb();
    const tx = db.transaction(APP_STORE_META, "readwrite");
    tx.objectStore(APP_STORE_META).put({ key, value } satisfies StoredMetaRow);
    await transactionDone(tx);
  }

  async deleteMeta(key: string): Promise<void> {
    const db = await this.getAppDb();
    const tx = db.transaction(APP_STORE_META, "readwrite");
    tx.objectStore(APP_STORE_META).delete(key);
    await transactionDone(tx);
  }

  async estimateUsageBytes(): Promise<number> {
    const notes = await this.list();
    let bytes = 0;
    for (const note of notes) {
      bytes += textEncoder.encode(JSON.stringify(note)).byteLength;
    }
    return bytes;
  }

  async close(): Promise<void> {
    const pending: Promise<IDBDatabase>[] = [];
    if (this.docsDbPromise) {
      pending.push(this.docsDbPromise);
      this.docsDbPromise = null;
    }
    if (this.appDbPromise) {
      pending.push(this.appDbPromise);
      this.appDbPromise = null;
    }
    const dbs = await Promise.allSettled(pending);
    for (const res of dbs) {
      if (res.status === "fulfilled") {
        res.value.close();
      }
    }
  }
}

function encodeBlobFilename(id: string): string {
  return `b_${encodeURIComponent(id)}`;
}

function packOpfsBlob(record: BlobRecord): Uint8Array {
  const headerBytes = textEncoder.encode(
    JSON.stringify({
      id: record.id,
      mimeType: record.mimeType,
      ...(record.sha256 !== undefined ? { sha256: record.sha256 } : {}),
    }),
  );
  const out = new Uint8Array(4 + headerBytes.byteLength + record.data.byteLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, headerBytes.byteLength, false);
  out.set(headerBytes, 4);
  out.set(record.data, 4 + headerBytes.byteLength);
  return out;
}

function unpackOpfsBlob(bytes: Uint8Array): BlobRecord | null {
  if (bytes.byteLength < 4) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerLen = view.getUint32(0, false);
  if (4 + headerLen > bytes.byteLength) {
    return null;
  }
  const headerJson = textDecoder.decode(bytes.subarray(4, 4 + headerLen));
  const meta = JSON.parse(headerJson) as {
    id: string;
    mimeType: string;
    sha256?: string;
  };
  const data = bytes.slice(4 + headerLen);
  return {
    id: meta.id,
    mimeType: meta.mimeType,
    data,
    ...(meta.sha256 !== undefined ? { sha256: meta.sha256 } : {}),
  };
}

/**
 * Binary blob store backed by OPFS (`postapad-blobs` directory),
 * automatically falling back to `postapad-app` IndexedDB `"blobs"` store when OPFS is unavailable.
 */
export class OpfsBlobStore implements BlobStore {
  private readonly onVersionChange?: () => void;
  private opfsDirPromise: Promise<OpfsDirectoryHandle | null> | null = null;
  private appDbPromise: Promise<IDBDatabase> | null = null;

  constructor(options: IndexedDbStoreOptions = {}) {
    this.onVersionChange = options.onVersionChange;
  }

  private async getOpfsDir(): Promise<OpfsDirectoryHandle | null> {
    if (!this.opfsDirPromise) {
      this.opfsDirPromise = (async () => {
        if (typeof navigator === "undefined") {
          return null;
        }
        const storage = navigator.storage as
          | (StorageManager & { getDirectory?: () => Promise<OpfsDirectoryHandle> })
          | undefined;
        if (!storage || typeof storage.getDirectory !== "function") {
          return null;
        }
        try {
          const root = await storage.getDirectory();
          const dir = await root.getDirectoryHandle(OPFS_BLOBS_DIR, { create: true });
          return dir as unknown as OpfsDirectoryHandle;
        } catch {
          return null;
        }
      })();
    }
    return this.opfsDirPromise;
  }

  private getAppDb(): Promise<IDBDatabase> {
    if (!this.appDbPromise) {
      this.appDbPromise = openAppDatabase(this.onVersionChange, () => {
        this.appDbPromise = null;
      });
    }
    return this.appDbPromise;
  }

  private async getIdbBlob(id: string): Promise<BlobRecord | null> {
    const db = await this.getAppDb();
    const tx = db.transaction(APP_STORE_BLOBS, "readonly");
    const row = await requestToPromise<StoredBlobRow | undefined>(
      tx.objectStore(APP_STORE_BLOBS).get(id),
    );
    await transactionDone(tx);
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      mimeType: row.mimeType,
      data: row.data instanceof Uint8Array ? row.data : new Uint8Array(row.data),
      ...(row.sha256 !== undefined ? { sha256: row.sha256 } : {}),
    };
  }

  private async putIdbBlob(record: BlobRecord): Promise<void> {
    const db = await this.getAppDb();
    const tx = db.transaction(APP_STORE_BLOBS, "readwrite");
    const row: StoredBlobRow = {
      id: record.id,
      mimeType: record.mimeType,
      data: record.data,
      ...(record.sha256 !== undefined ? { sha256: record.sha256 } : {}),
    };
    tx.objectStore(APP_STORE_BLOBS).put(row);
    await transactionDone(tx);
  }

  async get(id: string): Promise<BlobRecord | null> {
    const dir = await this.getOpfsDir();
    if (dir) {
      try {
        const handle = await dir.getFileHandle(encodeBlobFilename(id));
        const file = await handle.getFile();
        const bytes = new Uint8Array(await file.arrayBuffer());
        return unpackOpfsBlob(bytes);
      } catch (error) {
        if ((error as { name?: string })?.name === "NotFoundError") {
          return null;
        }
      }
    }
    return this.getIdbBlob(id);
  }

  async put(record: BlobRecord): Promise<void> {
    const dir = await this.getOpfsDir();
    if (dir) {
      try {
        const handle = await dir.getFileHandle(encodeBlobFilename(record.id), {
          create: true,
        });
        if (typeof handle.createWritable === "function") {
          const writable = await handle.createWritable();
          await writable.write(packOpfsBlob(record));
          await writable.close();
          return;
        }
      } catch {
        // Fall through to IndexedDB fallback if OPFS write fails.
      }
      this.opfsDirPromise = Promise.resolve(null);
    }
    await this.putIdbBlob(record);
  }

  async delete(id: string): Promise<void> {
    const dir = await this.getOpfsDir();
    if (dir) {
      try {
        await dir.removeEntry(encodeBlobFilename(id));
        return;
      } catch (error) {
        if ((error as { name?: string })?.name === "NotFoundError") {
          return;
        }
      }
    }
    const db = await this.getAppDb();
    const tx = db.transaction(APP_STORE_BLOBS, "readwrite");
    tx.objectStore(APP_STORE_BLOBS).delete(id);
    await transactionDone(tx);
  }

  async has(id: string): Promise<boolean> {
    const dir = await this.getOpfsDir();
    if (dir) {
      try {
        await dir.getFileHandle(encodeBlobFilename(id));
        return true;
      } catch (error) {
        if ((error as { name?: string })?.name === "NotFoundError") {
          return false;
        }
      }
    }
    const db = await this.getAppDb();
    const tx = db.transaction(APP_STORE_BLOBS, "readonly");
    const count = await requestToPromise<number>(
      tx.objectStore(APP_STORE_BLOBS).count(id),
    );
    await transactionDone(tx);
    return count > 0;
  }

  async listIds(): Promise<string[]> {
    const dir = await this.getOpfsDir();
    if (dir) {
      try {
        const ids: string[] = [];
        for await (const [name] of dir.entries()) {
          if (name.startsWith("b_")) {
            ids.push(decodeURIComponent(name.slice(2)));
          }
        }
        return ids;
      } catch {
        // Fall back to IDB below.
      }
    }
    const db = await this.getAppDb();
    const tx = db.transaction(APP_STORE_BLOBS, "readonly");
    const keys = await requestToPromise<IDBValidKey[]>(
      tx.objectStore(APP_STORE_BLOBS).getAllKeys(),
    );
    await transactionDone(tx);
    return keys.map(String);
  }

  async estimateUsageBytes(): Promise<number> {
    const dir = await this.getOpfsDir();
    if (dir) {
      try {
        let total = 0;
        for await (const [, handle] of dir.entries()) {
          if ("getFile" in handle && typeof handle.getFile === "function") {
            const file = await handle.getFile();
            total += file.size;
          }
        }
        return total;
      } catch {
        // Fall back to IDB below.
      }
    }
    const db = await this.getAppDb();
    const tx = db.transaction(APP_STORE_BLOBS, "readonly");
    const rows = await requestToPromise<StoredBlobRow[]>(
      tx.objectStore(APP_STORE_BLOBS).getAll(),
    );
    await transactionDone(tx);
    let total = 0;
    for (const row of rows) {
      total += row.data instanceof Uint8Array
        ? row.data.byteLength
        : (row.data as ArrayBuffer).byteLength;
    }
    return total;
  }
}

async function measurePostapadAssetCacheBytes(): Promise<number> {
  if (typeof caches === "undefined") {
    return 0;
  }
  try {
    // Strictly open Postapad's own named cache; never call global caches.match().
    const cache = await caches.open(CACHE_NAMES.assets);
    const requests = await cache.keys();
    let total = 0;
    for (const request of requests) {
      const response = await cache.match(request);
      if (!response) {
        continue;
      }
      const buffer = await response.clone().arrayBuffer();
      total += buffer.byteLength;
    }
    return total;
  } catch {
    return 0;
  }
}

/**
 * Computes Postapad-scoped storage usage strictly from `postapad-assets`,
 * `postapad-docs`, and `postapad-blobs` (never raw `navigator.storage.estimate()`).
 */
export async function measurePostapadStorageUsage(
  docStore: DocumentStore,
  blobStore: BlobStore,
): Promise<StorageUsageBreakdown> {
  const [appCacheBytes, docsBytes, blobsBytes] = await Promise.all([
    measurePostapadAssetCacheBytes(),
    docStore.estimateUsageBytes(),
    blobStore.estimateUsageBytes(),
  ]);
  const userDataBytes = docsBytes + blobsBytes;
  return {
    appCacheBytes,
    userDataBytes,
    totalBytes: appCacheBytes + userDataBytes,
  };
}
