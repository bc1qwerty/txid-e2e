const L = require('fs').readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse);
const agg = new Map(); const add = (k, v) => { if (!agg.has(k)) agg.set(k, new Set()); if (v) agg.get(k).add(v); };
for (const r of L) {
  const k = r.site + ' | ' + r.label;
  if (r.note) { console.log('# ' + k + ': ' + r.note.slice(0, 900)); continue; }
  if (r.error) { add(k, 'ERROR ' + (r.view || '') + ' ' + r.error.slice(0, 200)); continue; }
  const t = r.view + '/' + r.theme[0]; add(k);
  if (!r.signedIn) add(k, 'not signed in ' + t);
  for (const a of r.axe) add(k, 'axe ' + a.id + '(' + a.impact + ',' + a.n + ') ' + t + ' ' + a.ex[0].slice(0, 210));
  if (r.overflow) add(k, 'overflow ' + t + ' ' + r.overflow.sw + '>' + r.overflow.w + ' ' + r.overflow.bad.slice(0, 2).join(' | '));
  for (const c of new Set(r.console)) if (!/status of (401|403|404|429)|umami/.test(c)) add(k, 'console ' + c.slice(0, 160));
  for (const f of new Set(r.failed)) if (!/umami/.test(f)) add(k, 'net ' + f.slice(0, 140));
}
for (const [k, v] of agg) { console.log((v.size ? '## ' : 'OK ') + k); for (const x of [...v].slice(0, 8)) console.log('   ' + x); }
