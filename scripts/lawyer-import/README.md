# Kosovo lawyer directory collector

Run from this directory using Node.js 22 or later and npm.

```sh
npm ci
npm test
npm run typecheck
npm run collect -- --dry-run --region Pejë --limit 5
npm run collect
```

The collector reads the public Kosovo Bar Association directory. It checks robots.txt and requests the seven regional listings sequentially. It follows the site's pagination links where present, checks each regional result's region, and compares the nationwide directory's first and last pages with the regional results. It also compares the regional card count with the national total implied by the last page's offset and size. Use `--audit-all-pages` to additionally traverse the nationwide pagination and reconcile differences. ARBK data is outside the collector's scope.

- `--delay-ms` controls request spacing and defaults to 1500. The collector honors longer crawler delays and server retry instructions. `--timeout-ms` defaults to 20000 and `--retries` defaults to 2.
- `--dry-run` prints the aggregate report without writing output. `--region NAME` can be repeated. `--limit N` caps processed cards. Sample runs that write files use `output/sample/`.
- `--resume` reuses the parsed pages from `output/checkpoint.json` after checking robots.txt again. Use it after an interrupted run, or start without it for a fresh snapshot. Run one collection at a time in this checkout.
- A complete run writes `output/lawyers.json`, `output/lawyers.csv`, and `output/import-report.json`. Incomplete runs exit nonzero and may write diagnostics and partial files under `output/incomplete/`. Logs contain URLs, counts, and errors. Git ignores all of `output/`.

JSON preserves names and contact arrays, using null for unavailable scalar fields. CSV joins contact arrays with a semicolon and escapes spreadsheet formula prefixes. Municipality names follow the app's Kosovo location catalog and the source city remains in `sourceCity`. The fallback duplicate check compares complete normalized cards. Matching names in the same region with differing details are counted separately for review. The files are intended for local review and contain no platform verification decision.

## Import the reviewed export into Keshillohu

From the repository root, configure `MONGODB_URI` with the intended database name in `backend/.env` or in your terminal. The backend uses the value in `backend/.env` when both are set.

```sh
npm --prefix backend run import:lawyers
npm --prefix backend run import:lawyers -- --apply
```

The first command validates the file without connecting to MongoDB. The second upserts only `lawyer_directory` and prints the database, inserted, matched, updated and verified counts. The reviewed JSON is the default input. Use `--file` with an absolute path to select another export. The public Experts switch is independent of import. Enable `LAWYER_DIRECTORY_PUBLIC` on the backend only after republication is permitted. Enable `LAWYER_DIRECTORY_PUBLIC_CONTACTS` only if the permitted scope also includes office addresses, phone numbers and email addresses.
