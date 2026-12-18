from datetime import timedelta
from io import BytesIO
from tempfile import TemporaryDirectory

from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TransactionTestCase, override_settings

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.test import APITestCase

from content.models import Bookmark, Comment, Like, Post, PostMedia, Story
from .models import User


class ProfileTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user("owner", "owner@example.org", "pine-78-Bottle", is_private=True)
        self.fan = User.objects.create_user("fan", "fan@example.org", "pine-79-Bottle")
        self.target = f"/api/users/{self.owner.pk}/"
        self.inbox = f"/api/users/{self.fan.pk}/request/"
        self.client.force_authenticate(self.fan)

    def test_private_follow(self):
        self.assertEqual(self.client.post(self.target + "follow/").data["status"], "pending")
        self.assertEqual(self.client.post(self.target + "follow/").status_code, 200)
        self.assertEqual(self.client.get(self.target).data["followers_count"], 0)
        self.assertEqual(self.client.get(self.target + "followers/").status_code, 403)
        self.assertEqual(self.client.patch(self.target, {"bio": "x"}).status_code, 403)
        self.assertEqual(self.client.post(self.inbox).status_code, 404)
        self.client.force_authenticate(self.owner)
        self.assertEqual(self.client.get("/api/users/requests/").data["count"], 1)
        self.assertEqual(self.client.post(self.inbox).status_code, 200)
        self.client.force_authenticate(self.fan)
        self.assertEqual(self.client.get(self.target + "followers/").data["count"], 1)
        self.assertEqual(self.client.get(self.target).data["followers_count"], 1)
        self.assertEqual(self.client.delete(self.target + "follow/").status_code, 204)
        self.assertEqual(self.client.get(self.target + "followers/").status_code, 403)

    def test_decline_and_open_profile(self):
        self.client.post(self.target + "follow/")
        self.client.force_authenticate(self.owner)
        self.assertEqual(self.client.delete(self.inbox).status_code, 204)
        self.assertEqual(self.client.post(self.target + "follow/").status_code, 400)
        self.client.force_authenticate(self.fan)
        self.client.post(self.target + "follow/")
        self.client.force_authenticate(self.owner)
        result = self.client.patch(self.target, {"is_private": False}, format="json")
        self.assertEqual(result.data["followers_count"], 1)
        self.client.force_authenticate(self.fan)
        self.client.delete(self.target + "follow/")
        self.assertEqual(self.client.post(self.target + "follow/").data["status"], "accepted")

    def test_avatar_upload(self):
        self.client.force_authenticate(self.owner)
        data = BytesIO()
        Image.new("RGB", (8, 8)).save(data, "PNG")
        upload = SimpleUploadedFile("avatar.png", data.getvalue(), content_type="image/png")
        with TemporaryDirectory() as directory, override_settings(MEDIA_ROOT=directory):
            result = self.client.patch(self.target, {"avatar": upload}, format="multipart")
            self.assertEqual(result.status_code, 200)
            self.owner.refresh_from_db()
            self.assertTrue(self.owner.avatar.storage.exists(self.owner.avatar.name))
            invalid = SimpleUploadedFile("wrong.png", b"invalid", content_type="image/png")
            self.assertEqual(self.client.patch(self.target, {"avatar": invalid}, format="multipart").status_code, 400)

    def test_auth(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get("/api/users/me/").status_code, 401)
        payload = {"email": "Photo@Example.org", "username": "photo", "password": "spring-8572-Photo"}
        self.assertEqual(self.client.post("/api/auth/register/", payload).status_code, 201)
        payload["username"] = "duplicate"
        self.assertEqual(self.client.post("/api/auth/register/", payload).status_code, 400)
        tokens = self.client.post("/api/auth/login/", payload).data
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + tokens["access"])
        self.assertEqual(self.client.get("/api/users/me/").data["username"], "photo")
        self.assertIn("access", self.client.post("/api/auth/refresh/", {"refresh": tokens["refresh"]}).data)

    def test_content_constraints(self):
        expired = Story.objects.create(author=self.owner, file="old.jpg", media_type="photo",
                                       created_at=timezone.now() - timedelta(hours=25))
        self.assertFalse(Story.objects.filter(pk=expired.pk).exists())
        self.assertEqual(expired.expires_at - expired.created_at, timedelta(hours=24))
        p1, p2 = [Post.objects.create(author=self.owner) for _ in range(2)]
        parent = Comment.objects.create(post=p1, author=self.fan, text="Фото")
        with self.assertRaises(IntegrityError), transaction.atomic():
            Comment.objects.create(post=p2, author=self.owner, text="Ответ", parent=parent)

    def test_unique_reactions_and_carousel_positions(self):
        post = Post.objects.create(author=self.owner)
        for model in (Like, Bookmark):
            model.objects.create(post=post, user=self.fan)
            with self.assertRaises(IntegrityError), transaction.atomic():
                model.objects.create(post=post, user=self.fan)
        PostMedia.objects.create(post=post, file="first.jpg", media_type="photo", position=0)
        PostMedia.objects.create(post=post, file="second.mp4", media_type="video", position=1)
        with self.assertRaises(IntegrityError), transaction.atomic():
            PostMedia.objects.create(post=post, file="repeat.jpg", media_type="photo", position=1)
        self.assertEqual(self.client.get(self.target).data["posts_count"], 1)

    def test_cancel_pending_request(self):
        self.client.post(self.target + "follow/")
        self.assertEqual(self.client.delete(self.target + "follow/").status_code, 204)
        self.client.force_authenticate(self.owner)
        self.assertEqual(self.client.get("/api/users/requests/").data["count"], 0)
        self.assertEqual(self.client.post(self.inbox).status_code, 404)


class ConcurrentFollowTests(TransactionTestCase):
    def test_parallel_subscriptions_create_one_request(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier

        from django.db import close_old_connections, connections
        from rest_framework.test import APIClient

        owner = User.objects.create_user("owner", "owner@example.org", is_private=True)
        fan = User.objects.create_user("fan", "fan@example.org")
        start = Barrier(2, timeout=10)

        def subscribe(_):
            close_old_connections()
            try:
                client = APIClient()
                client.force_authenticate(fan)
                start.wait()
                return client.post(f"/api/users/{owner.pk}/follow/").status_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(subscribe, range(2))), [200, 201])
        self.assertEqual(owner.incoming.filter(status="pending").count(), 1)
