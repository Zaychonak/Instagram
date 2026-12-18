from django.core.management.base import BaseCommand
from django.db import transaction
from content.models import Post, PostMedia, Story
from users.models import User
from .refresh_demo import asset


class Command(BaseCommand):
    help = "Добавить подборку фотографий в демоленту."

    @transaction.atomic
    def handle(self, **options):
        for name, caption, items in [
            ("nora.day", "Чёрный в деталях. Собираю идеи для следующей съёмки.", ["midnight"]),
            ("mira.studio", "Мой офис на сегодня. Сначала кофе, потом все остальные планы ☕", ["skyline", "business"]),
        ]:
            user = User.objects.filter(email=name+"@example.test", username=name).first()
            if not user or Post.objects.filter(author=user, caption=caption).exists():
                continue
            post = Post.objects.create(author=user, caption=caption)
            for position, item in enumerate(items):
                PostMedia.objects.create(post=post, file=asset(item), media_type="photo", position=position)
            Story.objects.create(author=user, file=asset(items[-1]), media_type="photo")
