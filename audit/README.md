# Fleet audit

Checks every txid.uk site at 360 and 1366 wide, dark and light: axe violations, sideways overflow, console errors,
failed requests, small tap targets, and once per site the response headers and the 404 answer. Results and
screenshots go to `out/` (not tracked).

```bash
node audit/fleet.cjs                 # every site, signed out -> out/run.json
TAG=hse node audit/fleet.cjs hse     # one site
PAGES=audit/pages.json node audit/fleet.cjs          # plus the inner pages listed there
SIGNED=1 PAGES=audit/pages-signed.json node audit/fleet.cjs   # /auth/me faked: header, account menu, gated pages
node audit/sum.cjs <file.jsonl>      # one line per finding, for the jsonl the scripts below write
```

- `discover.cjs` rebuilds `pages.json` from each site's own links.
- `fail.cjs` blocks api.txid.uk and looks at what each site shows.
- `lokl.cjs` walks the lokl app (it is local-first, so no account is needed).
- Screens that need a real account (saved lists, account page, dash admin tabs, ghs) are in the archive repo:
  `apps/id/tests/local/audit-live-account.spec.mjs`. It opens the live sites with account calls answered by the
  local scratch api.

axe-core is read from learn.txid.uk's `node_modules`; set `AXE_PATH` to use another copy.

Run a few sites at a time. One signed-in pass over the whole fleet is about 300 page loads and api.txid.uk answers 429.

Known noise, not defects: dash `.loading.dim` contrast while a tab loads, lib cover 429s, the www first-visit dialog
covering the account button.
