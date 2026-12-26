# Changelog

All notable changes to FlinT Web are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Russian and English navigation, product guides and links to localised documentation.
- An interactive Spark concept with two clock faces and a simulated PC monitor.
- An Ignite developer page with a route from a starter project to installation.

### Changed

- Redesigned the product pages and both release histories for desktop and mobile.
- Replaced continuous canvas animation and remote font requests with local SVG artwork and reduced-motion-aware transitions.

### Fixed

- Open relative documentation links in the correct product repository and keep Markdown examples inside code spans literal.
- Reject changelogs without a supported release heading before replacing either product snapshot. Offline generation now leaves both Markdown sources untouched.
- Corrected the Spark board and build guidance for ESP32-S3, and replaced obsolete pin assignments and documentation links with maintained guides.
