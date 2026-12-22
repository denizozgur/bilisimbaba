# API contract

Same origin, JSON. POSTs need the `X-CSRFToken` header (the page template exposes `{{ csrf_token }}`).
Every text shown to the player that comes from the server is plain text: insert it with `textContent`.

## `GET /api/config`
```json
{"club": {"name": "...", "tagline": {"tr": "...", "en": "..."}},
 "turns": 8, "seconds": 420, "max_chars": 500, "stand_in": false}
```
`stand_in` is true when no real model is connected (development).

## `POST /api/games`  body `{"lang": "tr"|"en", "name": "required, max 40", "student_number": "required, 5-15 digits"}`
Returns a **state** (201). The clock starts here.
Errors: `name_required` 400, `number_invalid` 400. The student number is never sent back; only the admin shows it.

## `GET /api/games/<id>`
Returns the current **state**. Use after a reload, when the clock hits zero, or to poll while `busy`.

## State
```json
{"id": "uuid", "lang": "tr", "name": "Ece",
 "status": "playing",            // playing | won | lost_turns | lost_time
 "trust": 10,                    // 0..100, how far the door is open. 100 = won
 "mood": "stern",                // stern | suspicious | softening | angry | happy | sad
 "turns_total": 8, "turns_left": 8,
 "seconds_total": 420, "seconds_left": 351.2,
 "clock_running": true,          // false while Noel Baba is queued/thinking/talking, and when over
 "busy": false,
 "case": {"title": {"tr": "...", "en": "..."}, "charge": {"tr": "...", "en": "..."}},
 "messages": [{"role": "noel"|"player", "text": "..."}],   // first one is Noel's opening line
 "gift": null}                   // when won: {"title": {tr,en}, "note": {tr,en}, "code": "NOEL-7K3F9Q"}
```

## `POST /api/games/<id>/say`  body `{"text": "..."}`
Streams `application/x-ndjson`, one JSON object per line, in this order:

| event | meaning |
|---|---|
| `{"type":"queued","ahead":2}` | other players are ahead; repeats as the number falls. May be absent |
| `{"type":"thinking"}` | Noel Baba is reading this message |
| `{"type":"verdict","trust":24,"delta":14,"mood":"softening"}` | move the door now, before he speaks |
| `{"type":"token","text":"Hmm"}` | append to his reply; many of these |
| `{"type":"done","state":{...}}` | final state, replaces local state |
| `{"type":"error","code":"model_down","state":{...}}` | the turn was given back; keep the player's text so they can resend |

The clock is paused from the moment `say` is accepted until `done`/`error`.
If the connection drops the server still finishes the turn: poll `GET /api/games/<id>` until `busy` is false.

Rejections before streaming are JSON `{"error": code, "state": {...}|null}`:
`empty` 400, `too_long` 400, `busy` 409, `over` 409, `not_found` 404.

## `GET /api/ranking?game=<optional id>`
```json
{"entries": [{"rank": 1, "name": "Ece", "won": true, "trust": 100, "messages": 6, "seconds": 143}],
 "total": 37, "you": null}
```
Finished games, best game per student number, top 20. Winners first, then higher trust, fewer
messages, less time used. `you` is the entry for that game's student, even outside the top 20.
