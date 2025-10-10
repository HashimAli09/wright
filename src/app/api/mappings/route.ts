import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET() {
  try {
    const mappingsPath = path.join(process.cwd(), 'mappings.yaml');
    if (!fs.existsSync(mappingsPath)) {
      return new NextResponse('Not Found', { status: 404 });
    }
    const content = fs.readFileSync(mappingsPath, 'utf-8');
    return new NextResponse(content, { status: 200, headers: { 'Content-Type': 'text/yaml' } });
  } catch (error) {
    console.error('Failed to read mappings.yaml:', error);
    return NextResponse.json({ error: 'Failed to read mappings.yaml' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get('content-type') || '';
    const bodyText = contentType.includes('application/json')
      ? JSON.stringify(await request.json(), null, 2)
      : await request.text();

    const mappingsPath = path.join(process.cwd(), 'mappings.yaml');
    fs.writeFileSync(mappingsPath, bodyText, 'utf-8');
    return NextResponse.json({ ok: true, path: 'mappings.yaml' });
  } catch (e) {
    console.error('Failed to save mappings:', e);
    return NextResponse.json({ error: 'Failed to save mappings.yaml' }, { status: 500 });
  }
}
