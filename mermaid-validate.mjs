#!/usr/bin/env node

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, extname, relative, resolve } from 'node:path';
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
    const fenceLineNum = (beforeFence.match(/\n/g) || []).length + 1;

    const rawContent = m[1];
    const contentLines = rawContent.split('\n');
    const numContentLines =
      contentLines[contentLines.length - 1] === ''
        ? contentLines.length - 1
        : contentLines.length;

    const startLine = fenceLineNum + 1;
    const endLine = startLine + numContentLines - 1;

    blocks.push({ startLine, endLine, code: rawContent.trim() });
  }
  return blocks;
}

function isTargetFile(name) {
  const ext = extname(name).toLowerCase();
  return ext === '.mermaid' || ext === '.md';
}

function collectFiles(rootPath, followSymlinks) {
  const results = [];
  let rootStat;

  try {
    rootStat = statSync(rootPath);
  } catch {
    return results;
  }

  if (rootStat.isFile()) {
    if (isTargetFile(rootPath)) results.push(rootPath);
    return results;
  }

  if (!rootStat.isDirectory()) return results;

  function walk(dir) {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        if (followSymlinks) {
          try {
            const resolved = statSync(fullPath);
            if (resolved.isDirectory()) {
              walk(fullPath);
            } else if (resolved.isFile() && isTargetFile(entry.name)) {
              results.push(fullPath);
            }
          } catch {
            /* broken symlink — skip */
          }
        }
      } else if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && isTargetFile(entry.name)) {
        results.push(fullPath);
      }
    }
  }

  walk(rootPath);
  return results.sort();
}

function formatRange(startLine, endLine) {
  return startLine === endLine
    ? `line ${startLine}`
    : `lines ${startLine}-${endLine}`;
}

async function validateBlock(b) {
  try {
    const r = await mermaid.parse(b.code);
    return { ok: true, diagramType: r.diagramType };
  } catch (e) {
    return { ok: false, message: e.message.trim() };
  }
}

// ── CLI ──────────────────────────────────────────────────────────────────────

let followSymlinks = false;
let targetPath = null;

for (let i = 2; i < process.argv.length; i++) {
  const arg = process.argv[i];
  if (arg === '-L' || arg === '--follow') {
    followSymlinks = true;
  } else if (!targetPath) {
    targetPath = arg;
  }
}

if (!targetPath || targetPath === '--help' || targetPath === '-h') {
  console.log(`\
    mermaid-simple-validator — validate mermaid syntax without a browser

Usage: npx mermaid-simple-validate [-L] <path>

  <path>     A .md file, a .mermaid file, or a directory to scan recursively
  -L         Follow symbolic links when scanning directories

Supported files:
  .md       Extracts \\\`\\\`\\\`mermaid … \\\`\\\`\\\` fenced blocks; line ranges exclude the fences
  .mermaid  Validates the entire file content as a single diagram

Output:
  - Prints each block's line range and diagram type on success
  - Prints the parse error message on failure
  - Exits with code 1 if any block fails validation

Examples:
  npx mermaid-simple-validate diagram.md
  npx mermaid-simple-validate docs/
  npx mermaid-simple-validate -L docs/`);
  process.exit(targetPath ? 0 : 1);
}

const absPath = resolve(targetPath);

// Resolve mermaid **before** creating the JSDOM so the error points users to
// the real problem when mermaid is not installed.
let mermaid;
try {
  const _r = createRequire(join(dirname(fileURLToPath(import.meta.url)), 'x.js'));
  ({ default: mermaid } = await import(_r.resolve('mermaid')));
} catch {
  console.error(`Missing dependencies. Run: ${DEPS_HELP}`);
  process.exit(2);
}

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
mermaid.initialize({ startOnLoad: false, securityLevel: 'loose' });

const files = collectFiles(absPath, followSymlinks);

if (files.length === 0) {
  const hint = statSync(absPath, { throwIfNoEntry: false })?.isDirectory()
    ? `No .mermaid or .md files found in "${targetPath}".`
    : `File not found: "${targetPath}".`;
  console.log(hint);
  process.exit(0);
}

let totalBlocks = 0;
let errors = 0;

for (const file of files) {
  const content = readFileSync(file, 'utf8');
  const ext = extname(file).toLowerCase();

  let blocks;
  if (ext === '.mermaid') {
    const trimmed = content.trim();
    if (!trimmed) continue;
    const lineCount = trimmed.split('\n').length;
    blocks = [{ startLine: 1, endLine: lineCount, code: trimmed }];
  } else {
    blocks = extractBlocks(content);
  }

  if (blocks.length === 0) continue;

  const displayPath = relative('.', file) || file;
  console.log(`${displayPath}:`);

  for (const [i, b] of blocks.entries()) {
    totalBlocks++;
    const result = await validateBlock(b);
    const range = formatRange(b.startLine, b.endLine);
    if (result.ok) {
      console.log(`  block ${i + 1} (${range}): valid (${result.diagramType})`);
    } else {
      errors++;
      console.error(`  block ${i + 1} (${range}): INVALID`);
      const lines = result.message.split('\n');
      for (const line of lines) {
        console.error(`    ${line}`);
      }
    }
  }

  console.log();
}

if (errors > 0) {
  console.error(`${errors} error(s) found.`);
  process.exit(1);
}
console.log(`All ${totalBlocks} block(s) valid.`);
