import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import path from 'node:path';
import { NextResponse } from 'next/server';

const storageRoot = path.resolve(process.cwd(), 'storage');
const uploadRoot = path.join(storageRoot, 'uploads');

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await ctx.params;
  const abs = path.join(uploadRoot, ...segments);

  // Reject any path that resolves outside uploadRoot (traversal, symlinks
  // resolving out of tree, etc.). `path.relative` returns '..'-prefixed or
  // absolute paths for anything escaping the base — neither is acceptable.
  const rel = path.relative(uploadRoot, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  let s;
  try {
    s = await stat(abs);
    if (!s.isFile()) return new NextResponse('Not found', { status: 404 });
  } catch {
    return new NextResponse('Not found', { status: 404 });
  }

  const stream = Readable.toWeb(createReadStream(abs)) as ReadableStream<Uint8Array>;
  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'image/webp',
      'Content-Length': String(s.size),
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
