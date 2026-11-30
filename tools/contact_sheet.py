# -*- coding: utf-8 -*-
from PIL import Image, ImageDraw
import os

d = r"C:\Users\winni\Documents\deepseek-harness\default-workspace\ielts-word-studio\assets\img\words"
files = sorted(os.listdir(d))
tw, th = 220, 130
cols, rows = 6, 6
per = cols * rows
outd = r"C:\Users\winni\Documents\deepseek-harness\default-workspace\ielts-word-studio\tools\build"
os.makedirs(outd, exist_ok=True)
for pg in range(0, len(files), per):
    chunk = files[pg:pg + per]
    sheet = Image.new("RGB", (cols * tw, rows * (th + 24)), "#f4efe4")
    dr = ImageDraw.Draw(sheet)
    for i, f in enumerate(chunk):
        im = Image.open(os.path.join(d, f)).convert("RGB")
        im.thumbnail((tw - 8, th - 8))
        x = (i % cols) * tw + 4
        y = (i // cols) * (th + 24) + 4
        sheet.paste(im, (x, y))
        dr.rectangle([x, y + th - 20, x + 72, y + th], fill="#1f3b57")
        dr.text((x + 5, y + th - 18), f[:3], fill="white")
    sheet.save(os.path.join(outd, "sheet%d.jpg" % (pg // per + 1)), quality=85)
print("ok")
