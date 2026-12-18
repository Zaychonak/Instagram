from pathlib import Path
from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.db import transaction
from users.models import User, Follow
from content.models import Post, PostMedia, Story, Comment, Like, DirectMessage


def asset(name):
    filename = name if "." in name else name + ".jpg"
    return ContentFile((Path(settings.BASE_DIR)/"seed_assets"/"photos"/filename).read_bytes(), name=filename)


class Command(BaseCommand):
    help = "Добавить новую подборку только в демонстрационные аккаунты."

    @transaction.atomic
    def handle(self, **options):
        accounts = [
            ("mira.studio","Мира Алимова","mira"), ("timur.raw","Тимур Саидов","timur"),
            ("nora.day","Нора Ким","nora"), ("leo.walks","Лео Орлов","leo"),
            ("aya.light","Ая Сато","aya"), ("kai.frames","Кай Адамов","kai"),
            ("alice.film","Алиса Ли","alisa"), ("max.velo","Макс Каримов","max"),
            ("arno.jpg","Арно Рэй","arno")]
        if User.objects.filter(email="arno.jpg@example.test").exists():
            return
        users = []
        for name, full, image in accounts:
            user, created = User.objects.get_or_create(email=name+"@example.test", defaults={"username":name, "full_name":full})
            if created:
                user.set_unusable_password()
            if created or user.avatar and Path(user.avatar.path).stat().st_size > 75000:
                user.avatar = asset(image)
            user.save()
            users.append(user)
        for i, shot in enumerate(["weekend","drama","friends","port","trip","street","studio","dusk","sun"]):
            Story.objects.create(author=users[i],file=asset(shot),media_type="photo")
        for i, media, caption, place in [
            (4,["look.webm"],"Три портрета, три настроения.","Студия"),
            (1,["outside.webm"],"Выходные за городом.","Альпы"),
            (2,["city.webm"],"Вечерняя прогулка с камерой.","Нью-Йорк"),
            (1,["drama"],"Выбираем дораму на вечер. Что посмотреть первым? https://t-j.ru/list/best-school-dorama/","Сеул"),
            (0,["weekend","friends"],"План на выходные — собрать всех вместе и никуда не спешить 🤍","С подругами")]:
            post=Post.objects.create(author=users[i],caption=caption,location=place)
            for pos, filename in enumerate(media):
                PostMedia.objects.create(post=post,file=asset(filename),position=pos,media_type="video" if filename.endswith("webm") else "photo")
            for friend in users[1:5]:
                if friend!=users[i]:
                    Like.objects.create(post=post,user=friend)
            Comment.objects.create(post=post,author=users[3],text="Повторим в субботу? 🤍" if i==0 else "Сохраняю на выходные!")
        DirectMessage.objects.create(sender=users[1],recipient=users[0],text="Привет! Как насчёт прогулки в субботу?")
