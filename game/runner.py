"""One worker thread, because the model answers one player at a time.

Turns run here and not in the web request, so a closed tab or dropped connection never loses one.
This lives in memory: run a single server process with many threads (see README).
"""
import logging
import queue
import threading

from django.db import close_old_connections

from . import llm, rules

log = logging.getLogger(__name__)


class Job:
    def __init__(self, game, text):
        self.game, self.text = game, text
        self.events = queue.Queue()


class Runner:
    def __init__(self):
        self.jobs = []  # jobs[0] is running, the rest wait in order
        self.cond = threading.Condition()
        self.thread = None
        self.model = None

    def submit(self, game, text):
        job = Job(game, text)
        with self.cond:
            self.jobs.append(job)
            if len(self.jobs) > 1:
                job.events.put({"type": "queued", "ahead": len(self.jobs) - 1})
            if self.thread is None:
                self.thread = threading.Thread(target=self._loop, name="noel", daemon=True)
                self.thread.start()
            self.cond.notify()
        return job

    def has(self, game_id):
        with self.cond:
            return any(j.game.pk == game_id for j in self.jobs)

    def _loop(self):
        while True:
            with self.cond:
                self.cond.wait_for(lambda: self.jobs)
                job = self.jobs[0]
            close_old_connections()
            try:
                self._turn(job)
            except Exception as e:
                if not isinstance(e, llm.ModelDown):
                    log.exception("turn failed")
                else:
                    log.warning("model unavailable: %s", e)
                self._give_back(job)
            finally:
                close_old_connections()
                with self.cond:
                    self.jobs.pop(0)
                    for i, waiting in enumerate(self.jobs):
                        if i:
                            waiting.events.put({"type": "queued", "ahead": i})
                job.events.put(None)

    def _give_back(self, job):
        try:
            job.game.refresh_from_db()  # drop the unsaved verdict
            rules.refund(job.game)
            job.events.put({"type": "error", "code": "model_down", "state": rules.state(job.game)})
        except Exception:
            log.exception("could not give the turn back")

    def _turn(self, job):
        if self.model is None:
            self.model = llm.make()
        game, send = job.game, job.events.put
        send({"type": "thinking"})
        verdict = self.model.judge(game, job.text)
        delta = rules.judge(game, verdict)
        send({"type": "verdict", "trust": game.trust, "delta": delta, "mood": game.mood})
        reply = ""
        for piece in self.model.reply(game, job.text, verdict):
            piece = piece if reply else piece.lstrip()
            if piece:
                reply += piece
                send({"type": "token", "text": piece})
        if not reply.strip():
            raise llm.ModelDown("empty reply")
        rules.finish(game, job.text, verdict, delta, reply.strip())
        send({"type": "done", "state": rules.state(game)})


runner = Runner()
