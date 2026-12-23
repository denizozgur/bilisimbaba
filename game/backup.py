"""Backups for the admin: every game with its conversation as one JSON file, and a CSV for a spreadsheet.

Importing only ever adds. A game that is already here, or whose student number already played, is left
alone, so loading an old file over a running event can never undo what happened since.
"""
import csv
import io
from datetime import datetime
from uuid import UUID

from django.db import transaction
from django.utils import timezone

from .models import Game, Message

FORMAT = "bilisimbaba-backup"
VERSION = 1
GAME_FIELDS = [f for f in Game._meta.concrete_fields]
MESSAGE_FIELDS = [f for f in Message._meta.concrete_fields if f.name not in ("id", "game")]


class BadBackup(ValueError):
    pass


def _dump(obj, fields):
    out = {}
    for f in fields:
        value = getattr(obj, f.attname)
        out[f.name] = value.isoformat() if isinstance(value, datetime) else str(value) if isinstance(value, UUID) else value
    return out


def dump(games):
    games = games.prefetch_related("messages")
    return {
        "format": FORMAT, "version": VERSION,
        "games": [_dump(g, GAME_FIELDS) | {"messages": [_dump(m, MESSAGE_FIELDS) for m in g.messages.all()]}
                  for g in games],
    }


def _fields(raw, fields, what):
    if not isinstance(raw, dict):
        raise BadBackup(f"{what} is not an object")
    out = {}
    for f in fields:
        if f.name in raw:
            try:
                out[f.attname] = f.to_python(raw[f.name])
            except Exception as e:
                raise BadBackup(f"{what}: {f.name}: {e}") from e
    return out


def load(data):
    """Add the games from a backup that are not here yet. Returns (added, already_here, number_taken)."""
    if not isinstance(data, dict) or data.get("format") != FORMAT or not isinstance(data.get("games"), list):
        raise BadBackup("not a Bilişim Baba backup")
    if data.get("version") != VERSION:
        raise BadBackup(f"backup version {data.get('version')}, expected {VERSION}")
    added = present = taken = 0
    with transaction.atomic():
        for i, raw in enumerate(data["games"], 1):
            fields = _fields(raw, GAME_FIELDS, f"game {i}")
            messages = raw.get("messages") or []
            if "id" not in fields or not isinstance(messages, list):
                raise BadBackup(f"game {i} has no id or messages")
            if Game.objects.filter(pk=fields["id"]).exists():
                present += 1
                continue
            number = fields.get("student_number")
            if number and Game.objects.filter(student_number=number).exists():
                taken += 1
                continue
            game = Game(**fields)
            game.full_clean(validate_unique=False, validate_constraints=False)
            game.save(force_insert=True)
            # auto_now_add would stamp everything with the time of the import: put the real times back.
            if fields.get("created"):
                Game.objects.filter(pk=game.pk).update(created=fields["created"])
            for j, m in enumerate(messages, 1):
                mf = _fields(m, MESSAGE_FIELDS, f"game {i}, message {j}")
                msg = Message.objects.create(game=game, **mf)
                if mf.get("created"):
                    Message.objects.filter(pk=msg.pk).update(created=mf["created"])
            added += 1
    return added, present, taken


CSV_COLUMNS = ["rank", "name", "student_number", "status", "trust", "messages", "seconds", "prize_given",
               "hide_from_ranking", "demo", "lang", "case_key", "created"]


def to_csv(games):
    """The admin's list as a spreadsheet, in the same order. Not for importing: use the JSON backup."""
    out = io.StringIO()
    out.write("\ufeff")  # so Excel reads ş, ğ and ı correctly
    w = csv.writer(out)
    w.writerow(CSV_COLUMNS)
    for i, g in enumerate(games, 1):
        w.writerow([i, _cell(g.name), g.student_number or "", g.status, g.trust, g.turns_total - g.turns_left,
                    round(g.seconds_total - g.seconds_left), g.prize_given, g.hide_from_ranking, g.demo,
                    g.lang, g.case_key, timezone.localtime(g.created).strftime("%Y-%m-%d %H:%M:%S")])
    return out.getvalue()


def _cell(text):
    """Players type their own names: one starting with = must not run as a formula in Excel."""
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text
