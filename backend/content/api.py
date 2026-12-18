from uuid import uuid4

from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Q
from django.shortcuts import get_object_or_404
from PIL import Image, UnidentifiedImageError
from rest_framework import serializers, viewsets
from rest_framework.decorators import action, api_view
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from users.models import Follow, User
from .models import Bookmark, Comment, DirectMessage, Like, Post, PostMedia, Story


def visible(user):
    return Q(author=user) | Q(author__is_private=False) | Q(author__in=Follow.objects.filter(
        follower=user, status="accepted").values("following"))


def posts_for(user):
    return Post.objects.filter(visible(user), author__is_active=True).filter(
        Q(is_archived=False) | Q(author=user)
    ).select_related("author").prefetch_related("media").annotate(
        is_liked=Exists(Like.objects.filter(user=user, post=OuterRef("pk"))),
        is_bookmarked=Exists(Bookmark.objects.filter(user=user, post=OuterRef("pk"))),
        likes_count=Count("likes", distinct=True), comments_count=Count("comments", distinct=True),
    )


def person(user):
    return {"id": user.pk, "username": user.username, "avatar": user.avatar.url if user.avatar else None,
            "is_verified": user.is_verified}


def post_data(post):
    return {"id": post.pk, "author": person(post.author), "caption": post.caption, "location": post.location,
            "created_at": post.created_at, "is_archived": post.is_archived, "is_liked": post.is_liked,
            "is_bookmarked": post.is_bookmarked, "likes_count": post.likes_count, "comments_count": post.comments_count,
            "media": [{"file": m.file.url, "media_type": m.media_type, "order": m.position} for m in post.media.all()]}


def parse_file(upload):
    if upload.size > 25 * 1024 ** 2:
        raise serializers.ValidationError("Файл больше 25 МБ.")
    head = upload.read(16)
    upload.seek(0)
    if head[4:8] == b"ftyp":
        kind, ext = "video", "mp4"
    elif head.startswith(b"\x1a\x45\xdf\xa3"):
        kind, ext = "video", "webm"
    else:
        try:
            with Image.open(upload) as image:
                ext = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}[image.format]
                image.verify()
        except (ValueError, KeyError, OSError, UnidentifiedImageError, Image.DecompressionBombError):
            raise serializers.ValidationError("Выберите JPEG, PNG, WebP, MP4 или WebM.")
        kind = "photo"
    upload.seek(0)
    upload.name = f"{uuid4().hex}.{ext}"
    return kind


class PostFields(serializers.ModelSerializer):
    class Meta:
        model = Post
        fields = ["caption", "location", "is_archived"]


class PostViewSet(viewsets.GenericViewSet):
    serializer_class = PostFields

    def get_queryset(self):
        return posts_for(self.request.user).order_by("-created_at", "-pk")

    def list(self, request):
        qs = self.get_queryset().filter(is_archived=False)
        if request.query_params.get("archived") == "1":
            qs = self.get_queryset().filter(author=request.user, is_archived=True)
        elif request.query_params.get("reels") == "1":
            videos = PostMedia.objects.filter(media_type="video").values("post")
            qs = qs.filter(pk__in=videos)
        elif "author" in request.query_params:
            qs = qs.filter(author__username=request.query_params["author"])
        elif request.query_params.get("saved") == "1":
            qs = qs.filter(is_bookmarked=True)
        else:
            qs = qs.filter(author__is_private=False)
        return self.get_paginated_response([post_data(p) for p in self.paginate_queryset(qs)])

    def retrieve(self, request, pk=None):
        return Response(post_data(self.get_object()))

    @transaction.atomic
    def create(self, request):
        uploads = request.FILES.getlist("files")
        if not 1 <= len(uploads) <= 10:
            raise serializers.ValidationError("Выберите от 1 до 10 файлов.")
        kinds = [parse_file(f) for f in uploads]
        fields = self.get_serializer(data=request.data)
        fields.is_valid(raise_exception=True)
        post = fields.save(author=request.user)
        for pos, (file, kind) in enumerate(zip(uploads, kinds)):
            PostMedia.objects.create(post=post, file=file, media_type=kind, position=pos)
        return Response(post_data(self.get_queryset().get(pk=post.pk)), status=201)

    def owned(self, user):
        post = self.get_object()
        if post.author_id != user.pk:
            raise PermissionDenied()
        return post

    def update(self, request, pk=None, partial=False):
        fields = self.get_serializer(self.owned(request.user), data=request.data, partial=partial)
        fields.is_valid(raise_exception=True)
        fields.save()
        return self.retrieve(request, pk)

    def partial_update(self, request, pk=None):
        return self.update(request, pk, partial=True)

    def destroy(self, request, pk=None):
        self.owned(request.user).delete()
        return Response(status=204)

    @action(detail=True, methods=["put", "delete"])
    def bookmark(self, request, pk=None):
        pair = dict(user=request.user, post=self.get_object())
        if request.method == "PUT":
            Bookmark.objects.get_or_create(**pair)
        else:
            Bookmark.objects.filter(**pair).delete()
        return Response({"is_bookmarked": request.method == "PUT"})

    @action(detail=True, methods=["get", "post"])
    def comments(self, request, pk=None):
        post = self.get_object()
        if request.method == "POST":
            data = CommentInput(data=request.data)
            data.is_valid(raise_exception=True)
            parent = data.validated_data.get("parent")
            if parent and not post.comments.filter(pk=parent).exists():
                raise serializers.ValidationError("Ответ должен относиться к этому посту.")
            c = Comment.objects.create(post=post, author=request.user, parent_id=parent, text=data.validated_data["text"])
            return Response(comment_data(c), status=201)
        return Response([comment_data(c) for c in post.comments.select_related("author").order_by("pk")])


