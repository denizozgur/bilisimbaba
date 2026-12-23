"""The public ranking. Everyone plays once, and the top three get the prizes. Student numbers stay on the server."""
from django.db.models import Case, F, Value, When

from .models import Game

TOP = 20
# Winners first, then higher trust, fewer messages, less time used. The admin lists games in the same order.
ORDER = [
    Case(When(status="won", then=Value(0)), When(status="playing", then=Value(2)), default=Value(1)).asc(),
    F("trust").desc(),
    (F("turns_total") - F("turns_left")).asc(),
    (F("seconds_total") - F("seconds_left")).asc(),
    F("created").asc(),
]


def ranking(game=None):
    rows = Game.objects.exclude(status="playing").exclude(hide_from_ranking=True).exclude(demo=True).order_by(*ORDER)
    entries = {
        g.pk: {"rank": i, "name": g.name, "won": g.status == "won", "trust": g.trust,
               "messages": g.turns_total - g.turns_left,
               "seconds": round(g.seconds_total - g.seconds_left)}
        for i, g in enumerate(rows, 1)
    }
    return {"entries": list(entries.values())[:TOP], "total": len(entries), "you": entries.get(game.pk) if game else None}
