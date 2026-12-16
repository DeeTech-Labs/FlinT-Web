<p align="center">
  <img src="../../.github/assets/readme-hero.en.svg" alt="FlinT Web — Your entry point to the FlinT ecosystem." width="1280"/>
</p>

<p align="center">
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-ff873e?style=flat-square&amp;labelColor=20242a" alt="Apache--2.0"/></a>
  <img src="https://img.shields.io/badge/status-website-c4b7aa?style=flat-square&amp;labelColor=20242a" alt="website"/>
  <img src="https://img.shields.io/badge/stack-HTML_%C2%B7_CSS_%C2%B7_JS-c4b7aa?style=flat-square&amp;labelColor=20242a" alt="ECOSYSTEM / WEB"/>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> &nbsp; · &nbsp; <a href="#documentation">Documentation</a> &nbsp; · &nbsp; <a href="#license">License</a> &nbsp; · &nbsp; <a href="#contributors">Contributors</a>
</p>

<p align="center">
  <a href="../../README.md">Русская версия</a> &nbsp; / &nbsp;
  <a href="https://flint.deetech.ru/">Website</a> &nbsp; / &nbsp;
  <a href="https://github.com/DeeTech-Labs">DeeTech Labs</a>
</p>

---

The shared website for **FlinT Spark**, **FlinT OS** and **Flint Flare**, by DeeTech Labs.
Originally extracted from the FlinT OS repository.
The firmware and companion remain in their own repositories.

## Pages

- `index.html` — interactive Spark concept and ecosystem overview
- `spark.html` — device and hardware documentation
- `os.html` — firmware and developer overview
- `flare.html` — companion, supported features and availability
- `ignite.html` — creating Ignite faces and applications
- `changelog.html` / `flare-changelog.html` — product release histories

## Quick start

```sh
python3 sync_changelog.py
python3 tools/check_site.py
python3 -m http.server 8080
```

Open http://localhost:8080. No build tools or third-party packages are required.

The browser language selects English or Russian; the header switch saves a local preference.
Changelogs stay in the source language. Without JavaScript, the English pages, screen
controls, layer diagrams and direct GitHub changelog links still work. The clock uses
browser time. PC readings are illustrative; the website never connects to a device.

## Release histories

`changelogs/` contains snapshots from the product repositories; run
`python3 sync_changelog.py --fetch` to refresh them from their `main` branches.
Without `--fetch`, generation works offline. The deployment refreshes both
changelogs on each push, manual run and daily schedule. Product repositories
remain the source of truth; their code is not copied into this repository.

## Hosting

`.github/workflows/pages.yml` deploys only the public HTML/CSS/JS and assets to
GitHub Pages. Select **GitHub Actions** as the Pages source.
`CNAME` preserves `flint.deetech.ru`; the domain must belong to this repository's
Pages configuration before domain deployment. Existing DNS should point to
`deetech-labs.github.io`. HTTPS certificate issuance is managed by GitHub.

## License

Apache-2.0. Original FlinT OS site © 2026 DeeTech Labs. Brand rights are separate; see [brand policy](TRADEMARKS.md).



## Documentation

[Guides and licensing](LICENSING.md).

## Contributors

Thank you to everyone who contributes code, tests, bug reports, documentation and translations to **FlinT Web**.

<a href="https://github.com/DeeTech-Labs/FlinT-Web/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=DeeTech-Labs/FlinT-Web" alt="Contributors to FlinT Web"/>
</a>

<p><sub>FlinT Web · Part of the FlinT ecosystem · Developed by DeeTech Labs</sub></p>
