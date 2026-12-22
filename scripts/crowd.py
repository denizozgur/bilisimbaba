"""Many players at once against a running site.

    uv run python scripts/crowd.py http://localhost:8020 6 2    # players, messages each
"""
import json
import random
import sys
import threading
import time

import httpx

base, players, rounds = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
TEXT = {"tr": "Evet, ben yaptım. Dün akşam gidip düzelttim ve özür diledim.",
        "en": "Yes, that was me. I went and fixed it last night and said sorry."}
first_number = random.randrange(10**11, 10**12)  # one game per number, so every run needs new ones
waits, first, problems, ahead = [], [], [], []


def play(i):
    lang = "tr" if i % 2 else "en"
    try:
        c = httpx.Client(base_url=base, timeout=300)
        c.get("/")
        h = {"X-CSRFToken": c.cookies["csrftoken"]}
        g = c.post("/api/games", json={"lang": lang, "name": f"Test {i}", "student_number": f"{first_number + i}"}, headers=h).json()
        for n in range(rounds):
            t, seen, last = time.time(), False, None
            with c.stream("POST", f"/api/games/{g['id']}/say", json={"text": f"{TEXT[lang]} ({n + 1})"}, headers=h) as r:
                for line in r.iter_lines():
                    last = json.loads(line)
                    if last["type"] == "queued":
                        ahead.append(last["ahead"])
                    if last["type"] == "token" and not seen:
                        seen = True
                        first.append(time.time() - t)
            waits.append(time.time() - t)
            s = last["state"]
            if last["type"] != "done" or s["turns_left"] != s["turns_total"] - n - 1:
                problems.append((i, n, last["type"]))
            if s["seconds_left"] < s["seconds_total"] - 5:
                problems.append((i, n, f"clock ran while waiting: {s['seconds_left']}"))
    except Exception as e:
        problems.append((i, repr(e)))


start = time.time()
threads = [threading.Thread(target=play, args=(i,)) for i in range(players)]
[t.start() for t in threads]
[t.join() for t in threads]
print(f"{players} players, {len(waits)} answers in {time.time() - start:.0f}s, longest queue {max(ahead, default=0)}")
print(f"wait for his first word: typical {sorted(first)[len(first) // 2]:.0f}s, longest {max(first):.0f}s")
print("problems:", problems or "none")
