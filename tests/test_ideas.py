import unittest
from contextlib import contextmanager
from unittest.mock import patch

from app import create_app
from routes.auth import is_public_path
from routes.ideas import detect_image_mime, validate_image_bytes
from utils import ApiError


class FakeCursor:
    def __init__(self):
        self.sql = ""
        self.params = None

    def execute(self, sql, params=None):
        self.sql = sql
        self.params = params

    def fetchall(self):
        return [{
            "id": 1,
            "title": "Manicura francesa",
            "category": "manicura",
            "description": "Diseño clásico",
            "image_path": "uploads/ideas/test.jpg",
            "service_id": None,
            "sort_order": 0,
            "is_active": 1,
            "created_at": "2026-12-19 10:00:00",
            "service_name": None,
            "service_price": None,
        }]


class IdeasRouteTests(unittest.TestCase):
    def setUp(self):
        self.app = create_app()
        self.app.config.update(
            TESTING=True,
            AUTH_USERNAME="test-user",
            AUTH_PASSWORD="test-password",
        )
        self.client = self.app.test_client()

    def test_public_ideas_page_renders_with_clean_navigation(self):
        response = self.client.get("/ideas")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b'id="ideas-gallery"', response.data)
        self.assertIn(b'href="/reservar"', response.data)
        self.assertIn(b'href="/ideas"', response.data)
        self.assertIn(b"Ver ideas", response.data)
        self.assertNotIn(b'href="/gestion"', response.data)

    def test_booking_header_links_to_ideas_and_reserve(self):
        for path in ("/", "/reservar"):
            response = self.client.get(path)
            self.assertEqual(response.status_code, 200)
            self.assertIn(b'href="/reservar"', response.data)
            self.assertIn(b'href="/ideas"', response.data)
            self.assertNotIn(b'href="/gestion"', response.data)

    def test_reservar_prefills_service_and_idea_reference(self):
        response = self.client.get(
            "/reservar?service_id=2&idea_title=Manicura%20semipermanente"
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn(b'data-service-id="2"', response.data)
        self.assertIn(b'data-idea-title="Manicura semipermanente"', response.data)

    def test_public_ideas_api_and_routes_are_public(self):
        self.assertTrue(is_public_path("/ideas"))
        self.assertTrue(is_public_path("/api/ideas"))
        self.assertTrue(is_public_path("/api/ideas", "GET"))
        self.assertFalse(is_public_path("/api/ideas", "POST"))
        self.assertFalse(is_public_path("/api/ideas/manage"))

    def test_public_ideas_api_returns_only_active_rows(self):
        cursor = FakeCursor()

        @contextmanager
        def fake_db_cursor():
            yield cursor

        with patch("routes.ideas.db_cursor", fake_db_cursor):
            response = self.client.get("/api/ideas")
        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertTrue(payload["ok"])
        self.assertEqual(len(payload["data"]), 1)
        self.assertEqual(payload["data"][0]["image_url"], "/static/uploads/ideas/test.jpg")
        self.assertIn("is_active = 1", cursor.sql)

    def test_admin_ideas_endpoints_require_login(self):
        requests = [
            ("get", "/api/ideas/manage", {}),
            ("post", "/api/ideas/manage", {}),
            ("put", "/api/ideas/manage/1", {}),
            ("patch", "/api/ideas/manage/1/toggle", {}),
            ("delete", "/api/ideas/manage/1", {}),
        ]
        for method, path, kwargs in requests:
            response = getattr(self.client, method)(path, **kwargs)
            self.assertEqual(response.status_code, 401, f"{method.upper()} {path}")
            payload = response.get_json()
            self.assertFalse(payload["ok"])
            self.assertEqual(payload["error"]["code"], "unauthorized")

    def test_gestion_includes_ideas_tab_at_sidebar_level(self):
        self.client.post(
            "/login",
            data={"username": "test-user", "password": "test-password", "next": "/gestion"},
        )
        response = self.client.get("/gestion")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b'data-view="ideas"', response.data)
        self.assertIn(b'id="view-ideas"', response.data)
        self.assertIn(b'id="ideas-new"', response.data)


class IdeaImageValidationTests(unittest.TestCase):
    def test_detects_real_image_mime_from_magic_bytes(self):
        self.assertEqual(detect_image_mime(b"\xff\xd8\xff\xe0rest")[0], "image/jpeg")
        self.assertEqual(detect_image_mime(b"\x89PNG\r\n\x1a\nrest")[0], "image/png")
        self.assertEqual(detect_image_mime(b"RIFF\x00\x00\x00\x00WEBPdata")[0], "image/webp")
        self.assertIsNone(detect_image_mime(b"not an image")[0])

    def test_accepts_matching_extensions_and_canonical_output(self):
        self.assertEqual(
            validate_image_bytes(b"\xff\xd8\xff\xe0rest", "foto.JPEG"), ".jpg"
        )
        self.assertEqual(
            validate_image_bytes(b"\x89PNG\r\n\x1a\nrest", "foto.png"), ".png"
        )
        self.assertEqual(
            validate_image_bytes(b"RIFF\x00\x00\x00\x00WEBPdata", "foto.webp"), ".webp"
        )

    def test_rejects_unsupported_extension_fake_mime_and_mismatch(self):
        with self.assertRaises(ApiError):
            validate_image_bytes(b"\x89PNG\r\n\x1a\nrest", "foto.gif")
        with self.assertRaises(ApiError):
            validate_image_bytes(b"texto plano", "foto.png")
        with self.assertRaises(ApiError):
            validate_image_bytes(b"\x89PNG\r\n\x1a\nrest", "foto.jpg")

    def test_rejects_oversized_images(self):
        with patch("routes.ideas.MAX_IMAGE_BYTES", 8):
            with self.assertRaises(ApiError):
                validate_image_bytes(b"\x89PNG\r\n\x1a\nresto", "foto.png")


if __name__ == "__main__":
    unittest.main()
