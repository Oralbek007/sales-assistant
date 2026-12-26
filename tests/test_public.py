import re
import unittest
from pathlib import Path


class PublicFiles(unittest.TestCase):
    def test_public_bundle(self):
        root = Path("webapp")
        allowed = {
            "index.html", "assets/logo.svg", "css/style.css",
            "js/dialogue.js", "js/ai.js", "js/app.js", "js/scripts.js", "js/storage.js",
            "js/search.js", "js/telegram.js",
            "data/company.json", "data/followups.json", "data/objections.json",
        }
        files = set()
        for path in root.rglob("*"):
            self.assertFalse(path.is_symlink(), path)
            if path.is_file():
                files.add(path.relative_to(root).as_posix())
                content = path.read_text(encoding="utf-8")
                for pattern in (
                    r"(?i)localhost|127\.0\.0\.1|0\.0\.0\.0|file://",
                    r"(?i)BOT_TOKEN|API_KEY|BEGIN .*PRIVATE KEY|github_pat_|ghp_",
                    r"\d{6,}:[A-Za-z0-9_-]{30,}",
                ):
                    self.assertIsNone(re.search(pattern, content), path)
        self.assertEqual(files, allowed)
