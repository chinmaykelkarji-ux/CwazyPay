import "server-only";

import { promises as fs } from "fs";
import path from "path";
import type { StorageProvider, StoredFile } from "./types";

/**
 * Development-only storage driver: writes to a local directory on disk.
 * Never use in production — files aren't durable across deploys and
 * getSignedUrl() just returns a local app route rather than a real
 * time-limited signed URL.
 */
export class LocalStorageProvider implements StorageProvider {
  private readonly baseDir: string;

  constructor(baseDir = process.env.STORAGE_LOCAL_DIR || "./.data/uploads") {
    this.baseDir = path.resolve(process.cwd(), baseDir);
  }

  private resolvePath(key: string) {
    const resolved = path.resolve(this.baseDir, key);
    if (!resolved.startsWith(this.baseDir)) {
      throw new Error("Invalid storage key");
    }
    return resolved;
  }

  async put(key: string, data: Buffer, mimeType: string): Promise<StoredFile> {
    const filePath = this.resolvePath(key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, data);
    return { key, size: data.byteLength, mimeType };
  }

  async getSignedUrl(key: string): Promise<string> {
    return `/api/documents/local/${encodeURIComponent(key)}`;
  }

  async delete(key: string): Promise<void> {
    const filePath = this.resolvePath(key);
    await fs.rm(filePath, { force: true });
  }
}
