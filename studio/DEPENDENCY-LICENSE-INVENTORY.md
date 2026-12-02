# Studio dependency and license inventory — Phase 1

Inventory is based on the isolated `studio/package-lock.json` lockfile at the Phase 1 baseline. It records declared package metadata, not legal advice or a substitute for shipping upstream notices. Re-run the inventory after every dependency or version change.

## Direct dependencies

| Package | Version | Use | Lockfile license | Review note |
|---|---:|---|---|---|
| `react` | 19.3.1 | UI runtime | MIT | Include upstream notice in distribution bundle. |
| `react-dom` | 19.3.1 | DOM renderer | MIT | Include upstream notice in distribution bundle. |
| `mediabunny` | 1.66.5 | Current spike media encode/mux adapter | MPL-2.0 | Weak copyleft is file-level; review whether modified MPL-covered files are distributed and satisfy MPL source/notice obligations. Keep the dependency isolated behind engine adapters; do not copy source code into other modules without a separate license review. Validate exact upstream package LICENSE and source-offer/notices before public distribution. |

## Direct development dependencies

| Package | Version | Use | Lockfile license |
|---|---:|---|---|
| `@types/react` | 19.3.3 | Type declarations | MIT |
| `@types/react-dom` | 19.3.0 | Type declarations | MIT |
| `@vitejs/plugin-react` | 6.3.0 | Vite React integration | MIT |
| `typescript` | 5.9.3 | Type checking/transpilation | Apache-2.0 |
| `vite` | 8.4.0 | Isolated Studio build/dev server | MIT |
| `vitest` | 5.1.2 | Unit tests | MIT |

## Lockfile-wide summary

The lockfile contains 73 package records with license metadata: 55 MIT, 13 MPL-2.0, 3 Apache-2.0, 1 ISC, and 1 BSD-3-Clause. The MPL-2.0 entries are `mediabunny@1.66.5` and `lightningcss@1.33.0` plus its 11 platform-specific optional packages. `picocolors@1.1.1` is ISC and `source-map-js@1.3.0` is BSD-3-Clause. This summary is generated from the lockfile's `license` fields; missing upstream notice text has not been independently adjudicated.

## Current design implications and open review items

- Phase 1 adds no package dependency; schemas and interfaces use TypeScript and built-in browser types.
- Current lockfile reports Mediabunny as MPL-2.0, not MIT. Confirm the exact published package's LICENSE, file-level coverage, bundled distribution behavior, and required notices before a release. The package and its platform-specific dependency metadata are kept isolated from FrameCraft's production app.
- `lightningcss` is build tooling in this lockfile; its MPL coverage is not assumed to apply to Studio source, but redistributable bundles/notices still need review.
- No music, sound-effect, sticker, font, or other media asset is bundled by this Phase 1 change. Every future asset needs a manifest entry stating source, license, attribution, commercial-use and redistribution rights, territory/term, and any modifications.
- Browser codecs and Web APIs do not remove codec patent/royalty considerations. Legal review of intended distribution territories and selected codec profiles remains a pre-release gate.
- The upstream FreeCut repository was not copied or added as a dependency in this phase; its license does not grant rights for separately bundled assets or dependencies.
- Reconcile license files and NOTICE obligations for the complete production bundle with an automated SBOM/license scan before any public distribution.
