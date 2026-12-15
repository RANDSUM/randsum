---
'@randsum/discord': minor
---

`verifyDiscordRequest` (and so `createWorker`) now refuses a request whose signed timestamp is more than five minutes from the clock, so a captured interaction can't be replayed later. It exports `SIGNATURE_HEADER`, `TIMESTAMP_HEADER` and `TIMESTAMP_WINDOW_SECONDS`, and takes an optional `now` for tests.
