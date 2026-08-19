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
    // The upload directory is a runtime configuration value, not a bundled
    // module path, so the bundler is told not to try to trace it.
    this.baseDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), baseDir);
  }

  /**
   * Resolves a storage key to an absolute path, refusing anything that
   * escapes the configured base directory — without this, a key containing
   * "../" would be a path-traversal write primitive.
   */
  private resolvePath(key: string) {
    const resolved = path.resolve(/*turbopackIgnore: true*/ this.baseDir, key);
    if (!resolved.startsWith(this.baseDir + path.sep)) {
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
