"""Club settings (club.json) and naughty-list cases (content/cases.json)."""
import json

from django.conf import settings

CLUB = json.loads((settings.BASE_DIR / "club.json").read_text(encoding="utf-8"))
RULES = CLUB["game"]
CASES = {
    c["key"]: c
    for c in json.loads((settings.BASE_DIR / "content" / "cases.json").read_text(encoding="utf-8"))
}
