import uuid

from django.db import models


class Game(models.Model):
    class Status(models.TextChoices):
        PLAYING = "playing"
        WON = "won"
        LOST_TURNS = "lost_turns"
        LOST_TIME = "lost_time"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created = models.DateTimeField(auto_now_add=True)
    lang = models.CharField(max_length=2, default="tr")
    name = models.CharField(max_length=40)
    # One game per student, and how prizes are handed out. Never sent to a browser outside the admin.
    # Empty on demo games, which anyone on the staff can start as often as they like.
    student_number = models.CharField(max_length=15, unique=True, null=True, blank=True)
    case_key = models.CharField(max_length=40)
    status = models.CharField(max_length=12, choices=Status, default=Status.PLAYING)
    trust = models.IntegerField()
    mood = models.CharField(max_length=12, default="stern")
    turns_total = models.IntegerField()
    turns_left = models.IntegerField()
    seconds_total = models.IntegerField()
    # Time left when the clock last stopped. While it runs, subtract now - clock_started.
    seconds_left = models.FloatField()
    clock_started = models.DateTimeField(null=True, blank=True)
    busy = models.BooleanField(default=False)
    prize_given = models.BooleanField(default=False)
    # Tick in the admin to take an offensive name off the public ranking.
    hide_from_ranking = models.BooleanField(default=False)
    # Started from the start screen by someone logged in to the admin: never ranked, never a prize.
    demo = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.name or 'isimsiz'} · {self.case_key} · {self.status}"


class Message(models.Model):
    game = models.ForeignKey(Game, related_name="messages", on_delete=models.CASCADE)
    role = models.CharField(max_length=8)  # noel | player
    text = models.TextField()
    created = models.DateTimeField(auto_now_add=True)
    # On player messages: how Noel Baba judged it, and the points that gave.
    verdict = models.JSONField(null=True, blank=True)
    delta = models.IntegerField(null=True, blank=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.role}: {self.text[:60]}"
