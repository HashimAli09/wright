// Updates mapping-level title values to substring before '_To_'
// Usage: node scripts/update-mapping-titles.js <path-to-yaml>

const fs = require('fs');
const path = process.argv[2];
if (!path) {
  console.error('Usage: node scripts/update-mapping-titles.js <path-to-yaml>');
  process.exit(1);
}

const content = fs.readFileSync(path, 'utf8');
const lines = content.split(/\r?\n/);

function indentOf(str) {
  const m = str.match(/^(\s*)/);
  return m ? m[1].length : 0;
}

function isMappingContextForTitleLine(idx) {
  const titleIndent = indentOf(lines[idx]);
  for (let j = idx - 1; j >= 0; j--) {
    const l = lines[j];
    const t = l.trim();
    if (!t || t.startsWith('#')) continue;
    const ind = indentOf(l);
    if (ind < titleIndent - 2) return false; // climbed out of this object
    // Case 1: sibling key within same object
    if (ind === titleIndent) {
      const mSame = l.match(/^\s*type:\s*['\"]?([A-Za-z_-]+)['\"]?\s*$/i);
      if (mSame) return mSame[1].toLowerCase() === 'mapping';
    }
    // Case 2: list item inline: "- type: mapping"
    if (ind === titleIndent - 2) {
      const mList = l.match(/^\s*-\s+type:\s*['\"]?([A-Za-z_-]+)['\"]?\s*$/i);
      if (mList) return mList[1].toLowerCase() === 'mapping';
    }
  }
  return false;
}

let changed = 0;
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const m = line.match(/^(\s*title:\s*)([^#\r\n]*)(\s*(#.*)?)$/);
  if (!m) continue;
  if (!isMappingContextForTitleLine(i)) continue;
  const valueRaw = (m[2] || '').trim();
  let quote = null;
  let inner = valueRaw;
  if ((valueRaw.startsWith('"') && valueRaw.endsWith('"')) || (valueRaw.startsWith('\'') && valueRaw.endsWith('\''))) {
    quote = valueRaw[0];
    inner = valueRaw.slice(1, -1);
  }
  if (!inner.includes('_To_')) continue;
  const newInner = inner.split('_To_')[0];
  const newVal = quote ? (quote + newInner + quote) : newInner;
  lines[i] = m[1] + newVal + (m[3] || '');
  changed++;
}

if (changed > 0) {
  fs.writeFileSync(path, lines.join('\n'));
}
console.log('Changed mapping titles:', changed);


