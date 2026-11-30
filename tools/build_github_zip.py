# -*- coding: utf-8 -*-
"""Build a GitHub-ready source archive (repo root at archive root)."""
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(os.path.dirname(ROOT), "cijing-ielts-github.zip")
EXCLUDE_DIRS = {"node_modules", "__pycache__", "build"}
EXCLUDE_FILES = {".DS_Store"}


def main():
    files = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = sorted(d for d in dirnames if d not in EXCLUDE_DIRS)
        for name in sorted(filenames):
            if name in EXCLUDE_FILES or name.endswith(".pyc"):
                continue
            rel = os.path.relpath(os.path.join(dirpath, name), ROOT).replace(os.sep, "/")
            files.append(rel)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel in files:
            z.write(os.path.join(ROOT, rel), rel)
    with zipfile.ZipFile(OUT) as z:
        names = z.namelist()
        assert "index.html" in names
        assert "README.md" in names
        assert ".github/workflows/pages.yml" in names
        assert ".git/HEAD" in names
        assert ".git/refs/heads/main" in names
    print("wrote", OUT)
    print("files", len(files), "bytes", os.path.getsize(OUT), "(%.2f MiB)" % (os.path.getsize(OUT) / 1048576.0))
    print("root index:", "index.html" in names, "workflow:", ".github/workflows/pages.yml" in names, "git:", ".git/HEAD" in names)


if __name__ == "__main__":
    main()
