#!/usr/bin/env python3
"""Package the Windows x64 app with the official pinned runtime; no installer."""
import argparse
import hashlib
import shutil
import tempfile
import urllib.request
import zipfile
from pathlib import Path

VERSION = "v24.23.0"
ORIGIN = f"https://nodejs.org/dist/{VERSION}"
FILES = {
    "node.exe": (f"{ORIGIN}/win-x64/node.exe", "1a86b01b32f129527aaf4226c334a8f75a0d318fd021c9f05112f3b8bac08c25"),
    "LICENSE": (f"https://raw.githubusercontent.com/nodejs/node/{VERSION}/LICENSE", "0d3371e921ea91519c5fb046f169eb2fb3ac3a9cee53d06a7e87604425dc491b"),
    "SHASUMS256.txt": (f"{ORIGIN}/SHASUMS256.txt", "bdaee3deee3888f38919f4cea42986c9a23310fd2c76382f7361ab79854f41b4"),
}
LAUNCHERS = [
    "Start Ashen Realms.cmd", "Host Ashen Realms Multiplayer.cmd",
    "Stage Ashen Transfer.cmd", "Sync Ashen GitHub Saves.cmd", "Set Up Ashen GitHub Saves.cmd",
]
ROOT = Path(__file__).resolve().parent.parent

def checksum(path):
    with path.open("rb") as data:
        return hashlib.file_digest(data, "sha256").hexdigest()

def obtain(cache):
    cache.mkdir(parents=True, exist_ok=True)
    for name, (url, expected) in FILES.items():
        path = cache / name
        if path.exists() and checksum(path) == expected:
            continue
        with tempfile.NamedTemporaryFile(dir=cache, delete=False) as part:
            staged = Path(part.name)
            try:
                with urllib.request.urlopen(url, timeout=90) as response:
                    shutil.copyfileobj(response, part)
                part.flush()
                if checksum(staged) != expected:
                    raise ValueError(f"Checksum mismatch for {name}")
            except BaseException:
                staged.unlink(missing_ok=True)
                raise
        staged.replace(path)
    return cache

def package(dest, runtime):
    dest.parent.mkdir(parents=True, exist_ok=True)
    files = [ROOT / name for name in ("package.json", "host.env.example", "GitHub Backup - Start Here.txt", "drizzle/0000_live.sql")]
    for name in ("public", "campaign", "worker"):
        files += [p for p in (ROOT / name).rglob("*") if p.is_file() and p.suffix in {".html",".css",".mjs",".md",".json"}]
    files += list(ROOT.glob("test*.mjs"))
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as out:
        for path in sorted(files):
            out.write(path, path.relative_to(ROOT))
        for name in LAUNCHERS:
            out.writestr(name, (ROOT / name).read_text(encoding="utf8").replace("\n", "\r\n").encode("ascii"))
        guide = (ROOT / "campaign/releases/local-multiplayer.md").read_text(encoding="utf8")
        out.writestr("START HERE.txt", guide.replace("**", "").replace("`", "").replace("\n", "\r\n"))
        for filename in FILES:
            out.write(runtime / filename, "runtime/" + filename)
        out.writestr("runtime/SOURCE.txt", "\n".join(f"{name}  {digest}  {url}" for name, (url, digest) in FILES.items()) + "\n")
    with zipfile.ZipFile(dest) as out:
        bad = out.testzip()
        if bad:
            raise ValueError(f"Archive verification failed on {bad}")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path, default=ROOT / "dist/node-windows-cache")
    parser.add_argument("--output", type=Path, default=ROOT / "dist/Ashen Realms - Windows Portable.zip")
    args = parser.parse_args()
    package(args.output, obtain(args.cache))
    print(f"{args.output.name}: {args.output.stat().st_size:,} bytes")
