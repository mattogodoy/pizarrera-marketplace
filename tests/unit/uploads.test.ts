import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { storeUpload, isAcceptableImageMime } from '@/lib/uploads';

describe('isAcceptableImageMime', () => {
  it('allows jpeg/png/webp/heic', () => {
    expect(isAcceptableImageMime('image/jpeg')).toBe(true);
    expect(isAcceptableImageMime('image/png')).toBe(true);
    expect(isAcceptableImageMime('image/webp')).toBe(true);
    expect(isAcceptableImageMime('image/heic')).toBe(true);
  });

  it('rejects everything else', () => {
    expect(isAcceptableImageMime('image/gif')).toBe(false);
    expect(isAcceptableImageMime('application/pdf')).toBe(false);
    expect(isAcceptableImageMime('text/html')).toBe(false);
  });
});

describe('storeUpload', () => {
  it('accepts a png and writes a webp to the storage root', async () => {
    const buf = await readFile(path.join(__dirname, '..', 'fixtures', 'pixel.png'));
    const { mkdtemp } = await import('node:fs/promises');
    const storage = await mkdtemp('/tmp/uploads-');
    const r = await storeUpload({ buffer: buf, filename: 'pixel.png', storageRoot: storage });
    expect(r.path.endsWith('.webp')).toBe(true);
    expect(r.width).toBe(1);
    expect(r.height).toBe(1);
  });

  it('rejects a non-image buffer', async () => {
    const bad = Buffer.from('<!doctype html><html></html>', 'utf8');
    const { mkdtemp } = await import('node:fs/promises');
    const storage = await mkdtemp('/tmp/uploads-');
    await expect(
      storeUpload({ buffer: bad, filename: 'x.html', storageRoot: storage }),
    ).rejects.toThrow(/unsupported/i);
  });
});
