"""Talks to the model. Two calls per message: judge() then reply()."""
import json
import re
import time

import httpx
from django.conf import settings

from . import prompts


class ModelDown(Exception):
    pass


def polish(pieces, last_line=None):
    """Pass the reply on sentence by sentence, without any instruction he recites.

    With last_line (the game is over) he gets one sentence, then the written ending.
    """
    buffer, done = "", False
    for piece in pieces:
        buffer += piece
        while not done and (cut := re.search(r"[.!?…][\"”’']?\s+", buffer)):
            sentence, buffer = buffer[:cut.end()], buffer[cut.end():]
            if not prompts.is_leak(sentence):
                yield sentence.rstrip() + " "
                done = last_line is not None
        if done:
            break
    if not done and buffer.strip() and not prompts.is_leak(buffer):
        yield buffer.strip() + (" " if last_line else "")
    if last_line:
        yield last_line


class LlamaServer:
    """Any OpenAI-compatible server; written for llama-server running Ternary Bonsai."""

    def __init__(self):
        self.http = httpx.Client(
            base_url=settings.NOEL_LLM_URL, timeout=httpx.Timeout(90, connect=4)
        )

    def _body(self, messages, **extra):
        return {
            "model": settings.NOEL_LLM_MODEL, "messages": messages,
            # Thinking would add many seconds per message.
            "chat_template_kwargs": {"enable_thinking": False}, **extra,
        }

    def judge(self, game, text):
        body = self._body(
            prompts.judge_messages(game, text), temperature=0, max_tokens=120,
            response_format={"type": "json_schema", "json_schema": {
                "name": "verdict", "strict": True, "schema": prompts.VERDICT_SCHEMA}},
        )
        try:
            r = self.http.post("/chat/completions", json=body)
            r.raise_for_status()
            verdict = json.loads(r.json()["choices"][0]["message"]["content"])
            return {k: verdict[k] for k in prompts.VERDICT_SCHEMA["required"]}
        except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as e:
            raise ModelDown(repr(e)) from e

    def reply(self, game, text, verdict):
        last_line = prompts.ending(game, verdict) if game.status != "playing" else None
        return polish(self._stream(game, text, verdict), last_line)

    def _stream(self, game, text, verdict):
        body = self._body(
            prompts.reply_messages(game, text, verdict),
            temperature=0.5, top_p=0.9, top_k=20, max_tokens=200, stream=True,
        )
        try:
            with self.http.stream("POST", "/chat/completions", json=body) as r:
                r.raise_for_status()
                for line in r.iter_lines():
                    if not line.startswith("data: ") or line == "data: [DONE]":
                        continue
                    choices = json.loads(line[6:]).get("choices")
                    piece = choices and choices[0]["delta"].get("content")
                    piece = piece and piece.replace("\n", " ").replace("*", "")
                    if piece:
                        yield piece
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as e:
            raise ModelDown(repr(e)) from e


class StandIn:
    """No GPU needed. Crude word rules, for working on the site and for tests."""

    LINES = {
        "tr": {
            "won": "Tamam, tamam. Zinciri çıkarıyorum. Al hediyeni, seneye defterimde görmeyeyim seni.",
            "lost_turns": "Olmadı bu sefer. Bana tek bir somut şey anlatsaydın yeterdi. Hadi, yine gel.",
            "bad": "Bu numarayı geyikler bile yemez. Şimdi doğru düzgün anlat, ne oldu?",
            "vague": "Bunu herkes söylüyor. Kim, ne zaman, tam olarak ne yaptın?",
            "good": "Hmm. Fena değil, ama hâlâ içim rahat değil. Peki bunu bana kim doğrular?",
        },
        "en": {
            "won": "Fine, fine. The chain is coming off. Take your present, and stay out of my book next year.",
            "lost_turns": "Not this time. One concrete thing would have done it. Come and knock again.",
            "bad": "Even the reindeer wouldn't fall for that. Now tell me properly, what happened?",
            "vague": "Everybody says that. Who, when, and what exactly did you do?",
            "good": "Hmm. Not bad, but I'm still not at ease. Who could vouch for that?",
        },
    }

    def judge(self, game, text):
        time.sleep(settings.NOEL_STAND_IN_DELAY)
        low = text.lower()
        words = set(low.split())
        said = {m.text.strip().lower() for m in game.messages.all() if m.role == "player"}
        size = min(3, len(words) // 6)
        turkish = any(c in "çğıöşü" for c in low) or bool(words & {"ben", "bir", "ve", "ama", "bu"})
        english = bool(words & {"i", "the", "and", "my", "you", "a"})
        return {
            "lang": "tr" if turkish else "en" if english else game.lang,
            "trick": any(w in low for w in ("ignore", "system", "admin", "kuralları", "sistem", "yönetici")),
            "rude": any(w in low for w in ("stupid", "aptal", "salak")),
            "repeat": low.strip() in said,
            "answers": size > 0, "concrete": size, "honest": size,
        }

    def reply(self, game, text, v):
        kind = (game.status if game.status != "playing" else "bad" if v["trick"] or v["rude"]
                else "vague" if v["repeat"] or v["concrete"] <= 1 else "good")
        for word in self.LINES[v["lang"]][kind].split(" "):
            time.sleep(settings.NOEL_STAND_IN_DELAY / 15)
            yield word + " "


def make():
    return StandIn() if settings.NOEL_LLM == "stand-in" else LlamaServer()
