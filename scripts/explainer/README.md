# Interactive walkthrough

Open [the overview](/public/-/explainer/index.html) at
`/-/explainer/index.html` on a running site, or use Marketing → Explainer in
Storybook. The reserved path keeps account and product URLs available.
Storybook uses saved examples. On the site the picker can look up public
products, and the accounts page can read the current user's memberships.

Run these from the repository root with Node 22, Python 3.11 and curl.

- `python3 -B scripts/explainer/refresh.py` checks public product metadata,
  cloud objects and preview headers. The reviewed versions of the larger
  extracts are in `previews.lock.json`. Zarr and Icechunk checks inspect
  store metadata only. See [asset notes](../../public/-/explainer/ATTRIBUTION.md).
- Add `--write` to collect 28 days of usage from public product pages,
  including the partial UTC day. This takes several minutes. Only a
  successful collection replaces the snapshot. Review the diff before
  committing. The walkthrough never runs a catalog scan on a page request.
- `node scripts/explainer/check-sources.mjs --gh` uses an authenticated
  GitHub CLI to compare referenced source files with reviewed commits.
  Review the affected explanations before using `--accept` to update the
  baseline. Omit `--gh` for anonymous GitHub API requests.
- `npm run test:e2e -- explainer.spec.ts` builds Storybook and runs the
  walkthrough browser tests.
