export const MAX_IMAGES = { product: 5, service: 3 } as const;
export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;
export const IMAGE_MAX_DIMENSION = 1600;     // px on the long edge
export const IMAGE_WEBP_QUALITY = 80;
export const IMAGE_MAX_UPLOAD_BYTES = 20 * 1024 * 1024;  // 20 MB raw upload limit.
// Uploaded files are resized + re-encoded as WebP on the server (see
// lib/uploads.ts), so the stored file is ~300 KB regardless of input size —
// this ceiling is only about transfer and memory at upload time.
export const IMAGE_MAX_UPLOAD_MB = 20;
