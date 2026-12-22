"""Verify the precise public-file set and the supplied reviewed manifest."""
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
public = root / "public_html"
expected = json.loads((root / "public-manifest.json").read_text(encoding="utf8"))
actual = {}
for p in public.rglob("*"):
    if p.is_symlink():
        raise SystemExit("Symbolic links not permitted in public source")
    if p.is_file():
        actual[p.relative_to(public).as_posix()] = hashlib.sha256(p.read_bytes()).hexdigest()
if actual != expected:
    raise SystemExit("Public file manifest mismatch")
print("PASS: %d exact public source files match manifest" % len(actual))
