from datetime import timedelta

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

USER = settings.AUTH_USER_MODEL


class Post(models.Model):
    author = models.ForeignKey(USER, related_name="posts", on_delete=models.CASCADE)
    caption = models.TextField(blank=True)
    location = models.CharField(max_length=180, blank=True)
    is_archived = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["author", "-created_at", "-id"]),
                   models.Index(fields=["-created_at", "-id"])]


class MediaType(models.TextChoices):
    PHOTO = "photo", "Фото"
    VIDEO = "video", "Видео"


class PostMedia(models.Model):
    post = models.ForeignKey(Post, related_name="media", on_delete=models.CASCADE)
    file = models.FileField(upload_to="posts/%Y/%m/")
    media_type = models.CharField(max_length=5, choices=MediaType)
    position = models.PositiveSmallIntegerField(default=0)

    @property
    def order(self):
        return self.position

    @order.setter
    def order(self, value):
        self.position = value

    class Meta:
        ordering = ["position"]
        constraints = [
            models.UniqueConstraint(fields=["post", "position"], name="media_position_unique"),
            models.CheckConstraint(condition=models.Q(media_type__in=MediaType.values), name="media_valid_type"),
        ]


class PostReaction(models.Model):
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="%(class)ss")
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="%(class)ss")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        abstract = True
        constraints = [models.UniqueConstraint(fields=["user", "post"], name="%(class)s_pair_unique")]
        indexes = [models.Index(fields=["user", "-created_at"])]


class Like(PostReaction):
    pass


class Bookmark(PostReaction):
    pass


class Comment(models.Model):
    author = models.ForeignKey(USER, related_name="comments", on_delete=models.CASCADE)
    post = models.ForeignKey(Post, related_name="comments", on_delete=models.CASCADE)
    parent = models.ForeignKey("self", related_name="replies", on_delete=models.CASCADE, null=True, blank=True)
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["post", "parent", "created_at"])]
        constraints = [
            models.CheckConstraint(condition=~models.Q(text=""), name="comment_has_text"),
            models.CheckConstraint(condition=models.Q(parent_id__lt=models.F("id")), name="comment_parent_precedes_reply"),
            models.UniqueConstraint(fields=["id", "post"], name="comment_id_post_unique"),
        ]

    def clean(self):
        if self.parent_id and not Comment.objects.filter(pk=self.parent_id, post_id=self.post_id).exists():
            raise ValidationError({"parent": "Родительский комментарий должен принадлежать этому посту."})


class StoryQuerySet(models.QuerySet):
    def active(self):
        now = timezone.now()
        return self.filter(created_at__lte=now, expires_at__gt=now)


class ActiveStoryManager(models.Manager.from_queryset(StoryQuerySet)):
    def get_queryset(self):
        return super().get_queryset().active()


class Story(models.Model):
    author = models.ForeignKey(USER, related_name="stories", on_delete=models.CASCADE)
    file = models.FileField(upload_to="stories/%Y/%m/")
    media_type = models.CharField(max_length=5, choices=MediaType)
    created_at = models.DateTimeField(default=timezone.now, editable=False)
    expires_at = models.DateTimeField(editable=False, db_index=True)
    objects = ActiveStoryManager()
    all_objects = models.Manager()

    class Meta:
        indexes = [models.Index(fields=["author", "-created_at"])]
        constraints = [
            models.CheckConstraint(condition=models.Q(media_type__in=MediaType.values), name="story_valid_type"),
            models.CheckConstraint(condition=models.Q(expires_at=models.F("created_at") + timedelta(hours=24)),
                                   name="story_lives_one_day"),
        ]

    def save(self, *args, **kwargs):
        self.expires_at = self.created_at + timedelta(hours=24)
        super().save(*args, **kwargs)


class DirectMessage(models.Model):
    sender = models.ForeignKey(USER, related_name="sent_messages", on_delete=models.CASCADE)
    recipient = models.ForeignKey(USER, related_name="received_messages", on_delete=models.CASCADE)
    text = models.CharField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)
    read = models.BooleanField(default=False)

    class Meta:
        indexes = [
            models.Index(fields=["recipient", "sender", "-created_at"]),
            models.Index(fields=["sender", "recipient", "-created_at"]),
        ]
        constraints = [
            models.CheckConstraint(condition=~models.Q(sender=models.F("recipient")), name="dm_different_users"),
        ]
