## 無課金攻略記録

- Site: https://noobechan.github.io/nogacha/
- Production branch: main
- Maintainer: 싱싱한뉴비
- Source records: [public spreadsheet](https://docs.google.com/spreadsheets/d/12bhVk1tfC9N-U2eU9xie-XoW2gw85acQAukR-W2k3KY/edit)
- Translation and unit references: [JDB](https://github.com/JarJarBlink/JDB), [Battle Cats DB](https://battlecats.anypupil.com/)
- Profile fallback: [Unavatar](https://unavatar.io)
- Font licenses: [fonts/](fonts/)

## Operations

The site serves static JSON snapshots from GitHub Pages. The scheduled sync workflow (sync.yml) reads the public spreadsheet without modifying it, validates records, and commits data.json and audit.json. JDB translations and profile images have separate workflows. See the Actions history for failures. A failed source fetch or validation must not replace the last valid snapshot.

To test locally, serve the repository using python -m http.server 8000 and open http://localhost:8000/. Run the existing Node/Python tests in tests/; also run node tests/release-prep.cjs. For production release checks, test fresh and returning browsers, manual reload, offline fallback, KR/JP/EN and light/dark modes, Safari home-screen installation, and external links. After validated changes, retain a rollback branch or tag.

When changing static assets, keep versioned resource URLs in index.html and the CORE array/cache version in sw.js synchronized. Do not put secrets in the repository, configuration or browser code.

The PNG and WebP files in `assets/categories` are the original artwork. To rebuild the high-density SVG display files, run `node scripts/build-category-icons.cjs` with `sharp` installed (tested with 0.35.6). Only the build uses this package.

## Automatic names and unit eligibility

The existing JDB workflow checks for changes at minutes 08 and 38 of each hour (UTC). GitHub may delay scheduled runs. Run `python build_jdb_translations.py` to reproduce the update. It reads the sheet snapshot and writes the labels, eligibility list and unit forms together to `jdb-translations.json`. The browser checks the published branch on startup, manual refresh and return to the site after 30 minutes. It keeps the newest validated snapshot locally.

- JDB map IDs and stage positions, or unit IDs and evolution forms, join the JA, KR, EN and TW tables. A name in only one language is enough to retain an identity. A new locale becomes searchable on the next successful refresh. User corrections take precedence and old forms stay searchable.
- `unit-catalog.js` and `unit-catalog-audit.json` are the historical baseline. See `jdb-report.json` for the live counts, evidence for additions and exclusions from the baseline. A zero-use family receives no rank. The original clears remain unchanged.
- [JDB](https://github.com/JarJarBlink/JDB) supplies normal, event and rare capsule pools, missions and Cat Food unlocks. [Battle Cats DB](https://battlecats-db.com/unit/list/unlock/character-sale.html) supplies sale, stage, login and exploration lists. [Battle Cats Info](https://github.com/battlecatsinfo/battlecatsinfo.github.io/blob/master/data/cat.tsv) supplies regional unlocks and external promotion flags. An independently verified free in-game path can qualify an old promotional unit. Explicit exclusions, rare pools, rare-draw bonuses and paid sales are blocked.
- New IDs without positive evidence go into `jdb-review.csv` and are reevaluated on each run. Unknown IDs, invalid forms and numeric placeholders never qualify by rarity alone. An unavailable eligibility feed preserves the previous approved list and emits an Actions warning. Missing source translations retain a known label for the same ID or use the available language.

## Rights and corrections

This is an unofficial fan project, not affiliated with PONOS. Game assets, player posts, avatars, fonts and third-party datasets remain subject to their respective rights. Attribution is not permission; redistribution and reuse permissions must be confirmed separately. No general license for this repository is granted by this notice. Report corrections and takedown requests via GitHub Issues; avoid posting personal information in public issues.

The original source data and ranking policy are not modified by this release preparation. The localized in-site About page describes ranking and storage behavior.


## Browsing and data sources

Advanced search at `#/tools/combo` combines stage and map keywords, categories, slot and crown ranges, link and unit availability, and an optional edition schedule. All includes every qualifying record without loading an external feed. A selected edition uses [BE](https://github.com/JarJarBlink/BE) and [JDB](https://github.com/JarJarBlink/JDB) for the chosen game edition. Korea and Japan use UTC+9. English uses the device wall clock. Calendar times are checked every minute. The page excludes account-specific outbreaks and Enigma discoveries. Event access can still require progress, a prerequisite clear or an available attempt.

Search on a leaderboard filters that list while retaining ranks. The stage leaderboard can sort tied entries by oldest (default) or newest date. Unknown dates remain last.

Select a unit heading to open its JDB entry. Select a stage title to open its stage information. The map and stage index are resolved together. Reviewed exceptions in reference.js distinguish EX encounters and incomplete localizations. JDB provides map files, enemy names, restrictions, rewards and release information. EN uses JDB names, sheet names and descriptive translations for regional content. Unit forms still share their original IDs. Preview counts refer to one lineup at the displayed crown level.

The Site status reload button requests all ten public tabs directly. Only a validated set replaces the current data. The scheduled snapshot remains unchanged until its normal refresh. A direct snapshot is cached locally and retained until a newer published version is available. Run `node tests/browse.cjs` for the new browsing, edition and input checks.
