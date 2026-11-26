#!/usr/bin/env node
/* Read a site's data.js from node and print values as JSON.
 *
 *   node scripts/dumpdata.js assets/data.js                     # key inventory
 *   node scripts/dumpdata.js assets/data.js 'KCFG'              # one expression
 *   node scripts/dumpdata.js assets/data.js 'DS.train.alg,DS.layers.length'
 *
 * Why this exists: data.js is 100KB+ of hand-transcribed numbers. Before you
 * claim "the page agrees with config.json", diff it — dump the constants and
 * compare against the source of truth in python. Do not eyeball 135KB.
 *
 * GOTCHA: the expressions are eval'd *inside* the same scope as data.js's
 * `const KCFG` / `const DS`, so they must be appended to the source string.
 * When you build that trailer from python, single-quote the JS strings —
 * a double-quoted JS string inside a double-quoted python string is how the
 * original version of this script got mangled.
 */
const fs = require("fs");
const file = process.argv[2];
if (!file) { console.error("usage: dumpdata.js DATA.JS ['expr,expr']"); process.exit(2); }
const src = fs.readFileSync(file, "utf8");
const exprs = process.argv[3] ? process.argv[3].split(",").map(s => s.trim()).filter(Boolean) : null;

const names = [...src.matchAll(/^const\s+([A-Za-z_$][\w$]*)\s*=/gm)].map(m => m[1]);
let trailer;
if (!exprs) {
  trailer = '; console.log(JSON.stringify({' +
    names.map(n => `${JSON.stringify(n)}: Object.keys(${n})`).join(", ") + '}, null, 1));';
} else {
  trailer = '; console.log(JSON.stringify({' +
    exprs.map((e, i) => `${JSON.stringify(e)}: (${e})`).join(", ") + '}, null, 1));';
}
try {
  eval(src + trailer);
} catch (err) {
  console.error("EVAL FAILED:", err.message);
  process.exit(1);
}
