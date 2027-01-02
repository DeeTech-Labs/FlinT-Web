# Changelog

All notable changes to FlinT Web are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Try the quick panel, power button, alarm controls and manual time editor in the browser. Time changes stay in the local demo.
- Added Notes to Ignite Store, bringing the Spark catalog to 17 packages. The app page explains the UTF-8 and touch tracking requirements, describes its permissions and warns that notes are stored unencrypted on the watch and erased when the app is uninstalled.
- Try the Spark watch face picker, Apps and factory tools directly in the browser. The demo uses the SDK selected in Downloads, keeps changes in the current tab and supports touch and keyboard input. Back to clock restores the selected face without saving a highlighted candidate.
- Try Essential, Dusk and Mono on the Spark page in Russian or English. The watch shows local time and loads IgniteSDK on demand. Pages checks browser pixels and wake times against the native renderer at the SDK revision in Downloads.
- Added local search for Russian and English IgniteSDK guides on the developer portal. Results link directly to matching sections or Markdown source lines at the SDK commit selected in Downloads.
- Added a separate source preview group to the OS compatibility matrix. Pages and Ignite Store use the three commits pinned in Downloads until maintainers explicitly select another preview.
- Added Device Info to Ignite Store. The app shows the device model, screen resolution, build ID and power mode. The catalog now includes 16 packages. Store checks both touch tracking and preference change support for Device Info and explains how to update FlinT OS when the watch lacks support for language or power mode changes.
- Added FlinT OS update guidance for apps that require touch bounds. Ignite Store now checks package capability masks during generation and transfer.
- Added World Clock to Ignite Store. Spark users can compare local time with up to three saved UTC offsets. The app page explains how to retain offsets during updates. The catalog now includes 15 packages.
- Added Ignite Store with 14 Spark packages built from matching preview tags. Browse localized screenshots, search apps and watchfaces, save favourites locally and download checked packages for manual installation in Flare.

- Added coordinated OS, Flare and SDK source preview tags to Downloads, selected from local Git history by their shared SDK revision.
- Added an English and Russian download centre with product filters, stable and preview releases, build guides and Lua examples. Pages refreshes the list from GitHub and directs firmware users to the release details for board checks.
- Added a bilingual release matrix on the OS page with exact IgniteSDK pins, contract versions and device profiles. Pages checks the saved matrix and refreshes it from GitHub before deployment.

- Added offline validation of English and Russian documentation links against local ecosystem checkouts before deployment.
- Russian and English navigation, product guides and links to localised documentation.
- An interactive Spark concept with two clock faces and a simulated PC monitor.
- An Ignite developer page with a route from a starter project to installation.

### Changed

- Explain when World Clock v4 asks users to check the time and how to retain saved offsets during an update. Store keeps the version and firmware requirement tied to the selected package.
- Point Downloads and the OS matrix to Spark 0.4.0-preview.1. The guide index, Store packages and browser watch faces use the same SDK revision as the firmware and Flare.
- Linked Developers and Downloads throughout the site. The Ignite guide now covers Linux SDK setup, `ignite doctor`, bilingual watchface previews, sensor permissions and publication.
- Updated the Spark hardware and setup guides for the touchscreen, current memory configuration and `flint_spark` support in Flare.
- Redesigned the product pages and both release histories for desktop and mobile.
- Replaced continuous canvas animation and remote font requests with local SVG artwork and reduced-motion-aware transitions.

### Fixed

- The Spark demo now announces the watch face candidate, position, selection and result in English and Russian. Tab and Enter operate the picker buttons without moving the canvas cursor.
- Spark now converts and paints one canvas image per grouped pointer event while still delivering every intermediate movement to Core, including excursions that cancel a tap.

- Spark preview now measures holds and countdowns with a monotonic clock. Correcting the browser clock keeps short taps from opening the chooser and preserves the timer deadline.
- Keep the keyboard focus outline clear of highlighted text below each documentation search result.
- Keep the package version and close button visible without covering the Store description or installation steps while scrolling.

- Closing Ignite Store cards with × or Escape now restores the catalog history entry. One Back returns to the previous page after browsing multiple packages.
- Renamed the USB and Bluetooth section on the OS page in both languages to distinguish it from the Events calendar on Spark.
- Fixed direct links to filtered products and their headings in Downloads, including percent-encoded fragments.
- Corrected the English and Russian Flare setup steps for USB and Bluetooth, installing and viewing simulator apps, assigning a watchface and testing temperature access. Fixed the Russian GitHub link label.
- Support release tags with path segments in Downloads and reject invalid asset sizes or states before updating the page.
- Switch documentation links in both product changelogs with the site language while preserving release URLs.
- Corrected the Russian and English descriptions of FlinT Spark as a smartwatch on the home and hardware pages, including search metadata.
- Detect missing GitHub Pages inputs before staging, even when no page links to them.
- Check local HTML and CSS links against the exact paths staged for GitHub Pages, including filename case on Windows. Link, ID and anchor checks stay active under `python -O`.
- Open relative documentation links in the correct product repository and keep Markdown examples inside code spans literal.
- Reject changelogs without a supported release heading before replacing either product snapshot. Offline generation now leaves both Markdown sources untouched.
- Corrected the Spark board and build guidance for ESP32-S3, and replaced obsolete pin assignments and documentation links with maintained guides.
