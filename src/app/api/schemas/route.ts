import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET() {
  try {
    const schemasDir = path.join(process.cwd(), 'schemas');
    
    if (!fs.existsSync(schemasDir)) {
      return NextResponse.json({ schemas: [] });
    }

    const files = fs.readdirSync(schemasDir, { recursive: true });
    const schemas = [];

    for (const file of files) {
      if (typeof file === 'string' && (file.endsWith('.json') || file.endsWith('.xml') || file.endsWith('.txt'))) {
        const filePath = path.join(schemasDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');
        
        schemas.push({
          name: file,
          path: file,
          content,
          type: file.toLowerCase().includes('response') ? 'response' : 'request'
        });
      }
    }

    return NextResponse.json({ schemas });
  } catch (error) {
    console.error('Error reading schemas:', error);
    return NextResponse.json({ error: 'Failed to read schemas' }, { status: 500 });
  }
}
