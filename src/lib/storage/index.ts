import "server-only";

import type { StorageProvider } from "./types";
import { LocalStorageProvider } from "./local-provider";
import { S3StorageProvider } from "./s3-provider";

export type { StorageProvider, StoredFile } from "./types";

let cached: StorageProvider | undefined;

/**
 * Returns the configured storage provider (STORAGE_PROVIDER env var).
 * "s3"/"r2"/"supabase" all resolve to the same S3-compatible driver — only
 * the endpoint/credentials differ. Defaults to local disk for development.
 */
export function getStorageProvider(): StorageProvider {
  if (cached) return cached;

  const provider = process.env.STORAGE_PROVIDER || "local";

  switch (provider) {
    case "s3":
    case "r2":
    case "supabase":
      cached = new S3StorageProvider();
      return cached;
    case "local":
    default:
      cached = new LocalStorageProvider();
      return cached;
  }
}
