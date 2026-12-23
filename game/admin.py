import json

from django import forms
from django.contrib import admin, messages
from django.core.exceptions import PermissionDenied, ValidationError
from django.db.models import F
from django.http import HttpResponse
from django.shortcuts import redirect
from django.template.response import TemplateResponse
from django.urls import path
from django.utils import timezone

from . import backup
from .models import Game, Message
from .ranking import ORDER


class ImportForm(forms.Form):
    file = forms.FileField(label="Yedek dosyası (.json)")


class MessageInline(admin.TabularInline):
    model = Message
    extra = 0
    can_delete = False
    readonly_fields = ["role", "text", "delta", "verdict"]


@admin.register(Game)
class GameAdmin(admin.ModelAdmin):
    """Listed in ranking order, so the first three rows are the prizes. Compare the number with their student card.

    Deleting a game gives that student another try. Demo games come last, so they never look like winners."""

    ordering = [F("demo").asc(), *ORDER]
    list_display = ["name", "student_number", "status", "trust", "messages_used", "case_key", "prize_given",
                    "hide_from_ranking", "demo", "created"]
    list_editable = ["prize_given", "hide_from_ranking"]
    list_filter = ["demo", "status", "prize_given", "lang"]
    search_fields = ["name", "student_number"]
    inlines = [MessageInline]

    @admin.display(description="messages")
    def messages_used(self, game):
        return game.turns_total - game.turns_left

    # ---------- backups: buttons above the list, see templates/admin/game/game/change_list.html ----------

    def get_urls(self):
        view = self.admin_site.admin_view
        return [
            path("export/json/", view(self.export_json), name="game_game_export_json"),
            path("export/csv/", view(self.export_csv), name="game_game_export_csv"),
            path("import/", view(self.import_json), name="game_game_import"),
            *super().get_urls(),
        ]

    def _download(self, request, content, kind, type_):
        if not self.has_view_permission(request):
            raise PermissionDenied
        stamp = timezone.localtime().strftime("%Y-%m-%d_%H-%M")
        response = HttpResponse(content, content_type=type_)
        response["Content-Disposition"] = f'attachment; filename="bilisimbaba-{stamp}.{kind}"'
        return response

    def export_json(self, request):
        data = backup.dump(Game.objects.order_by("created"))
        return self._download(request, json.dumps(data, ensure_ascii=False, indent=1), "json", "application/json")

    def export_csv(self, request):
        return self._download(request, backup.to_csv(Game.objects.order_by(*self.ordering)), "csv",
                              "text/csv; charset=utf-8")

    def import_json(self, request):
        if not self.has_add_permission(request):
            raise PermissionDenied
        form = ImportForm(request.POST or None, request.FILES or None)
        if request.method == "POST" and form.is_valid():
            try:
                data = json.loads(form.cleaned_data["file"].read().decode("utf-8-sig"))
                added, present, taken = backup.load(data)
            except (ValueError, ValidationError) as e:
                form.add_error("file", f"Bu dosya yüklenemedi, hiçbir şey eklenmedi. ({e})")
            else:
                self.message_user(request, f"{added} oyun eklendi. {present} oyun zaten vardı, "
                                           f"{taken} oyunun öğrenci numarası başka bir oyunda kayıtlı. "
                                           "Bunlara dokunulmadı.", messages.SUCCESS)
                return redirect("admin:game_game_changelist")
        return TemplateResponse(request, "admin/game/game/import.html", {
            **self.admin_site.each_context(request), "opts": self.model._meta, "form": form,
            "title": "Yedekten geri yükle",
        })
