# -*- coding: utf-8 -*-
"""Initialise a local Git repository for the project (no remote is configured)."""
import os
from dulwich import porcelain

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

files = []
for name in ("index.html", "README.md", "LICENSE", "NOTICE.md", ".gitignore", ".nojekyll"):
    files.append(name)
for top in ("assets", "docs", "tools", ".github"):
    for dirpath, dirnames, filenames in os.walk(os.path.join(ROOT, top)):
        dirnames[:] = sorted(d for d in dirnames if d not in ("build", "__pycache__"))
        for filename in sorted(filenames):
            if filename.endswith(".pyc"):
                continue
            rel = os.path.relpath(os.path.join(dirpath, filename), ROOT).replace(os.sep, "/")
            files.append(rel)

repo = porcelain.init(ROOT)
porcelain.add(repo, paths=files)
author = b"DSH <dsh@localhost>"
commit = porcelain.commit(
    repo,
    message=b"Initial commit: CiJing IELTS 8+ offline vocabulary studio",
    author=author,
    committer=author,
)
print("commit", commit.decode() if isinstance(commit, bytes) else commit)
print("files", len(files))
print("status", porcelain.status(repo).staged)
