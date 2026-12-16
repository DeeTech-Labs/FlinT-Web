<p align="center">
  <img src="../../.github/assets/readme-hero.en.svg" width="1000" alt="FlinT Web: the FlinT ecosystem website">
</p>

<p align="center">
  <a href="https://flint.deetech.ru/"><strong>Visit the website</strong></a> ·
  <a href="../../README.md">Русский</a> ·
  <a href="https://github.com/DeeTech-Labs">DeeTech Labs</a>
</p>

# FlinT Web

The public website for FlinT Spark, FlinT OS, Flint Flare and Ignite. It uses static HTML, CSS and JavaScript with no bundler or third-party packages.

## Pages

Try the example Spark screens on the [home page](https://flint.deetech.ru/). The clock uses browser time and the CPU/RAM readings are simulated; the website never connects to the device. The interface is available in English and Russian. Changelogs stay in their source language.

| Section | What to find there |
| --- | --- |
| [FlinT Spark](https://flint.deetech.ru/spark.html) | Hardware, display and first connection. |
| [FlinT OS](https://flint.deetech.ru/os.html) | Spark firmware and build guide. |
| [Flint Flare](https://flint.deetech.ru/flare.html) | Desktop companion and simulator. |
| [Ignite](https://flint.deetech.ru/ignite.html) | Build .ignit packages for clock faces, themes and apps. |
| [FlinT OS](https://flint.deetech.ru/changelog.html) / [Flare](https://flint.deetech.ru/flare-changelog.html) | Release histories. |

## Quick start

From the repository root, run these commands with Python 3.9 or later:

```sh
python3 sync_changelog.py
python3 tools/check_site.py
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [localhost:8080](http://localhost:8080/). The default command uses the snapshots in `changelogs/` and does not require a network connection. Run `python3 sync_changelog.py --fetch` to refresh both snapshots from GitHub.

## Publishing

[GitHub Actions](../../.github/workflows/pages.yml) deploys the site on pushes to `main`, on a daily schedule or when run manually. Before uploading, the workflow refreshes both changelogs, checks links and assets, and stages the static files.

Choose **GitHub Actions** as the Pages source. [CNAME](../../CNAME) records the `flint.deetech.ru` domain, and GitHub Pages manages its HTTPS certificate.

## Documentation and license

[FlinT OS](https://github.com/DeeTech-Labs/FlinT-OS) · [Flint Flare](https://github.com/DeeTech-Labs/Flint-Flare) · [Flint IgniteSDK](https://github.com/DeeTech-Labs/Flint-IgniteSDK)

Website code: [Apache-2.0](../../LICENSE). [Ecosystem licensing](LICENSING.md) · [Brand policy](TRADEMARKS.md) · [Notices](../../NOTICE) · [Contributors](https://github.com/DeeTech-Labs/FlinT-Web/graphs/contributors).
