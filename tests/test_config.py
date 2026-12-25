import os
import unittest
from unittest.mock import AsyncMock, patch
from bot.config import settings
from bot.handlers.start import start


class Config(unittest.IsolatedAsyncioTestCase):
    @patch("bot.config.load_dotenv")
    def test_settings(self, _):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaisesRegex(ValueError, "BOT_TOKEN"):
                settings()
            os.environ["BOT_TOKEN"] = "123:test"
            for url in ["", "http://example.com", "https://localhost"]:
                os.environ["WEBAPP_URL"] = url
                with self.assertRaisesRegex(ValueError, "WEBAPP_URL"):
                    settings()
            os.environ["WEBAPP_URL"] = "https://example.com"
            self.assertEqual(settings()[1], os.environ["WEBAPP_URL"])

    async def test_button(self):
        msg = AsyncMock()
        await start(msg, "https://example.com")
        button = msg.answer.call_args.kwargs["reply_markup"].inline_keyboard[0][0]
        self.assertEqual(button.web_app.url, "https://example.com")
