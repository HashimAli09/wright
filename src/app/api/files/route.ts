import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

function walk(dir: string, base: string, out: string[]) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const ent of entries) {
    const p = path.join(dir, ent.name);
    const rel = path.relative(base, p).replace(/\\/g, '/');
    if (ent.isDirectory()) {
      // Only skip certain directories when we're in workspace or at root level
      if (["node_modules", ".next", ".git", "src", "public", "scripts"].some((skip) => 
        rel === skip || rel.endsWith('/' + skip))) {
        continue;
      }
      walk(p, base, out);
    } else {
      if (/[.](yaml|yml|json)$/i.test(ent.name)) {
        out.push(rel);
      }
    }
  }
}

export async function GET() {
  try {
    const root = process.cwd();
    const workspacePath = path.join(root, 'workspace');
    
    // Ensure workspace directory exists
    if (!fs.existsSync(workspacePath)) {
      fs.mkdirSync(workspacePath, { recursive: true });
    }
    
    const out: string[] = [];
    
    // Walk the workspace directory specifically
    if (fs.existsSync(workspacePath)) {
      walk(workspacePath, root, out);
    }
    
    // Also include any YAML files in the root that might be legacy mappings
    const rootEntries = fs.readdirSync(root, { withFileTypes: true });
    for (const ent of rootEntries) {
      if (ent.isFile() && /[.](yaml|yml)$/i.test(ent.name)) {
        out.push(ent.name);
      }
    }
    
    const files = Array.from(new Set(out)).map((p) => ({ 
      path: p,
      size: fs.existsSync(path.join(root, p)) ? fs.statSync(path.join(root, p)).size : undefined,
      mtimeMs: fs.existsSync(path.join(root, p)) ? fs.statSync(path.join(root, p)).mtimeMs : undefined
    }));
    
    return NextResponse.json({ files });
  } catch (e) {
    console.error('List files error', e);
    return NextResponse.json({ error: 'Failed to list files' }, { status: 500 });
  }
}
