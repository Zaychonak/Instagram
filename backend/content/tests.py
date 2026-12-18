from io import BytesIO
from tempfile import TemporaryDirectory

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework.test import APITestCase

from users.models import User


class ContentTests(APITestCase):
    def setUp(self):
        self.author = User.objects.create_user("test-photo", "photo@example.test", is_private=True)
        self.reader = User.objects.create_user("reader", "reader@example.test")
        self.client.force_authenticate(self.author)
        media = TemporaryDirectory()
        self.addCleanup(media.cleanup)
        self.enterContext(override_settings(MEDIA_ROOT=media.name))

    def photo(self):
        file = BytesIO()
        Image.new("RGB", (4, 4)).save(file, "JPEG")
        return SimpleUploadedFile("test.jpg", file.getvalue(), "image/jpeg")

    def test_carousel_and_privacy(self):
        created = self.client.post("/api/drf/posts/", {"files": [self.photo(), self.photo()], "caption": "Test"})
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual([m["order"] for m in created.data["media"]], [0, 1])
        url = f"/api/drf/posts/{created.data['id']}/"
        self.assertEqual(self.client.put(url+"bookmark/").status_code, 200)
        self.assertEqual(self.client.get("/api/drf/posts/?saved=1").data["count"], 1)
        root = self.client.post(url+"comments/", {"text": "Hello"})
        reply = self.client.post(url+"comments/", {"text":"Reply", "parent":root.data["id"]})
        self.assertEqual(reply.data["parent"], root.data["id"])
        self.assertEqual(self.client.patch(url, {"location":"Душанбе"}).data["location"], "Душанбе")
        self.client.force_authenticate(self.reader)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.delete(url).status_code, 404)
        self.client.force_authenticate(self.author)
        self.assertEqual(self.client.delete(url).status_code, 204)

    def test_story_visibility(self):
        r = self.client.post("/api/drf/stories/", {"file": self.photo()})
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(len(self.client.get("/api/drf/stories/").data), 1)
        self.client.force_authenticate(self.reader)
        self.assertEqual(self.client.get("/api/drf/stories/").data, [])
