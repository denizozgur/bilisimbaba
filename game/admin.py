from django.contrib import admin

from .models import Game, Message
from .ranking import ORDER


class MessageInline(admin.TabularInline):
    model = Message
    extra = 0
    can_delete = False
    readonly_fields = ["role", "text", "delta", "verdict"]


@admin.register(Game)
class GameAdmin(admin.ModelAdmin):
    """Listed in ranking order, so the first three rows are the prizes. Compare the number with their student card.

    Deleting a game gives that student another try."""

    ordering = ORDER
    list_display = ["name", "student_number", "status", "trust", "messages_used", "case_key", "prize_given",
                    "hide_from_ranking", "created"]
    list_editable = ["prize_given", "hide_from_ranking"]
    list_filter = ["status", "prize_given", "lang"]
    search_fields = ["name", "student_number"]
    inlines = [MessageInline]

    @admin.display(description="messages")
    def messages_used(self, game):
        return game.turns_total - game.turns_left
