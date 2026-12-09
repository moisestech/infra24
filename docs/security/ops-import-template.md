# Private availability import

Use this shape for a local JSON file. The workspace reads the file in the browser, previews it, and writes only after confirmation. It does not fetch Google Drive or any other URL.

Keep the real institutional register outside git. Replace the synthetic identities below with the institution's own member ids only on the machine that performs the import.

```json
{
  "provenance": "local-register.json",
  "rows": [
    { "sourceKey": "weekday-mon", "identity": "fellow-one", "weekday": 1, "startsAt": "11:00", "endsAt": "15:00", "state": "confirmed" },
    { "sourceKey": "date-specific", "identity": "fellow-two", "onDate": "2026-12-20", "state": "tentative" },
    { "sourceKey": "unknown-hours", "identity": "fellow-one", "onDate": "2026-01-03", "state": "unknown" },
    { "sourceKey": "holiday-away", "identity": "fellow-one", "weekday": 6, "state": "confirmed", "startsOn": "2026-12-24", "endsOn": "2026-12-26" }
  ]
}
```

`identity` must already be an active member of the institution. `sourceKey` is the stable id for that response. A second import of the same key inserts nothing. `weekday` is 0 for Sunday through 6 for Saturday. Leave the times empty when the hours are unknown. `startsOn` and `endsOn` are inclusive unavailable dates. `state` is `unknown`, `tentative`, `confirmed`, or `unavailable`.
