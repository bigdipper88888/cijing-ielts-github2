# -*- coding: utf-8 -*-
"""Build the Xiaohongshu mini-tool zip: index.html at archive root."""
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(os.path.dirname(ROOT), "cijing-ielts-minitool.zip")
ALLOWED = {".html", ".css", ".js", ".json", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".woff", ".woff2"}


def main():
    files = []
    files.append("index.html")
    for folder in ("assets",):
        base = os.path.join(ROOT, folder)
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames.sort()
            for name in sorted(filenames):
                full = os.path.join(dirpath, name)
                rel = os.path.relpath(full, ROOT).replace(os.sep, "/")
                ext = os.path.splitext(name)[1].lower()
                if ext == ".ico":
                    # .ico is a web/desktop favicon only; not a mini-tool asset type.
                    continue
                if ext not in ALLOWED:
                    raise SystemExit("disallowed file type: " + rel)
                if name.startswith("."):
                    continue
                files.append(rel)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel in files:
            z.write(os.path.join(ROOT, rel), rel)
    size = os.path.getsize(OUT)
    print("wrote", OUT)
    print("files", len(files), "bytes", size, "(%.2f MiB)" % (size / 1048576.0))
    with zipfile.ZipFile(OUT) as z:
        names = z.namelist()
        root_index = "index.html" in names
        nested = [n for n in names if n.endswith("/index.html") and n != "index.html"]
        print("root index:", root_index, "nested index:", nested)
        if not root_index:
            raise SystemExit("index.html must be at zip root")
        if size > 10 * 1024 * 1024:
            raise SystemExit("zip exceeds 10 MiB")


if __name__ == "__main__":
    main()
