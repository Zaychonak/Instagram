from pathlib import Path

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.db import transaction

from users.models import Follow, User
from content.models import Comment, Like, Post, PostMedia, Story


class Command(BaseCommand):
    help = "Загрузить демонстрационные данные при первом запуске."

    @transaction.atomic
    def handle(self, **options):
        from django.core.management import call_command
        if User.objects.filter(username="mira.studio").exists():
            call_command("refresh_demo")
            call_command("seed_style")
            self.stdout.write("Демо уже инициализировано.")
            return
        photos = ["valley", "provence", "aurora", "clouds"]
        people = [("mira.studio","Мира Алимова"), ("timur.raw","Тимур Саидов"), ("nora.day","Нора Ким"),
                  ("leo.walks","Лео Орлов"), ("aya.light","Ая Сато")]

        def photo(i):
            filename = photos[i % len(photos)] + ".jpg"
            return ContentFile((Path(settings.BASE_DIR) / "seed_assets" / filename).read_bytes(), name=filename)

        users = []
        for i, (name, full) in enumerate(people):
            user = User.objects.create_user(name, name+"@example.test", "PhotoDemo-2026!" if i == 0 else None,
                                            full_name=full, bio="Снимаю свет, города и тихие места.", avatar=photo(i))
            users.append(user)
        for i, user in enumerate(users):
            for offset in (1, 2):
                Follow.objects.create(follower=user, following=users[(i+offset)%5], status="accepted")
            Story.objects.create(author=user, file=photo(i), media_type="photo")
        captions = ["Тёплый свет собрал скалы в один силуэт.", "Утро в Провансе. Долго искала эту линию холмов.",
                    "Когда небо меняет цвет прямо на глазах.", "С высоты облака похожи на другой берег."]
        for i in range(10):
            post = Post.objects.create(author=users[i%5], caption=captions[i%4], location=["Юта","Прованс","Север","В горах"][i%4])
            PostMedia.objects.create(post=post, file=photo(i), media_type="photo", position=0)
            if i % 3 == 0:
                PostMedia.objects.create(post=post, file=photo(i+1), media_type="photo", position=1)
            Like.objects.create(post=post, user=users[(i+1)%5])
            Comment.objects.create(post=post, author=users[(i+2)%5], text="Хочется задержаться в этом кадре.")
        call_command("refresh_demo")
        call_command("seed_style")
        self.stdout.write("Демонстрационные профили и публикации готовы.")
