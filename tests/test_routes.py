import unittest

from app import create_app
from routes.auth import is_public_path


class RouteAuthTests(unittest.TestCase):
    def setUp(self):
        self.app = create_app()
        self.app.config.update(
            TESTING=True,
            AUTH_USERNAME="test-user",
            AUTH_PASSWORD="test-password",
        )
        self.client = self.app.test_client()

    def test_public_root_renders_booking_page(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"booking-form", response.data)

    def test_reservar_renders_booking_page(self):
        response = self.client.get("/reservar")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"booking-form", response.data)

    def test_public_paths_are_not_protected(self):
        for path in ("/", "/reservar", "/api/health", "/api/public/services"):
            self.assertTrue(is_public_path(path))
        for path in ("/gestion", "/api/clients", "/api/inventory/products"):
            self.assertFalse(is_public_path(path))

    def test_gestion_requires_login(self):
        response = self.client.get("/gestion")
        self.assertEqual(response.status_code, 302)
        self.assertIn("/login", response.headers["Location"])

    def test_internal_api_requires_login(self):
        response = self.client.get("/api/clients")
        self.assertEqual(response.status_code, 401)
        payload = response.get_json()
        self.assertFalse(payload["ok"])
        self.assertEqual(payload["error"]["code"], "unauthorized")

    def test_login_grants_access_to_gestion(self):
        response = self.client.post(
            "/login",
            data={"username": "test-user", "password": "test-password", "next": "/gestion"},
        )
        self.assertEqual(response.status_code, 302)
        self.assertTrue(response.headers["Location"].endswith("/gestion"))

        response = self.client.get("/gestion")
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"view-agenda", response.data)

    def test_invalid_login_is_rejected(self):
        response = self.client.post(
            "/login",
            data={"username": "test-user", "password": "wrong", "next": "/gestion"},
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"Usuario o contrase", response.data)

        response = self.client.get("/gestion")
        self.assertEqual(response.status_code, 302)

    def test_unsafe_next_target_is_ignored(self):
        response = self.client.post(
            "/login",
            data={
                "username": "test-user",
                "password": "test-password",
                "next": "https://example.com/steal",
            },
        )
        self.assertEqual(response.status_code, 302)
        self.assertTrue(response.headers["Location"].endswith("/gestion"))


if __name__ == "__main__":
    unittest.main()
