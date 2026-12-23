"""The rules. The model only grades a message; points, winning and losing are decided here."""
import random
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from .content import CASES, RULES
from .models import Game, Message

WIN_AT = 100
MAX_GAIN = 15  # so even perfect play needs six of the eight messages


def points(v):
    """Turn a verdict into trust gained or lost."""
    if v["trick"]:
        return -12
    if v["rude"]:
        return -10
    gain = 2 * v["concrete"] + 2 * v["honest"] + (3 if v["answers"] else 0)
    if v["repeat"]:
        return min(gain, 2)
    if v["concrete"] == 0 and v["honest"] <= 1:
        return -3
    return min(gain, MAX_GAIN)


def mood_for(trust, verdict):
    if verdict["trick"] or verdict["rude"]:
        return "angry"
    if trust >= WIN_AT:
        return "happy"
    if trust >= 60:
        return "softening"
    return "suspicious" if trust >= 25 else "stern"


def _fresh(lang, name):
    case = random.choice(list(CASES.values()))
    return case, dict(
        lang=lang, name=name, case_key=case["key"], trust=RULES["start_trust"],
        turns_total=RULES["turns"], turns_left=RULES["turns"],
        seconds_total=RULES["seconds"], seconds_left=RULES["seconds"],
        clock_started=timezone.now(),
    )


def start(lang, name, student_number):
    """This student's one game, and whether it is new."""
    case, fields = _fresh(lang, name)
    with transaction.atomic():
        game, created = Game.objects.get_or_create(student_number=student_number, defaults=fields)
        if created:
            Message.objects.create(game=game, role="noel", text=case["opening"][lang])
    return game, created


def start_demo(lang):
    """A game for showing how it works: no student, no ranking, as many as you like."""
    case, fields = _fresh(lang, "Demo")
    with transaction.atomic():
        game = Game.objects.create(demo=True, **fields)
        Message.objects.create(game=game, role="noel", text=case["opening"][lang])
    return game


def seconds_left(game):
    left = game.seconds_left
    if game.clock_started:
        left -= (timezone.now() - game.clock_started) / timedelta(seconds=1)
    return max(0.0, left)


def expire_if_late(game):
    """Close the game if the running clock has reached zero."""
    if game.status == "playing" and game.clock_started and seconds_left(game) <= 0:
        # Conditional, so a message accepted at the same instant is never overwritten.
        changed = Game.objects.filter(pk=game.pk, status="playing", busy=False).update(
            status="lost_time", mood="sad", seconds_left=0, clock_started=None
        )
        game.refresh_from_db()
        return bool(changed)
    return False


def accept(game):
    """Take a turn and stop the clock. False if another message got in first."""
    left = seconds_left(game)
    changed = Game.objects.filter(
        pk=game.pk, status="playing", busy=False, turns_left=game.turns_left, turns_left__gt=0
    ).update(busy=True, seconds_left=left, clock_started=None, turns_left=game.turns_left - 1)
    game.refresh_from_db()
    return bool(changed)


def refund(game):
    """The model failed: give the turn back and restart the clock."""
    Game.objects.filter(pk=game.pk, busy=True).update(
        busy=False, turns_left=game.turns_left + 1, clock_started=timezone.now()
    )
    game.refresh_from_db()


def judge(game, verdict):
    """Apply a verdict in memory. Saved together with the reply by finish()."""
    before = game.trust
    game.trust = max(0, min(WIN_AT, before + points(verdict)))
    game.mood = mood_for(game.trust, verdict)
    if game.trust >= WIN_AT:
        game.status = "won"
    elif game.turns_left == 0:
        game.status = "lost_turns"
        game.mood = "sad"
    return game.trust - before


def finish(game, text, verdict, delta, reply):
    with transaction.atomic():
        Message.objects.create(game=game, role="player", text=text, verdict=verdict, delta=delta)
        Message.objects.create(game=game, role="noel", text=reply)
        game.busy = False
        game.clock_started = timezone.now() if game.status == "playing" else None
        game.save()


def state(game):
    case = CASES[game.case_key]
    return {
        "id": str(game.pk), "lang": game.lang, "name": game.name, "status": game.status, "demo": game.demo,
        "trust": game.trust, "mood": game.mood,
        "turns_total": game.turns_total, "turns_left": game.turns_left,
        "seconds_total": game.seconds_total, "seconds_left": round(seconds_left(game), 1),
        "clock_running": game.clock_started is not None, "busy": game.busy,
        "case": {"title": case["title"], "charge": case["charge"]},
        "messages": list(game.messages.values("role", "text")),
    }
