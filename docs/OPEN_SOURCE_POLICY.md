# Open-Source Policy

- Use open-source components with permissive licenses (MIT, ISC, BSD, Apache-2.0, 0BSD) for code and SIL OFL 1.1 for fonts. Copyleft (MPL-2.0 Hypothesis) only in local development tooling.
- No paid APIs, subscriptions or proprietary runtime dependencies. Windows and the owner's environment are exempt.
- Every dependency is inventoried (`reports/dependency-license-report.md`, generated from the installed tree; SBOM `reports/sbom.cyclonedx.json`). The license check (`node scripts/license-report.mjs`, in CI and the regression gate) fails on any runtime or development package whose license is outside the allow-list or missing, naming each one (R-012). A reviewed license is accepted by adding its expression to the allow-list in that script and here.
- Preserve notices: `THIRD_PARTY_NOTICES.md` (also published as `THIRD_PARTY_NOTICES.txt` with the site).
- Using open-source dependencies does not license or publish the owner's own code; no license file for Algevia's code has been chosen (owner decision).
- Review licenses before distributing fonts, books, dictionaries or datasets. Datasets and dictionaries are project-original.
