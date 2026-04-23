import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { IMAGE_MAX_DIMENSION, IMAGE_WEBP_QUALITY } from '@/features/listings/constants';

const ACCEPTED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic']);

export function isAcceptableImageMime(mime: string): boolean {
  return ACCEPTED.has(mime);
}

export type StoredImage = {
  path: string;      // relative to storageRoot, forward-slash
  width: number;
  height: number;
  bytes: number;
};

export async function storeUpload(args: {
  buffer: Buffer;
  filename: string;
  storageRoot: string;
  userId: string;
}): Promise<StoredImage> {
  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(args.buffer).metadata();
  } catch {
    throw new Error('Unsupported image format');
  }
  if (!metadata.format || !['jpeg', 'png', 'webp', 'heif'].includes(metadata.format)) {
    throw new Error('Unsupported image format');
  }

  const pipeline = sharp(args.buffer)
    .rotate()
    .resize({ width: IMAGE_MAX_DIMENSION, height: IMAGE_MAX_DIMENSION, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: IMAGE_WEBP_QUALITY });

  const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });

  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const filename = `${randomUUID()}.webp`;
  // Paths embed the uploader's userId so we can later verify that a caller
  // submitting an images[].path actually owns that file (see ownsUploadPath).
  const rel = `uploads/${year}/${month}/${args.userId}/${filename}`;
  const abs = path.join(args.storageRoot, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, data);

  return { path: rel, width: info.width, height: info.height, bytes: info.size };
}

// Reads the userId segment out of a stored upload path and checks it matches
// the caller. Anything that doesn't conform to the embedded-userId layout is
// rejected — there's no legacy path shape to preserve (post-squash DB is
// fresh).
export function ownsUploadPath(uploadPath: string, userId: string): boolean {
  if (typeof uploadPath !== 'string') return false;
  // Expected shape: uploads/<year>/<month>/<userId>/<filename>.webp
  const parts = uploadPath.split('/');
  if (parts.length !== 5) return false;
  if (parts[0] !== 'uploads') return false;
  return parts[3] === userId;
}
