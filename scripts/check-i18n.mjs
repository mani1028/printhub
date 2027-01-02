#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(process.cwd(), "apps/desktop/src/i18n/locales");
const en = JSON.parse(fs.readFileSync(path.join(dir, "en.json"), "utf8"));
const enKeys = Object.keys(en);
const langs = ["hi", "te", "ta", "kn", "ml", "mr", "bn"];

let failed = false;
console.log(`English baseline: ${enKeys.length} keys`);
for (const code of langs) {
  const dict = JSON.parse(fs.readFileSync(path.join(dir, `${code}.json`), "utf8"));
  const missing = enKeys.filter((k) => !(k in dict) || !String(dict[k]).trim());
  const extra = Object.keys(dict).filter((k) => !(k in en));
  const covered = enKeys.length - missing.length;
  const pct = ((covered / enKeys.length) * 100).toFixed(1);
  console.log(`  ${code}: ${covered}/${enKeys.length} (${pct}%) missing=${missing.length} extra=${extra.length}`);
  if (missing.length > 0 || extra.length > 0) {
    failed = true;
    if (missing.length) console.error(`    Missing in ${code}:`, missing.slice(0, 10));
    if (extra.length) console.error(`    Extra in ${code}:`, extra.slice(0, 10));
  }
}
if (failed) process.exit(1);
console.log("All 7 regional dictionaries have 100.0% key coverage.");
