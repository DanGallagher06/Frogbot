"""Build the store package: dist/frogbot-<version>.zip.

    python tools/package.py

The zip holds only what the extension needs at run time: manifest.json, background.js and the
content/, shared/, popup/ and pages/ folders, plus the files in assets/ that something loads
(the manifest's icons, and the images the pages show, such as the welcome page's demo GIF).
Tests, tools, test pages, docs, the website, store images and dev files never go in.

Before writing the zip it checks that:
- every file the manifest names, and every script and stylesheet shared/release.js injects, is in it;
- every relative src/href in the packaged pages and every url() in their stylesheets resolves to
  a packaged file;
- no packaged script contains a backspace character (a heredoc accident) or loads remote code.
It prints the zip's size and file list.
"""

import json
import pathlib
import re
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
FOLDERS = ("content", "shared", "popup", "pages")
TOP_FILES = ("manifest.json", "background.js")
SKIP_NAMES = {".DS_Store", "Thumbs.db", "desktop.ini"}
SKIP_SUFFIXES = {".map", ".md", ".py", ".pyc", ".swp", ".orig", ".bak"}

REF = re.compile(r"""(?:src|href)\s*=\s*["']([^"'#?]+)""", re.I)
CSS_URL = re.compile(r"""url\(\s*["']?([^"')#?]+)""", re.I)
REMOTE_CODE = re.compile(r"""<script[^>]+src\s*=\s*["']https?:|importScripts\(\s*["']https?:|\beval\(|new Function\(""", re.I)


def fail(message):
    print(f"package: {message}", file=sys.stderr)
    sys.exit(1)


def wanted(path):
    return path.is_file() and path.name not in SKIP_NAMES and path.suffix.lower() not in SKIP_SUFFIXES


def manifest_paths(manifest):
    paths = set()
    for size_map in (manifest.get("icons", {}), manifest.get("action", {}).get("default_icon", {})):
        paths.update(size_map.values())
    if "background" in manifest:
        paths.add(manifest["background"]["service_worker"])
    for key in (("action", "default_popup"), ("options_ui", "page")):
        value = manifest.get(key[0], {}).get(key[1])
        if value:
            paths.add(value)
    return paths


def references(rel, text):
    """Relative paths a packaged page, script or stylesheet loads, resolved from the package root."""
    base = pathlib.PurePosixPath(rel).parent
    found = []
    pattern_list = [REF, CSS_URL] if rel.endswith((".html", ".css")) else []
    for pattern in pattern_list:
        for target in pattern.findall(text):
            if re.match(r"^(?:[a-z]+:|//|#)", target, re.I) or not target.strip():
                continue
            parts = []
            for part in (base / target).parts:
                if part == "..":
                    if not parts:
                        fail(f"{rel} points outside the package: {target}")
                    parts.pop()
                elif part != ".":
                    parts.append(part)
            found.append("/".join(parts))
    return found


def main():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    files = set(TOP_FILES)
    for folder in FOLDERS:
        files.update(p.relative_to(ROOT).as_posix() for p in (ROOT / folder).rglob("*") if wanted(p))

    # The scripts and stylesheet release.js injects.
    release = (ROOT / "shared" / "release.js").read_text(encoding="utf-8")
    injected = set(re.findall(r'"((?:content|shared)/[\w.-]+\.(?:js|css))"', release))

    # Assets: only those something loads (the manifest, or a packaged page or stylesheet).
    needed = manifest_paths(manifest) | injected
    for rel in sorted(files):
        if rel.endswith((".html", ".css")):
            needed.update(references(rel, (ROOT / rel).read_text(encoding="utf-8")))
    files.update(p for p in needed if p.startswith("assets/"))

    missing = sorted(p for p in needed if p not in files or not (ROOT / p).is_file())
    if missing:
        fail("missing from the package: " + ", ".join(missing))

    for rel in sorted(files):
        if rel.endswith((".js", ".html", ".css", ".json")):
            text = (ROOT / rel).read_text(encoding="utf-8")
            if "\x08" in text:
                fail(f"{rel} contains a backspace character")
            if REMOTE_CODE.search(text):
                fail(f"{rel} looks like it loads or evaluates code: {REMOTE_CODE.search(text).group(0)}")

    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    out = dist / f"frogbot-{version}.zip"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for rel in sorted(files):
            info = zipfile.ZipInfo(rel, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zf.writestr(info, (ROOT / rel).read_bytes())

    total = sum((ROOT / rel).stat().st_size for rel in files)
    print(f"{out.relative_to(ROOT).as_posix()}: {out.stat().st_size / 1024:.1f} KB zipped, "
          f"{total / 1024:.1f} KB unpacked, {len(files)} files")
    for rel in sorted(files):
        print(f"  {rel:40} {(ROOT / rel).stat().st_size / 1024:8.1f} KB")


if __name__ == "__main__":
    main()
