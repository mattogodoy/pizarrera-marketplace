import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';

const storageRoot = path.resolve(process.cwd(), 'storage');

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await ctx.params;
  const rel = path.join('uploads', ...segments);
  const abs = path.join(storageRoot, rel);

  if (!abs.startsWith(path.join(storageRoot, 'uploads') + path.sep)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  let s;
  try {
    s = await stat(abs);
    if (!s.isFile()) return new NextResponse('Not found', { status: 404 });
  } catch {
    return new NextResponse('Not found', { status: 404 });
  }

  const data = await readFile(abs);
  return new NextResponse(new Uint8Array(data), {
    headers: {
      'Content-Type': 'image/webp',
      'Content-Length': String(s.size),
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
