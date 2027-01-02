# Interactive walkthrough

Open [the overview](/public/-/explainer/index.html) at
`/-/explainer/index.html` on a running site, or use Marketing → Explainer in
Storybook. The reserved path keeps account and product URLs available.

Try **Your Data** and **Your Roles** in Storybook without signing in. The
example user is a Reader at Fields of the World and a Maintainer on one
product. Choose Fika to see a Writer and Planet to see an Owner. These are
fictional memberships. The personal account illustrates an empty catalog.

On the site, opening the picker or visiting Accounts & access reads the
current session. Only active memberships count. Product requests are
anonymous and only public products appear. Selecting one changes the
walkthrough for this tab. The organization selector changes only the
comparison. To check a real session, sign in on the same preview host,
choose a public product and compare both groups with its memberships.

Run these from the repository root with Node 22, Python 3.11 and curl.

- `python3 -B scripts/explainer/refresh.py` checks public product metadata,
  cloud objects and preview headers. The reviewed versions of the larger
  extracts are in `previews.lock.json`. Zarr and Icechunk checks inspect
  store metadata only. See [asset notes](../../public/-/explainer/ATTRIBUTION.md).
- Add `--write` to update the saved snapshot, or `--write --only cards` for
  one part (`usage`, `cards`, `metadata`). A part that fails keeps its
  previous values. The Overview totals cover 28 completed UTC days.
  `usage` reads every public product page, which takes several minutes.
  Each card includes today, so the refresh takes its 27 completed days
  and looks up the preceding date in the saved snapshot. If that date is
  missing, it keeps the last complete figure. Review the diff before
  committing. The walkthrough never runs a catalog scan on a page request.
- `python3 -B scripts/explainer/test_refresh.py` tests the refresh offline.
- `node scripts/explainer/check-sources.mjs --gh` uses an authenticated
  GitHub CLI to compare referenced source files with reviewed commits.
  Review the affected explanations before using `--accept` to update the
  baseline. Omit `--gh` for anonymous GitHub API requests.
- `npm run test:e2e -- explainer.spec.ts` builds Storybook and runs the
  walkthrough browser tests.
