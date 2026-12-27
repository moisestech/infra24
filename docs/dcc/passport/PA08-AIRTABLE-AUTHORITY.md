# PA08 Airtable authority reconciliation

Date: 2026-12-26  
Status: read-only inspection. No live env change, import, or record write.

## Observed bases

| Base | ID | Token visibility | Role |
| --- | --- | --- | --- |
| DCC CRM | `appWj8TFiOqUyQUfM` | readable, permission `create` | Live People and Network Prospects. All nine cohort People locators and three Prospect locators resolved here. |
| DCC OS | `appWoYBRdklcz2RJH` | 403 / not in token base list | Documented staff-product default in code and older docs. Not readable with the current local PAT. |
| INFRA24 CRM | `appYhQ7Hs6s5tFnZB` | readable | Separate base with Institutions, People, Opportunities, Interactions. Live DCC People record IDs are not on this People table. |

## Application consumers

- Live CRM ID is already coded as `DCC_CRM_LIVE_BASE_ID` in `lib/dcc/os-config.ts` and used by fabrication live jobs.
- `.env.local` sets `AIRTABLE_BASE_ID_DCC_CRM=appWj8TFiOqUyQUfM`.
- `getDccOsConnection()` still defaults to `appWoYBRdklcz2RJH` unless env overrides it.
- Signup, Network Builder and CRM graph routes consume `AIRTABLE_DCC_CRM_BASE_ID`.
- Older docs and `.env.example` previously labeled the OS base as DCC CRM.

## Git history

- `appWoYBRdklcz2RJH` entered through DCC network signup / dual Airtable work.
- `appWj8TFiOqUyQUfM` entered later when staff and network pages started reading live DCC CRM (`638a2be4`, 2026-09-26).

## Decision

Do not collapse every Airtable integration onto one base.

- Canonical live DCC People / Prospects authority: `appWj8TFiOqUyQUfM`.
- Documented DCC OS default remains `appWoYBRdklcz2RJH` until a readable inspection proves otherwise.
- INFRA24 CRM `appYhQ7Hs6s5tFnZB` is a separate base.

Minimal local correction: `.env.example` and dual-base docs now name both functions. Live environment variables were not changed.

Founder intervention if DCC OS inspection is required: grant the current PAT read access to `appWoYBRdklcz2RJH`, or confirm that base is retired.
