<p align="center">
  <img src="../../.github/assets/readme-hero.en.svg" width="1120" alt="FlinT Web. Schematic illustration of the interactive Spark showcase">
</p>

<p align="center">
  <a href="https://flint.deetech.ru/"><img src="../../.github/assets/badge-site.svg" height="35" alt="FlinT website"></a>
  <a href="https://flint.deetech.ru/ignite.html"><img src="../../.github/assets/badge-docs.svg" height="35" alt="Ignite development guide"></a>
  <a href="https://github.com/DeeTech-Labs/FlinT-Web"><img src="../../.github/assets/badge-repo.svg" height="35" alt="FlinT Web repository"></a>
  <a href="../../LICENSE"><img src="../../.github/assets/badge-license.svg" height="35" alt="Apache 2.0 license"></a>
</p>

<p align="center">
  <a href="https://flint.deetech.ru/">Visit the website</a> ·
  <a href="../../README.md">Русский</a> · <a href="https://github.com/DeeTech-Labs">DeeTech Labs</a>
</p>

# FlinT Web

The public website for FlinT Spark, FlinT OS, Flint Flare and Ignite. It uses static HTML, CSS and JavaScript without third-party browser dependencies. The catalog is generated with the SDK build tools.

## Pages

Try the example Spark screens on the [home page](https://flint.deetech.ru/). The clock uses browser time and the CPU/RAM readings are simulated; the website never connects to the device. The interface is available in English and Russian. Changelogs stay in their source language.

<p align="center">
  <a href="https://flint.deetech.ru/spark.html"><img src="../../.github/assets/card-spark.svg" width="396" alt="FlinT Spark"></a>
  <a href="https://flint.deetech.ru/os.html"><img src="../../.github/assets/card-os.svg" width="396" alt="FlinT OS"></a>
</p>

<p align="center">
  <a href="https://flint.deetech.ru/flare.html"><img src="../../.github/assets/card-flare.svg" width="396" alt="Flint Flare"></a>
  <a href="https://flint.deetech.ru/ignite.html"><img src="../../.github/assets/card-ignite.svg" width="396" alt="Ignite"></a>
</p>

- [Spark](https://flint.deetech.ru/spark.html): board, display and first connection.
- [FlinT OS](https://flint.deetech.ru/os.html): Spark firmware and build guide.
- [Flare](https://flint.deetech.ru/flare.html): desktop companion and simulator.
- [Developers](https://flint.deetech.ru/ignite.html#workflow) covers installing IgniteSDK on Linux, checking it with `ignite doctor --json` and building your first watchface. Compare English and Russian previews with `ignite run`, test sensor permission revocation and prepare the package for release.
- Release histories: [FlinT OS](https://flint.deetech.ru/changelog.html) · [Flare](https://flint.deetech.ru/flare-changelog.html).

## Ignite documentation search

On the [developer portal](https://flint.deetech.ru/ignite.html#guide-search), enter a title, term or function such as `ignite.read`. Search runs locally on headings and text in the selected language. Switching RU/EN keeps the query. Enter focuses the first result, Tab advances to the next and Escape clears the search. Links open the matching section on GitHub at the SDK commit pinned in Downloads. Repeated or formatted headings open at the exact Markdown source line. Title matches open at the top of the guide.

Run `python3 tools/guide_index.py --checkouts-root ..` with the parent directory of the three tagged checkouts. It builds `guides.data.js` from the pinned Markdown files in `docs/ru` and `docs/en`. Pages transfers the generated index with the site.

## Downloads

Choose FlinT OS, Flare or IgniteSDK in the [download centre](https://flint.deetech.ru/downloads.html). Use the arrow keys while the filter has focus. If the filter hides a link target such as the [FlinT OS heading](https://flint.deetech.ru/downloads.html#os-title), the page selects All and scrolls to that target. Each product shows the most recently published GitHub release in each channel, stable and preview. The releases link opens the complete list.

When no releases are available, follow the source and build links. For Flare, check the operating system and architecture in the asset description. For Spark, open the release tag, check your board revision and use firmware and factory images from the same build. The [IgniteSDK section](https://flint.deetech.ru/downloads.html#sdk) links to the first watchface guide and the Counter and Sensors Lua sources.

Source preview links open the tagged sources for local builds. To update the snapshot after a new preview tag, run `python3 tools/source_previews.py --checkouts-root ..` from the website root, pointing to the local OS, Flare and SDK checkouts with all tags. This manual command selects the numerically highest 0.x.y-preview.N version with all three tags and both `platform` gitlinks pointing to the tagged SDK commit.

Pages runs `python3 tools/downloads.py` with an authenticated GitHub CLI before publishing. An unavailable API or malformed response stops the refresh before the page is written. Visitors see the last successful deployment.

## Release compatibility

Compare OS and Flare versions, contract revision, device profile, runtime API, package format and protocol on the [FlinT OS page](https://flint.deetech.ru/os.html#compatibility). Select a version or SHA to open the exact commit. The source row covers the main branches. When pins differ, values appear in OS, Flare order.

The table pairs stable GitHub releases with identical full platform submodule SHAs. The generator checks CMake versions against tags and both projects’ requirements against the SDK header. A shared pin establishes a shared contract. Testing verifies whether the pair works together.

Checking the saved snapshot requires Python 3.11+, Git and local repositories with history and tags.

```bash
python3 tools/compatibility.py --checkouts-root ..
python3 tools/compatibility.py --os ../flint_os --flare ../flint_flare --sdk ../Flint-IgniteSDK --refresh
```

The first command checks the table in os.html against commits and tags in tools/compatibility.json offline. The second queries releases through gh and updates both files. Stable tags use X.Y.Z or vX.Y.Z. CI runs both commands before deployment.

### Pinned source previews

The separate preview group in the OS matrix documents the source commits selected in `downloads.html`. Store and Pages check their tags, both product versions, both SDK gitlinks and the shared contract before building. Newer tags have no effect until you update the selection. A missing or moved selected tag stops the build. Hardware compatibility requires separate testing.

To adopt the newest coordinated preview, update both pages offline and review the changes together.

```bash
python3 tools/source_previews.py --checkouts-root ..
python3 tools/compatibility.py --checkouts-root .. --refresh-preview
python3 tools/compatibility.py --checkouts-root ..
git diff -- downloads.html os.html
```

## Quick start

[Ignite Store](https://flint.deetech.ru/store.html) lists seven Spark apps and ten watchfaces. Search, filter and save favourites locally in the browser. Download a `.ignit` and install it manually in Flare. Details show authors from Git history, the manifest publisher, permissions, size, SHA-256 and links to the source and change history.

Notes (`flint.notes`) stores up to four notes of 14 characters each on the watch without encryption. Uninstalling the app erases all notes.

The pinned SDK must include `examples/world-clock`, `examples/device-info` and `examples/notes` to build all 17 packages. The generator builds the validator and simulator in a temporary SDK checkout, checks each package and renders two localized 280 × 240 frames per item. Pages transfers `store.data.js` and `assets/store/` with their notices and verifies the files again before publishing. Generated files stay out of Git.

Place `flint_os`, `flint_flare` and `Flint-IgniteSDK` beside this checkout with full Git history and tags. Install Git, Python 3.11+, Pillow, CMake, Ninja, a C++ compiler and Node.js. Run the following from the website root.

```sh
python3 sync_changelog.py
python3 tools/compatibility.py --checkouts-root ..
python3 tools/guide_index.py --checkouts-root ..
python3 tools/store.py --checkouts-root ..
node tools/check_store.cjs
python3 tools/check_site.py
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [localhost:8080](http://localhost:8080/). The default command uses the snapshots in `changelogs/` and does not require a network connection. Run `python3 sync_changelog.py --fetch` to refresh both snapshots from GitHub.

The generator checks both changelogs before writing files. Each needs a heading such as `## [Unreleased]` or `## [1.0.0] - 2026-01-01`. Links to `docs/…` open in the corresponding product repository.

`tools/check_site.py` checks that the repository root contains `index.html`, `.nojekyll`, the `assets/` directory, at least one `*.css` file and at least one `*.js` file. `CNAME` is optional.

To check DeeTech-Labs file links in HTML, run `python3 tools/check_site.py --checkouts-root ..`. Pass the directory containing the `flint_web`, `flint_os`, `Flint-IgniteSDK` and `flint_flare` checkouts. The script checks local files, including the Russian targets selected by `site.js`. CI runs this check before deployment.

The script checks local HTML and CSS links against the files the workflow copies into `_site/`. Paths are case-sensitive even on Windows. To link to a file under `docs/`, use its full GitHub URL.

Run `python3 -m unittest discover -s tools` to test the generator and link checker. The rendering tests use `node --test tools/test_*.cjs` with Node.js 18 or later. The site runs without Node.js.

## Publishing

[GitHub Actions](../../.github/workflows/pages.yml) deploys the site on pushes to `main`, on a daily schedule or when run manually. Before uploading, the workflow refreshes both changelogs, checks links and assets, and stages the static files.

Choose **GitHub Actions** as the Pages source. [CNAME](../../CNAME) records the `flint.deetech.ru` domain, and GitHub Pages manages its HTTPS certificate.

## Documentation and license

[FlinT OS](https://github.com/DeeTech-Labs/FlinT-OS) · [Flint Flare](https://github.com/DeeTech-Labs/Flint-Flare) · [Flint IgniteSDK](https://github.com/DeeTech-Labs/Flint-IgniteSDK)

Website code: [Apache-2.0](../../LICENSE). [Ecosystem licensing](LICENSING.md) · [Brand policy](TRADEMARKS.md) · [Notices](../../NOTICE) · [Contributors](https://github.com/DeeTech-Labs/FlinT-Web/graphs/contributors).
