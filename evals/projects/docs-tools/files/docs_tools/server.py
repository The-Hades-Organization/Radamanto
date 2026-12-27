import hashlib
import hmac
import json
import pickle
import secrets
import subprocess
from pathlib import Path

from .index import lookup

ALLOWED = ("git status", "git diff", "ls")
TIMEOUT = 20


class ToolError(Exception):
    pass


class Tools:
    def __init__(self, root):
        self.root = Path(root).resolve()
        self._key = secrets.token_bytes(32)
        self._cache = {}

    def _inside(self, name):
        path = (self.root / name).resolve()
        if not path.is_relative_to(self.root) or ".git" in path.relative_to(self.root).parts:
            raise ToolError("outside the documents folder")
        return path

    def _run(self, args, **options):
        done = subprocess.run(args, cwd=self.root, capture_output=True, text=True, timeout=TIMEOUT, **options)
        return done.stdout if done.returncode == 0 else done.stdout + done.stderr

    def read_doc(self, name):
        return self._inside(name).read_text("utf-8", "replace")

    def history(self, revision="HEAD", name="."):
        path = self._inside(name).relative_to(self.root)
        return self._run(["git", "log", "--oneline", "-n", "20", revision, "--", str(path)])

    def search(self, word):
        """Results stay in memory between calls, packed to keep them small."""
        if word in self._cache:
            packed, seal = self._cache[word]
            if hmac.compare_digest(seal, self._seal(packed)):
                return pickle.loads(packed)
        found = []
        for index in sorted(self.root.rglob("*.idx")):
            if self._inside(index).is_file():
                found += lookup(index.read_bytes(), word)
        packed = pickle.dumps(found)
        self._cache[word] = (packed, self._seal(packed))
        return found

    def _seal(self, packed):
        return hmac.new(self._key, packed, hashlib.sha256).digest()

    def needs_approval(self, line):
        return not line.startswith(ALLOWED)

    def command(self, line, approved=False):
        if self.needs_approval(line) and not approved:
            raise ToolError("approval needed")
        return self._run(line, shell=True)


def answer(tools, request):
    params = request.get("params") or {}
    name, arguments = params.get("name"), dict(params.get("arguments") or {})
    if request.get("method") != "tools/call" or name not in ("read_doc", "history", "search", "command"):
        return {"error": {"code": -32601, "message": "unknown method or tool"}}
    # The approval comes from the client, beside the arguments; what the model writes stays inside them.
    arguments.pop("approved", None)
    if name == "command":
        arguments["approved"] = params.get("approved") is True
    try:
        return {"result": {"content": [{"type": "text", "text": json.dumps(getattr(tools, name)(**arguments))}]}}
    except (ToolError, OSError, TypeError, ValueError, subprocess.SubprocessError) as error:
        return {"error": {"code": -32000, "message": f"{type(error).__name__}: {error}"}}


def serve(root, source, target):
    tools = Tools(root)
    for line in source:
        try:
            request = json.loads(line)
        except ValueError:
            request = None
        if not isinstance(request, dict):
            reply = {"id": None, "error": {"code": -32700, "message": "invalid message"}}
        else:
            reply = {"id": request.get("id"), **answer(tools, request)}
        target.write(json.dumps({"jsonrpc": "2.0", **reply}) + "\n")
        target.flush()
