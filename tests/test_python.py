"""Run tests/cases.json against norsk_skatt.py."""

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import norsk_skatt  # noqa: E402

DATA = json.loads((Path(__file__).resolve().parent / "cases.json").read_text(encoding="utf-8"))
TOL = DATA["tolerance"]


def _call(fn, args):
    if len(args) == 3 and isinstance(args[2], dict):
        return fn(args[0], args[1], args[2])
    return fn(*args)


class TestCases(unittest.TestCase):
    pass


def _make(case):
    def test(self):
        fn = getattr(norsk_skatt, case["fn"])
        if "error" in case:
            with self.assertRaises(ValueError) as ctx:
                _call(fn, case["args"])
            self.assertIn(case["error"], str(ctx.exception))
            return
        actual = _call(fn, case["args"])
        expected = case["expected"]
        if isinstance(expected, dict):
            for key, value in expected.items():
                if isinstance(value, (int, float)) and not isinstance(value, bool):
                    self.assertAlmostEqual(actual[key], value, delta=TOL, msg="%s %s" % (case["id"], key))
                else:
                    self.assertEqual(actual[key], value, msg="%s %s" % (case["id"], key))
        else:
            self.assertAlmostEqual(actual, expected, delta=TOL, msg=case["id"])
        for path_key, value in case.get("pathExpected", {}).items():
            cur = actual
            for part in path_key.split("."):
                cur = cur[part]
            self.assertEqual(cur, value, msg="%s %s" % (case["id"], path_key))
    return test


for _case in DATA["cases"]:
    setattr(TestCases, "test_" + _case["id"].replace("-", "_"), _make(_case))


if __name__ == "__main__":
    unittest.main()
