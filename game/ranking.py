"""The public ranking: each named player's best finished game."""
from .models import Game

TOP = 20


def _key(name):
    """Same person whether they type ECE, ece or Ece, with Turkish I/ı and İ/i kept apart."""
    return name.replace("İ", "i").replace("I", "ı").casefold()


def ranking(game=None):
    # Finished games only. The day's few hundred rows are cheap to sort here.
    rows = Game.objects.exclude(name="").exclude(status="playing").filter(hide_from_ranking=False)
    rows = sorted(rows, key=lambda g: (
        g.status != "won", -g.trust, g.turns_total - g.turns_left,
        g.seconds_total - g.seconds_left, g.created))
    best = {}
    for g in rows:
        best.setdefault(_key(g.name), g)
    entries = {
        key: {"rank": i, "name": g.name, "won": g.status == "won", "trust": g.trust,
              "messages": g.turns_total - g.turns_left,
              "seconds": round(g.seconds_total - g.seconds_left)}
        for i, (key, g) in enumerate(best.items(), 1)
    }
    you = None
    if game and game.name and game.status != "playing" and not game.hide_from_ranking:
        you = entries.get(_key(game.name))
    return {"entries": list(entries.values())[:TOP], "total": len(entries), "you": you}
