from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework.exceptions import APIException

from content.api import posts_for, visible
from content.models import PostMedia, Story
from users.models import User


def media(request, path):
    auth = JWTAuthentication()
    token = request.COOKIES.get("media_access", "")
    try:
        user = auth.get_user(auth.get_validated_token(token))
    except APIException:
        raise Http404
    if path.startswith("avatars/"):
        field = get_object_or_404(User, avatar=path, is_active=True).avatar
    elif path.startswith("posts/"):
        field = get_object_or_404(PostMedia, file=path, post__in=posts_for(user)).file
    elif path.startswith("stories/"):
        field = get_object_or_404(Story.objects.filter(visible(user), author__is_active=True), file=path).file
    else:
        raise Http404
    response = FileResponse(field.open("rb"))
    response["Cache-Control"] = "private, no-store"
    return response
