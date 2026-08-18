export type StoredFile = {
  key: string;
  size: number;
  mimeType: string;
};

/**
 * Storage provider abstraction. Business logic (document service) only ever
 * talks to this interface — never to a specific provider's SDK — so the
 * backing store can move from local disk (dev) to S3/R2/Supabase without
 * touching a single call site elsewhere in the app.
 */
export interface StorageProvider {
  put(key: string, data: Buffer, mimeType: string): Promise<StoredFile>;
  getSignedUrl(key: string, expiresInSeconds?: number): Promise<string>;
  delete(key: string): Promise<void>;
}
