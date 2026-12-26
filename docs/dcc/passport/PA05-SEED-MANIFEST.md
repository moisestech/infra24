# PA05 private staging seed manifest

Status: **local candidate only**. This is not an import, account list, consent record or public directory.

Do not create accounts, publish profiles, import private contact information or start introductions from this file.

## Cohort

| ID | Display name | Identity | Role | Notes |
|---|---|---|---|---|
| fabiola-larios | Fabiola Larios | editorial preview | internal reviewer | First reviewer after consent |
| angelo-caruso | Angelo Caruso | editorial preview | internal reviewer | First reviewer after consent |
| dimitry-chamy | Dimitry Chamy | named, unverified | prospective tester | Interests provisional |
| adrian-roche | Adrian Roche | named, unverified | prospective tester | Portfolio unverified |
| batche | Batche | unresolved | prospective tester | Verify full identity first |
| katie | Katie | unresolved | prospective tester | Verify full identity first |
| josh-eisenberg | Josh Eisenberg / MyFi | named, unverified | prospective tester | Alias recorded |
| alian-rives | Alián Rives | named, unverified | prospective tester | Interests provisional |
| augusto | Augusto | unresolved | prospective tester | Verify full identity first |
| elise-lopez | Elise Lopez | named, unverified | prospective tester | Interests provisional |

Moises Sanabria remains the founder testing account outside the ten-person cohort.

## Resources

Thirty-six candidate resources live in `lib/dcc/passport/resources.ts`. Each record has a stable ID, URL, title, publisher, description, interests, specializations, difficulty, type, access, provenance and license note. Verification status remains `candidate-unverified` until each URL is rechecked.

Canonical machine-readable cohort rows: `lib/dcc/passport/seed-manifest.ts`.
