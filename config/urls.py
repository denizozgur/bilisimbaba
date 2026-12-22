from django.contrib import admin
from django.urls import path

from game import views

urlpatterns = [
    path("", views.index),
    path("api/config", views.config),
    path("api/ranking", views.ranking),
    path("api/games", views.create),
    path("api/games/<uuid:game_id>", views.show),
    path("api/games/<uuid:game_id>/say", views.say),
    path("admin/", admin.site.urls),
]
