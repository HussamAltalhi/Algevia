# Open-Source Policy

- Use open-source components with permissive licenses (MIT, ISC, BSD, Apache-2.0, 0BSD) for code and SIL OFL 1.1 for fonts. Copyleft (MPL-2.0 Hypothesis) only in local development tooling.
- No paid APIs, subscriptions or proprietary runtime dependencies. Windows and the owner's environment are exempt.
- Every dependency is inventoried (`reports/dependency-license-report.md`, generated from the installed tree; SBOM `reports/sbom.cyclonedx.json`). The license check is meant to fail on licenses outside the allow-list; today it only lists them (R-012, 0 listed on 2026-12-01).
- Preserve notices: `THIRD_PARTY_NOTICES.md` (also published as `THIRD_PARTY_NOTICES.txt` with the site).
- Using open-source dependencies does not license or publish the owner's own code; no license file for Algevia's code has been chosen (owner decision).
- Review licenses before distributing fonts, books, dictionaries or datasets. Datasets and dictionaries are project-original.
