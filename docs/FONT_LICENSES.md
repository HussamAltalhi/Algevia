# Font Licenses

All bundled fonts are SIL OFL 1.1 via Fontsource npm packages (each ships the license text). Full table and obligations: `reports/font-license-report.md`. Notices published with the site: `public/THIRD_PARTY_NOTICES.txt`.
Before adding a font: confirm `license` = OFL-1.1/Apache-2.0 in the package, Arabic glyph coverage (for Arabic fonts), add its subset CSS paths to the glob in `fonts.ts`, and (for PDF use) the WOFF path to `src/pdf/workbook.ts`.
