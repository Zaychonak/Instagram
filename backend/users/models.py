from uuid import uuid4

from django.contrib.auth.models import AbstractUser, UserManager
from django.db import models
from django.db.models.functions import Lower


class EmailUserManager(UserManager):
    @classmethod
    def normalize_email(cls, email):
        return super().normalize_email(email).lower()

    def get_by_natural_key(self, email):
        return self.get(email=self.normalize_email(email))


def avatar_path(instance, filename):
    # Derive storage extensions from the decoded format, including uploads from admin.
    from PIL import Image

    upload = instance.avatar.file
    position = upload.tell()
    try:
        image_format = Image.open(upload).format
    finally:
        upload.seek(position)
    suffix = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}.get(image_format, "img")
    return f"avatars/{uuid4().hex}.{suffix}"


class User(AbstractUser):
    email = models.EmailField(unique=True)
    avatar = models.ImageField(upload_to=avatar_path, blank=True)
    full_name = models.CharField(max_length=150, blank=True)
    website = models.URLField(blank=True)
    is_verified = models.BooleanField(default=False)
    bio = models.CharField(max_length=300, blank=True)
    is_private = models.BooleanField(default=False)
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["username"]
    objects = EmailUserManager()

    class Meta:
        constraints = [models.UniqueConstraint(Lower("email"), name="user_email_lower_unique")]

    def save(self, *args, **kwargs):
        self.email = EmailUserManager.normalize_email(self.email)
        super().save(*args, **kwargs)


class Follow(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "На рассмотрении"
        ACCEPTED = "accepted", "Принята"

    follower = models.ForeignKey(User, on_delete=models.CASCADE, related_name="outgoing")
    following = models.ForeignKey(User, on_delete=models.CASCADE, related_name="incoming")
    status = models.CharField(max_length=8, choices=Status, default=Status.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["follower", "following"], name="follow_pair_unique"),
            models.CheckConstraint(condition=~models.Q(follower=models.F("following")), name="follow_not_self"),
            models.CheckConstraint(condition=models.Q(status__in=["pending", "accepted"]), name="follow_valid_status"),
        ]
        indexes = [models.Index(fields=["following", "status", "follower"]),
                   models.Index(fields=["follower", "status", "following"])]