class CommentInput(serializers.Serializer):
    text = serializers.CharField(max_length=2200)
    parent = serializers.IntegerField(min_value=1, required=False, allow_null=True)


def comment_data(c):
    return {"id": c.pk, "author": person(c.author), "text": c.text, "parent": c.parent_id, "created_at": c.created_at}


@api_view(["GET", "POST"])
def stories(request):
    if request.method == "POST":
        file = request.FILES.get("file")
        if not file:
            raise serializers.ValidationError("Выберите файл.")
        kind = parse_file(file)
        story = Story.objects.create(author=request.user, file=file, media_type=kind)
        return Response({"id": story.pk}, status=201)
    rows = Story.objects.filter(visible(request.user), author__is_active=True).select_related("author").order_by("pk")
    return Response([{"id": s.pk, "author": person(s.author), "file": s.file.url, "media_type": s.media_type,
                      "expires_at": s.expires_at} for s in rows])


@api_view(["GET"])
def notifications(request):
    likes = Like.objects.filter(post__author=request.user).exclude(user=request.user).select_related("user")
    follows = request.user.incoming.select_related("follower")
    events = [{"type":"like", "actor":person(l.user), "post":l.post_id, "time":l.created_at} for l in likes.order_by("-created_at")[:60]]
    events += [{"type":f.status, "actor":person(f.follower), "time":f.created_at} for f in follows.order_by("-created_at")[:60]]
    comments = Comment.objects.filter(post__author=request.user).exclude(author=request.user).select_related("author")
    events += [{"type": "comment", "actor": person(c.author), "post": c.post_id, "text": c.text,
                "time": c.created_at} for c in comments.order_by("-created_at")[:60]]
    return Response(sorted(events, key=lambda e:e["time"], reverse=True)[:60])


class MessageInput(serializers.Serializer):
    recipient = serializers.PrimaryKeyRelatedField(queryset=User.objects.filter(is_active=True))
    text = serializers.CharField(max_length=2000)


def message_data(row):
    return {"id": row.pk, "sender": person(row.sender), "recipient": person(row.recipient),
            "text": row.text, "created_at": row.created_at, "read": row.read}


@api_view(["GET", "POST"])
def messages(request):
    if request.method == "POST":
        fields = MessageInput(data=request.data)
        fields.is_valid(raise_exception=True)
        if fields.validated_data["recipient"] == request.user:
            raise serializers.ValidationError("Выберите собеседника.")
        row = DirectMessage.objects.create(sender=request.user, **fields.validated_data)
        return Response(message_data(row), status=201)

    rows = DirectMessage.objects.filter(
        Q(sender=request.user) | Q(recipient=request.user)
    ).select_related("sender", "recipient").order_by("-pk")
    peer = request.query_params.get("peer")
    if peer:
        if not peer.isdecimal():
            raise serializers.ValidationError("Неверный идентификатор.")
        rows = rows.filter(Q(sender_id=peer) | Q(recipient_id=peer))
    return Response([message_data(row) for row in rows[:150]])


@api_view(["POST"])
def read_messages(request, peer):
    DirectMessage.objects.filter(sender_id=peer, recipient=request.user, read=False).update(read=True)
    return Response(status=204)
