from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import SimpleRouter

from content.api import PostViewSet, notifications, stories, messages, read_messages
from users.views import ProfileViewSet
from .media import media

router = SimpleRouter()
router.register("posts", PostViewSet, basename="post")
urlpatterns = [
    path("admin/", admin.site.urls),
    path("media/<path:path>", media),
    path("api/drf/me/", ProfileViewSet.as_view({"get":"me"})),
    path("api/drf/stories/", stories),
    path("api/drf/messages/", messages),
    path("api/drf/messages/<int:peer>/read/", read_messages),
    path("api/drf/notifications/", notifications),
    path("api/drf/", include(router.urls)),
    path("api/drf/", include("users.urls")),
    path("api/", include("users.urls")),
]
