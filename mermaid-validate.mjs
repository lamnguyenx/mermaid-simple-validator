#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEPS_HELP = 'npm install mermaid-simple-validator';

let JSDOM;
try {
  ({ JSDOM } = await import('jsdom'));
} catch {
  console.error(`Missing dependencies. Run: ${DEPS_HELP}`);
  process.exit(2);
}

function extractBlocks(markdown) {
  const blocks = [];
  const re = /```mermaid\s*\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(markdown)) !== null) {
    const beforeFence = markdown.slice(0, m.index);
    const line = (beforeFence.match(/\n/g) || []).length + 1;
    blocks.push({ line, code: m[1].trim() });
  }
  return blocks;
}

const file = process.argv[2];
if (!file || file === '--help' || file === '-h') {
  console.log(`\
Mermaid syntax validator — checks mermaid blocks inside Markdown files without a browser.

Usage: npx mermaid-simple-validate <file.md>

  <file.md>   Path to a Markdown file containing \`\`\`mermaid ... \`\`\` blocks

Output:
  - Prints each block's line number and diagram type on success
  - Prints the parse error message on failure
  - Exits with code 1 if any block fails validation`);
  process.exit(file ? 0 : 1);
}

const md = readFileSync(file, 'utf8');
const blocks = extractBlocks(md);

if (blocks.length === 0) {
  console.log('No mermaid blocks found.');
  process.exit(0);
}

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;

let mermaid;
try {
  const _r = createRequire(join(dirname(fileURLToPath(import.meta.url)), 'x.js'));
  ({ default: mermaid } = await import(_r.resolve('mermaid')));
} catch {
  console.error(`Missing dependencies. Run: ${DEPS_HELP}`);
  process.exit(2);
}
mermaid.initialize({ startOnLoad: false, securityLevel: 'loose' });

let errors = 0;

for (const [i, b] of blocks.entries()) {
  try {
    const r = await mermaid.parse(b.code);
    console.log(`  block ${i + 1} (line ${b.line}): valid (${r.diagramType})`);
  } catch (e) {
    errors++;
    console.error(`  block ${i + 1} (line ${b.line}): INVALID`);
    console.error(`  ${e.message.trim()}`);
  }
}

if (errors > 0) {
  console.error(`\n${errors} error(s) found.`);
  process.exit(1);
}
console.log(`\nAll ${blocks.length} block(s) valid.`);
