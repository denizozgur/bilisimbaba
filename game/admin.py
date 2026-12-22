from django.contrib import admin

from .models import Game, Message


class MessageInline(admin.TabularInline):
    model = Message
    extra = 0
    can_delete = False
    readonly_fields = ["role", "text", "delta", "verdict"]


@admin.register(Game)
class GameAdmin(admin.ModelAdmin):
    """At the stand: search the winner's code and compare their student card, then tick "gift collected".

    Search the student number to see whether they already collected one with another code."""

    list_display = ["gift_code", "name", "student_number", "status", "trust", "case_key", "gift_collected",
                    "hide_from_ranking", "created"]
    list_editable = ["gift_collected", "hide_from_ranking"]
    list_display_links = ["name", "gift_code"]
    list_filter = ["status", "gift_collected", "lang"]
    search_fields = ["gift_code", "name", "student_number"]
    inlines = [MessageInline]
