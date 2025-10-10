import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

function resolveSafe(relPath: string) {
  const root = process.cwd();
  const abs = path.resolve(root, relPath);
  if (!abs.startsWith(root)) throw new Error('Invalid path');
  return abs;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const rel = searchParams.get('path');
    if (!rel) return NextResponse.json({ error: 'path required' }, { status: 400 });
    const abs = resolveSafe(rel);
    if (!fs.existsSync(abs)) return new NextResponse('Not Found', { status: 404 });
    const content = fs.readFileSync(abs, 'utf-8');
    const ext = path.extname(abs).toLowerCase();
    const ct = ext === '.json' ? 'application/json' : 'text/yaml';
    return new NextResponse(content, { status: 200, headers: { 'Content-Type': ct } });
  } catch (e) {
    console.error('GET /api/file error', e);
    return NextResponse.json({ error: 'Failed to read file' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const rel = searchParams.get('path');
    if (!rel) return NextResponse.json({ error: 'path required' }, { status: 400 });
    const abs = resolveSafe(rel);
    const text = await req.text();
    fs.writeFileSync(abs, text, 'utf-8');
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('PUT /api/file error', e);
    return NextResponse.json({ error: 'Failed to save file' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const rel = searchParams.get('path');
    if (!rel) return NextResponse.json({ error: 'path required' }, { status: 400 });
    const abs = resolveSafe(rel);
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('DELETE /api/file error', e);
    return NextResponse.json({ error: 'Failed to delete file' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const rel = String(body.path || '').trim();
    if (!rel) return NextResponse.json({ error: 'path required' }, { status: 400 });
    const abs = resolveSafe(rel);
    if (fs.existsSync(abs) && !body.overwrite) return NextResponse.json({ error: 'File exists' }, { status: 409 });
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    const content = typeof body.content === 'string' ? body.content : '';
    fs.writeFileSync(abs, content, 'utf-8');
    return NextResponse.json({ ok: true, path: rel });
  } catch (e) {
    console.error('POST /api/file error', e);
    return NextResponse.json({ error: 'Failed to create file' }, { status: 500 });
  }
}
