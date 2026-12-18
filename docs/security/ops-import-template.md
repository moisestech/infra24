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

`sourceKey` is the stable id for that response. A second import of the same key inserts nothing. `weekday` is 0 for Sunday through 6 for Saturday and describes a recurring weekly window. `startsAt` and `endsAt` are the custom interval for that row; they are not a published shift. `startsOn` and `endsOn` are inclusive unavailable dates. `state` is `unknown`, `tentative`, `confirmed`, or `unavailable`. Do not include a reason for an absence, and do not include medical information.

Use a separate `sourceKey` for a December pattern and a January pattern. A holiday is an exception range on the recurring row, not a second account. Specific dates use `onDate`. Tentative and unknown hours stay in `state` and are not treated as a published shift.

Omit `identity`, or set it to a pending staff label, when the person has not signed in yet. Those rows stay unresolved until a coordinator registers that label. The preview lists them and the confirm step writes nothing for them. Do not create a placeholder Clerk user so the row can import.

This file is availability only when every row omits `kind` or sets `kind` to `availability`. Scheduled shifts, room assignments, and completed hours are separate records created in the workspace after a coordinator reviews the preview. More than one person may be assigned to different rooms at the same time. The import does not fetch a remote register.

A historical file may also include `session`, `attendance`, and `hours` rows. Preview writes nothing. Confirm writes only on the disposable loopback database. An unknown identity or room is reported and is not given an invented id. A missing attendance count stays null. A later `final` row with the same `lineage` replaces the interim tally in the published total. Actual hours stay separate from approved payable hours and from the scheduled interval.

```json
{
  "provenance": "local-historical.json",
  "rows": [
    {
      "kind": "session",
      "sourceKey": "session-digital-1",
      "identity": "fellow-one",
      "room": "Digital Room",
      "startsAt": "2026-12-18T16:00:00Z",
      "endsAt": "2026-12-18T20:00:00Z",
      "actualStartsAt": "2026-12-18T16:10:00Z",
      "actualEndsAt": "2026-12-18T19:40:00Z"
    },
    {
      "kind": "attendance",
      "sourceKey": "count-digital-interim",
      "lineage": "count-digital",
      "room": "Digital Room",
      "startsAt": "2026-12-18T16:00:00Z",
      "endsAt": "2026-12-18T20:00:00Z",
      "status": "interim",
      "basis": "shift",
      "entries": 4
    },
    {
      "kind": "attendance",
      "sourceKey": "count-digital-final",
      "lineage": "count-digital",
      "room": "Digital Room",
      "startsAt": "2026-12-18T16:00:00Z",
      "endsAt": "2026-12-18T20:00:00Z",
      "status": "final",
      "basis": "shift",
      "entries": 3
    },
    {
      "kind": "attendance",
      "sourceKey": "count-gallery",
      "lineage": "count-gallery",
      "room": "Gallery",
      "startsAt": "2026-11-02T16:00:00Z",
      "endsAt": "2026-11-02T20:00:00Z",
      "status": "final",
      "basis": "unknown",
      "entries": null
    },
    {
      "kind": "hours",
      "sourceKey": "hours-digital-1",
      "identity": "fellow-one",
      "activity": "shift",
      "startedAt": "2026-12-18T16:10:00Z",
      "endedAt": "2026-12-18T19:40:00Z"
    }
  ]
}
```
