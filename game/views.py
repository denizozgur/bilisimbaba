import json
import re
import uuid

from django.conf import settings
from django.http import JsonResponse, StreamingHttpResponse
from django.shortcuts import render
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from . import rules
from .content import CLUB, RULES
from .models import Game
from .ranking import ranking as build_ranking
from .runner import runner


@ensure_csrf_cookie
@require_GET
def index(request):
    return render(request, "game/index.html")


@require_GET
def config(request):
    return JsonResponse({
        "club": {"name": CLUB["name"], "tagline": CLUB["tagline"]},
        "turns": RULES["turns"], "seconds": RULES["seconds"], "max_chars": RULES["max_chars"],
        "stand_in": settings.NOEL_LLM == "stand-in",
        # Logged in to the admin: the start screen offers a demo game.
        "staff": request.user.is_staff,
    })


def _fail(code, status, game=None):
    return JsonResponse({"error": code, "state": rules.state(game) if game else None}, status=status)


def _body(request):
    try:
        data = json.loads(request.body)
    except ValueError:
        return {}
    return data if isinstance(data, dict) else {}


def _load(game_id):
    game = Game.objects.filter(pk=game_id).first()
    if game:
        if game.busy and not runner.has(game.pk):
            # Either it finished a moment ago, or the server restarted in the middle of a turn.
            game.refresh_from_db()
            if game.busy:
                rules.refund(game)
        rules.expire_if_late(game)
    return game


@require_POST
def create(request):
    data = _body(request)
    lang = "en" if data.get("lang") == "en" else "tr"
    if data.get("demo"):
        # Staff only: a player with unlimited practice games would have an edge for the prizes.
        if not request.user.is_staff:
            return _fail("staff_only", 403)
        return JsonResponse(rules.state(rules.start_demo(lang)), status=201)
    name = " ".join(str(data.get("name") or "").split())[:40]
    number = re.sub(r"\s", "", str(data.get("student_number") or ""))
    if not name:
        return _fail("name_required", 400)
    if not re.fullmatch(r"[0-9]{5,15}", number):
        return _fail("number_invalid", 400)
    game, created = rules.start(lang, name, number)
    if not created:
        # A closed tab does not cost the one try: an unfinished game carries on. Its clock never stopped.
        game = _load(game.pk)
        if game.status != "playing":
            return _fail("already_played", 409)
    return JsonResponse(rules.state(game), status=201 if created else 200)


@require_GET
def show(request, game_id):
    game = _load(game_id)
    return JsonResponse(rules.state(game)) if game else _fail("not_found", 404)


@require_GET
def ranking(request):
    try:
        game = _load(uuid.UUID(request.GET.get("game", "")))
    except ValueError:
        game = None
    return JsonResponse(build_ranking(game))


@require_POST
def say(request, game_id):
    game = _load(game_id)
    if not game:
        return _fail("not_found", 404)
    text = str(_body(request).get("text") or "").strip()
    if game.status != "playing":
        return _fail("over", 409, game)
    if game.busy:
        return _fail("busy", 409, game)
    if not text:
        return _fail("empty", 400, game)
    if len(text) > RULES["max_chars"]:
        return _fail("too_long", 400, game)
    if not rules.accept(game):
        return _fail("busy", 409, game)
    job = runner.submit(game, text)

    def lines():
        while (event := job.events.get()) is not None:
            yield json.dumps(event, ensure_ascii=False) + "\n"

    response = StreamingHttpResponse(lines(), content_type="application/x-ndjson")
    response["Cache-Control"] = "no-store"
    response["X-Accel-Buffering"] = "no"
    return response
