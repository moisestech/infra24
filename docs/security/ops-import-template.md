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

`sourceKey` is the stable id for that response. A second import of the same key inserts nothing. `weekday` is 0 for Sunday through 6 for Saturday. Leave the times empty when the hours are unknown. `startsOn` and `endsOn` are inclusive unavailable dates. `state` is `unknown`, `tentative`, `confirmed`, or `unavailable`.

Use a separate `sourceKey` for a December pattern and a January pattern. A holiday is an exception range on the recurring row, not a second account. Specific dates use `onDate`. Tentative and unknown hours stay in `state` and are not treated as a published shift.

Omit `identity`, or set it to a label that is not an active member id, when the person has not signed in yet. Those rows stay unresolved. The preview lists them and the confirm step writes nothing for them. Do not create a placeholder Clerk user so the row can import.

This file is availability only. Scheduled shifts, room assignments, and completed hours are separate records created in the workspace after a coordinator reviews the preview. More than one person may be assigned to different rooms at the same time. The import does not fetch a remote register.
