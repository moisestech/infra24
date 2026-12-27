# PA07 seed preparation after PA07M research

Date: 2026-12-26  
Status: **local documentation only**. Not an import, account list, consent record, public directory, or invitation list.

PA07M.1 founder-confirmed identity corrections are applied here. Restricted CRM locators, portfolios, and record IDs live only in the gitignored operational packet `.data/pa08-cohort-locators.md`. This file does not create, merge, or update Airtable People or Prospect records.

## Authority

- Operational People and Prospects stay in DCC CRM.
- PA07M observed CRM base: `appWj8TFiOqUyQUfM`.
- `.env.example` now distinguishes live DCC CRM `appWj8TFiOqUyQUfM` from documented DCC OS `appWoYBRdklcz2RJH`. Live env was not changed. See `docs/dcc/passport/PA08-AIRTABLE-AUTHORITY.md`.
- Passport identity remains one Person binding on `(clerk_instance, clerk_user_id)`.
- `org_memberships` is not Person identity.
- Founder-confirmed identity is not Passport enrollment, consent, membership, or publication authority.
- Research-derived interests are staging notes. Member-declared interests stay empty until the person confirms them in Passport after consent.

## Final cohort

Nine People records and one prospect-only candidate.

| Order | Cohort ID | Display name | Identity | Passport status |
| --- | --- | --- | --- | --- |
| 1 | fabiola-larios | Fabiola Larios | founder-confirmed | editorial preview; invitation unauthorized |
| 2 | angelo-caruso | Angelo Caruso | founder-confirmed | editorial preview; invitation unauthorized |
| 3 | dimitry-chamy | Dimitry Chamy | founder-confirmed | named, unverified |
| 4 | adriennerose-gionta | AdrienneRose Gionta | founder-confirmed | named, unverified |
| 5 | valentina-echeverry | Valentina Echeverry | founder-confirmed | named, unverified |
| 6 | katie-burge | Katie Burge | founder-confirmed | named, unverified |
| 7 | josh-eisenberg | Josh Eisenberg / MyFi | founder-confirmed | named, unverified |
| 8 | alian-rives | Alián Rives | founder-confirmed | named, unverified |
| 9 | augusto-esquivel | Augusto Esquivel | founder-confirmed | named, unverified |
| 10 | elise-lopez | Elise Lopez | founder-confirmed | named, unverified; prospect-only |

## Retired provisional names

- Adrian Roche was an incorrect provisional reference. The founder-confirmed identity is Adrienne Rose Gionta, recorded in CRM as AdrienneRose Gionta.
- Batche was an incorrect provisional reference. The founder-confirmed identity is Batship — Valentina Echeverry.

Do not keep those provisional names as cohort identities. Do not create duplicate People or Prospect records.

## Research-derived practice notes

These notes are not member-declared interests and are not public profile copy.

- Alián Rives: emphasize data visualization, critical media, computational archives and institutional critique. Staging recommendations: `sfpc`, `rhizome-artbase`, `eai-collection`.
- Josh Eisenberg: recorded practice includes electronic music and video instrument development. Staging recommendations: `ableton-learning-music`, `supercollider-tutorials`, `touchdesigner-learn`.
- Augusto Esquivel: existing correspondence includes fabrication, Moonlighter workshops and jewelry prototype work. Staging recommendations: `prusa-first-print`, `fabacademy-docs`, `dcc-workshops`.
- Valentina Echeverry: CRM specialties include 3D modeling, animation, games, XR and workshops. Staging recommendations: `blender-manual-intro`, `godot-getting-started`, `aframe-intro`.
- AdrienneRose Gionta: CRM practice includes avatars, games and new-media art. Staging recommendations: `godot-getting-started`, `eai-collection`, `zkm-collection`.
- Katie Burge: no research-derived practice assignment.

## Issue pointers

Reuse existing issues only: #80 identity reconciliation, #100 People/Atlas consent projection, #41 resource index, #48 introductions, #75 Passport MVP. Do not comment, close, or mutate them from this packet.

## PKG reconciliation

Correct repository: `moisestech/pkg-dcc-ai24-moisesgpt`.  
Existing note: `architecture/passport-collisions.md`.  
Observed blob SHA on `main`: `16df991df1841e1e43e9ceb8f646a3bbda553bf3`.

Preserve that note's identity, consent, membership, authority and introduction boundaries. Local PKG clone updates stay uncommitted. Restricted CRM locators stay out of Foam.

## Authorization bounds

No production data import, public profile, external send, invitation, hosted SQL, CRM write, or Passport engineering expansion.
