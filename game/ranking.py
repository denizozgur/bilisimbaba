"""The public ranking: each student's best finished game. Student numbers stay on the server."""
from .models import Game

TOP = 20


def ranking(game=None):
    # Hiding one game hides the student, or their next best would show the same name.
    hidden = Game.objects.filter(hide_from_ranking=True).values("student_number")
    # Finished games only. The day's few hundred rows are cheap to sort here.
    rows = Game.objects.exclude(status="playing").exclude(student_number__in=hidden)
    rows = sorted(rows, key=lambda g: (
        g.status != "won", -g.trust, g.turns_total - g.turns_left,
        g.seconds_total - g.seconds_left, g.created))
    best = {}
    for g in rows:
        best.setdefault(g.student_number, g)
    entries = {
        number: {"rank": i, "name": g.name, "won": g.status == "won", "trust": g.trust,
                 "messages": g.turns_total - g.turns_left,
                 "seconds": round(g.seconds_total - g.seconds_left)}
        for i, (number, g) in enumerate(best.items(), 1)
    }
    you = entries.get(game.student_number) if game and game.status != "playing" else None
    return {"entries": list(entries.values())[:TOP], "total": len(entries), "you": you}
