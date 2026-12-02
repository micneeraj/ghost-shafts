// Fails if user-facing text contains banned wording. Comments are skipped.
// Usage: node scripts/check-wording.mjs [files...]   (defaults to all of src/)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BANNED = [/\bis open\b/i, /\bis dangerous\b/i, /\bverified\b/i, /\bexists today\b/i];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx?|mjs|md)$/.test(e.name)) out.push(p);
  }
  return out;
}

const args = process.argv.slice(2);
const files = args.length ? args : walk(path.join(root, "src"));
let hits = 0;
for (const f of files) {
  const lines = fs.readFileSync(f, "utf8").split(/\r?\n/);
  let inBlock = false;
  lines.forEach((line, i) => {
    const t = line.trim();
    if (t.startsWith("/*")) inBlock = true;
    const isComment = inBlock || t.startsWith("//") || t.startsWith("*");
    if (t.includes("*/")) inBlock = false;
    if (isComment) return;
    for (const re of BANNED) {
      if (re.test(line)) {
        hits++;
        console.log(`${path.relative(root, f)}:${i + 1}: banned wording ${re}: ${t.slice(0, 140)}`);
      }
    }
  });
}
if (hits) {
  console.log(`\n${hits} banned phrase(s) found in user-facing text.`);
  process.exit(1);
}
console.log(`Wording check passed (${files.length} files).`);
