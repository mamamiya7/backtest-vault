# Privacy

The v0.21.0 account edition uses verified email login and a billing service. Strategy reports, plans and charts remain local. It uses packaged code and has no analytics or advertising. This policy describes the implementation candidate; service URLs, operator identity, support contact and retention policy must be filled in before public deployment.

## Account and payment data

Supabase processes email/code login and sessions. The account API stores the verified user identifier, successful free-run count, minimal trial reservation IDs, subscription identifiers, billing status and paid-through dates. Razorpay hosts checkout and processes payment details. Vault never receives card details, RZone passwords, or broker credentials. No strategy parameters, metrics, charts or trades are sent to the account API.

Access and refresh tokens live in trusted extension session storage and are excluded from research backups. They survive a service-worker restart, but a full browser restart requires email login again. Signing out clears the local session; local research remains. Account entitlement restores across installations, while research archives require backup/import.

Account infrastructure logs and abuse controls may process network metadata. The operator must configure redaction, retention and support for account-data requests before public launch; the candidate does not implement automated account deletion. Deleting an extension does not erase the server ledger. Offline evaluation licences are used only in isolated development previews.

Research reports and plans are generated/stored locally. Users choose whether to share them. Expired Pro accounts retain read/export access to saved work.

## Stored locally

The extension stores captured reports in Chrome local extension storage. The standalone viewer uses its own IndexedDB database on the current browser origin. Reports can include strategy settings, dates, universe names, trades, charts, run names, and research notes. Local data is not an independent backup.

Vault uses Chrome's offscreen permission to generate short completion sounds locally while the window is minimized. The audio page receives only the sound type. It uses no microphone or remote audio files. Your sound preference stays in local extension storage.

**Back up all** and **Export run** download JSON files. CSV and SVG exports download only the requested view. These files are not uploaded by Vault. Users control any later sharing.

When an extension storage write fails, the captured run remains temporarily in the content script's memory. **Download recovery backup** exports only that run to a local JSON file. It is lost from memory when the page closes or refreshes, and it is never silently stored in Definedge's page storage.

Imported index levels, dates, basis and source filenames are stored locally in a separate benchmark collection. **Back up all** includes this collection; **Export run** does not. The strategy analysis uses local calculations. It does not send records to an AI service or fetch index history automatically. Opening an external methodology or data-source link visits that website in the browser.

The extension's content script runs only on the configured Definedge domain. It reads the relevant backtest form/report and advances trade pagination during a save. Definedge itself is a separate service with its own data practices.

Column order and visibility are stored separately as appearance preferences: Chrome extension storage in the extension, and localStorage in the standalone viewer. They contain column identifiers only, are excluded from JSON research backups, and can be restored with Reset columns. Sorting is temporary. Demo preferences use memory and never access these durable stores.

## Demo mode

`?demo=1` selects a memory-only library before opening extension storage or IndexedDB. Demo records are fictional, imports are disabled, and changes disappear on reload. Demo exports remain marked as synthetic. Opening **my archive** leaves demo mode and opens the current environment's normal local library.

## Keeping and removing data

Export a backup before clearing browser data, changing profiles, removing the extension, or moving devices. Clearing site data removes the standalone viewer's records for that origin; removing the extension may remove its local records. The app does not currently offer individual run deletion.

A public copy of this source repository must not contain personal archives or report screenshots. The publication packager uses an explicit allowlist.

## Experiment automation

Experiment plans, ranges, decision rules, trial journals and temporary source-tab ownership are stored locally. When the user starts a plan, the content script changes approved settings and submits backtests to Definedge through its existing page. No source credentials are collected. There is no LLM service or research telemetry. The account edition adds one explicit HTTPS account-service origin for authentication, entitlement and minimal run-count metadata. Full backups include experiment journals; import always pauses them and removes source ownership. The localhost viewer cannot control an extension tab. Demo simulations stay entirely in memory.

New test reads dropdown labels and available Group names from the signed-in RZone page, including offered categories for Radar, Strategy 1–3 and Exit Strategy. A daily menu cache is stored in Chrome extension storage, scoped to this browser profile, local calendar day and form adapter. It contains offered names and menu context, not saved results or a reusable settings snapshot. It is separate from research backups, survives source reloads and expires on a new day or adapter change. Recheck all choices invalidates the daily menus before scanning again.

STR/exit My/Public searches send the keyword you enter through the selected RZone tab's normal search UI and collect its matching results. Daily dropdown metadata, including Group, private categories, search results and loaded benchmark symbols, is stored locally in this browser profile and reused across RZone tabs and refreshes. Use Recheck all choices after changing accounts or rules. Current form values are not stored in that menu cache. A created experiment separately stores its source-choice snapshot and search queries locally, so experiment exports/backups may contain account-specific Group and rule names, including choices not selected for that experiment. Filtering loaded choices and switching cached categories happen locally. Opening menus, searching or changing a parent selector can trigger RZone's normal page requests; Vault does not send these choices to another service.
