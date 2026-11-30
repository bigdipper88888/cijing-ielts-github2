# -*- coding: utf-8 -*-
import os
from PIL import Image

d = r"C:\Users\winni\Documents\deepseek-harness\default-workspace\ielts-word-studio\assets\img\words"
bad = []
for f in sorted(os.listdir(d)):
    p = os.path.join(d, f)
    try:
        im = Image.open(p)
        im.load()
        if im.width < 10 or im.height < 10:
            bad.append((f, "small", im.size))
    except Exception as e:
        bad.append((f, str(e)))
print("bad", bad)
print("count", len(os.listdir(d)))
