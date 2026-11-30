# -*- coding: utf-8 -*-
"""Generate PNG app icons from the master SVG render."""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, "assets", "img")
src = Image.open(os.path.join(IMG, "icon-1024.png")).convert("RGBA")

for size in (512, 256, 192, 180, 64, 32):
    im = src.resize((size, size), Image.LANCZOS)
    im.save(os.path.join(IMG, "icon-%d.png" % size), "PNG")

# Opaque square version for avatars / platform icons that dislike transparency.
square = Image.new("RGB", (1024, 1024), (247, 241, 231))
inner = src.resize((896, 896), Image.LANCZOS)
square.paste(inner, (64, 64), inner)
square.save(os.path.join(IMG, "icon-square-1024.png"), "PNG")
square.resize((512, 512), Image.LANCZOS).save(os.path.join(IMG, "icon-square-512.png"), "PNG")

# Favicon (.ico with multiple sizes)
src.save(os.path.join(IMG, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])

print("generated")
for name in sorted(os.listdir(IMG)):
    if name.startswith("icon") or name.startswith("favicon"):
        print(name, os.path.getsize(os.path.join(IMG, name)))
