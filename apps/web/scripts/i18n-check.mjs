#!/usr/bin/env node
// Checks the buyers' site English translation (src/i18n/en.json).
//
//   pnpm --filter @booking-ticket-system/web i18n:check            list keys missing from en.json (exit 1 if any)
//   pnpm --filter @booking-ticket-system/web i18n:check --unused   also list en.json entries no longer used
//
// A key is the Vietnamese text itself (see src/i18n/index.ts). Collected from:
//  - every tr("…") call with a literal first argument, and every <Trans i18nKey="…">, in all of src/;
//  - every Vietnamese string literal in the buyers' site files below — module-level labels (tabs, statuses, …)
//    are passed to tr() by variable at render time, so their text is a key too.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = path.join(root, "src");

/** The buyers' site: translated. Organizer / admin / checker screens stay Vietnamese. */
const BUYER = [
  /^pages\/[^/]+\.tsx$/,
  /^components\/(account|artists|auth|checkout|events|home|layout|notifications|seatmap|tickets|ui)\//,
  /^(hooks|auth)\//,
  /^lib\/(validation|orderTickets|saleWindow|notEnded)\.ts$/,
  /^api\/(booking|tickets|client)\.ts$/,
];
const VI = /[\u00C0-\u1EF9]/;
/**
 * Keys the scan can't see: text without accents passed to tr() by variable ("Nam" in ProfilePage's
 * GENDERS), and category names, which come from event-service and are shown through tr(category.name).
 */
const EXTRA_KEYS = ["Nam", "Âm nhạc", "Thể thao", "Hội thảo & Workshop", "Tham quan & Trải nghiệm", "Sân khấu & Nghệ thuật"];

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === "generated" ? [] : walk(p);
    return /\.(ts|tsx)$/.test(d.name) && !d.name.endsWith(".d.ts") ? [p] : [];
  });
}

const keys = new Map(); // key -> first place seen
for (const file of walk(src)) {
  const rel = path.relative(src, file).replace(/\\/g, "/");
  if (rel.startsWith("i18n/")) continue;
  const buyer = BUYER.some((re) => re.test(rel));
  const sf = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const add = (k, n) => {
    if (!keys.has(k)) keys.set(k, `${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`);
  };
  (function visit(n) {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "tr") {
      const a = n.arguments[0];
      if (a && (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a))) add(a.text, a);
    } else if (ts.isJsxAttribute(n) && n.name.getText() === "i18nKey" && n.initializer && ts.isStringLiteral(n.initializer)) {
      add(n.initializer.text, n.initializer);
    } else if (buyer && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && VI.test(n.text)) {
      const p = n.parent;
      const isName = (ts.isPropertyAssignment(p) || ts.isPropertySignature(p)) && p.name === n;
      if (!isName && !ts.isImportDeclaration(p) && !ts.isLiteralTypeNode(p)) add(n.text, n);
    }
    ts.forEachChild(n, visit);
  })(sf);
}

for (const k of EXTRA_KEYS) if (!keys.has(k)) keys.set(k, "(EXTRA_KEYS)");
const en = JSON.parse(fs.readFileSync(path.join(src, "i18n/en.json"), "utf8"));
const missing = [...keys].filter(([k]) => !(k in en) || !en[k]);
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(Object.fromEntries(missing.map(([k]) => [k, ""])), null, 2));
  process.exit(0);
}
for (const [k, where] of missing) console.log(`missing  ${where}  ${JSON.stringify(k)}`);
if (process.argv.includes("--unused")) for (const k of Object.keys(en)) if (!keys.has(k)) console.log(`unused   ${JSON.stringify(k)}`);
console.log(`${keys.size} keys, ${missing.length} missing from en.json`);
process.exit(missing.length ? 1 : 0);
