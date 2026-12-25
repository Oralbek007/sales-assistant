import json
import unittest
from pathlib import Path


def load(name):
    return json.loads(Path(f"webapp/data/{name}.json").read_text())


class Data(unittest.TestCase):
    def test_catalog(self):
        groups = load("objections")
        follow = load("followups")
        responses = [r for g in groups for r in g["responses"]]
        self.assertGreaterEqual(len({g["category"] for g in groups}), 25)
        self.assertGreaterEqual(len({s["category"] for s in follow}), 14)
        for group in groups:
            self.assertTrue(group["question"] and group["reasons"] and group["next"])
            self.assertGreaterEqual(len(group["responses"]), 6)
        for collection in [responses, follow]:
            self.assertGreaterEqual(len({s["message"] for s in collection}), 100)
            self.assertEqual({s["language"] for s in collection}, {"ru", "kk"})
        scripts = responses + follow
        self.assertEqual(len(scripts), len({s["id"] for s in scripts}))
        for s in scripts:
            self.assertTrue(s["tone"] and s["audience"] and s["message"])
        self.assertTrue(load("company")["name"])
