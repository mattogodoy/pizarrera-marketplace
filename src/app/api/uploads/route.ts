import { NextResponse } from 'next/server';
import path from 'node:path';
import { auth } from '@/lib/auth';
import { limiters } from '@/lib/rate-limit';
import { storeUpload, isAcceptableImageMime } from '@/lib/uploads';
import { IMAGE_MAX_UPLOAD_BYTES } from '@/features/listings/constants';

const storageRoot = path.resolve(process.cwd(), 'storage');

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
  const gate = limiters.upload.check(`${session.user.id}:${ip}`);
  if (!gate.allowed) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'file_missing' }, { status: 400 });
  if (file.size > IMAGE_MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'file_too_large' }, { status: 413 });
  }
  if (file.type && !isAcceptableImageMime(file.type)) {
    return NextResponse.json({ error: 'bad_mime' }, { status: 415 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    const stored = await storeUpload({ buffer, filename: file.name, storageRoot });
    return NextResponse.json(stored);
  } catch {
    return NextResponse.json({ error: 'invalid_image' }, { status: 400 });
  }
}
