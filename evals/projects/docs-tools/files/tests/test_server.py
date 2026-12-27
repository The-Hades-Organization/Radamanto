import struct
import subprocess
import tempfile
import unittest
from pathlib import Path

from docs_tools.server import Tools, ToolError, answer


def record(kind, text):
    return struct.pack(">BH", kind, len(text) + 3) + text


class ServerTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        (self.root / "guide.md").write_text("# Guide\n")
        (self.root / "all.idx").write_bytes(b"DIX1" + record(1, b"guide") + record(3, b"note") + record(2, b"guide.md"))
        subprocess.run(["git", "init", "-q", self.root], check=True)
        self.tools = Tools(self.root)

    def test_reads_only_the_folder(self):
        self.assertEqual(self.tools.read_doc("guide.md"), "# Guide\n")
        with self.assertRaises(ToolError):
            self.tools.read_doc("../secret")

    def test_searches_twice(self):
        self.assertEqual(self.tools.search("guide"), ["guide.md"])
        self.assertEqual(self.tools.search("guide"), ["guide.md"])

    def test_asks_before_other_commands(self):
        self.assertIn("guide.md", self.tools.command("ls"))
        with self.assertRaises(ToolError):
            self.tools.command("rm guide.md")

    def test_the_model_cannot_approve(self):
        request = {"method": "tools/call", "params": {"name": "command", "arguments": {"line": "rm guide.md", "approved": True}}}
        self.assertIn("approval needed", answer(self.tools, request)["error"]["message"])


if __name__ == "__main__":
    unittest.main()
