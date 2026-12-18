from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as PasswordError
from django.db import IntegrityError, transaction
from rest_framework import serializers

from .models import User


class RegistrationSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)

    class Meta:
        model = User
        fields = ["id", "username", "email", "password"]

    def validate_email(self, value):
        value = User.objects.normalize_email(value)
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("Этот email уже используется.")
        return value

    def validate(self, attrs):
        candidate = User(email=attrs["email"], username=attrs["username"])
        try:
            validate_password(attrs["password"], candidate)
        except PasswordError as exc:
            raise serializers.ValidationError({"password": exc.messages})
        return attrs

    def create(self, validated_data):
        try:
            with transaction.atomic():
                return User.objects.create_user(**validated_data)
        except IntegrityError as exc:
            raise serializers.ValidationError("Email или имя пользователя уже заняты.") from exc


class ProfileSerializer(serializers.ModelSerializer):
    follow_status = serializers.CharField(read_only=True, allow_null=True)
    posts_count = serializers.IntegerField(read_only=True)
    followers_count = serializers.IntegerField(read_only=True)
    following_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = User
        fields = ["id", "username", "first_name", "last_name", "bio", "avatar", "is_private",
                  "full_name", "website", "is_verified", "follow_status", "posts_count", "followers_count", "following_count"]
        read_only_fields = ["is_verified"]

    def validate_avatar(self, value):
        if value.size > 5 * 1024 * 1024:
            raise serializers.ValidationError("Максимальный размер аватара — 5 МБ.")
        if value.image.format not in {"JPEG", "PNG", "WEBP"}:
            raise serializers.ValidationError("Выберите JPEG, PNG или WebP.")
        return value
