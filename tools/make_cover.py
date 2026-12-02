# -*- coding: utf-8 -*-
"""Generate a 3:4 social cover for GitHub / Xiaohongshu."""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOT = os.path.join(ROOT, "docs", "preview-home.png")
OUT = os.path.join(ROOT, "docs", "social-cover.png")
W, H = 1080, 1440
PAPER = (247, 241, 231)
INK = (31, 59, 87)
ACCENT = (176, 82, 38)
GOLD = (201, 147, 69)
MUTED = (105, 118, 128)
NAVY = (20, 37, 52)

serif_cn = ImageFont.truetype(r"C:\Windows\Fonts\STZHONGS.TTF", 96)
serif_cn_s = ImageFont.truetype(r"C:\Windows\Fonts\STZHONGS.TTF", 52)
serif_en = ImageFont.truetype(r"C:\Windows\Fonts\georgia.ttf", 30)
serif_en_b = ImageFont.truetype(r"C:\Windows\Fonts\georgiab.ttf", 30)
sans = ImageFont.truetype(r"C:\Windows\Fonts\msyh.ttc", 26)
sans_s = ImageFont.truetype(r"C:\Windows\Fonts\msyh.ttc", 22)
sans_b = ImageFont.truetype(r"C:\Windows\Fonts\msyhbd.ttc", 26)
sans_xs = ImageFont.truetype(r"C:\Windows\Fonts\msyh.ttc", 18)

img = Image.new("RGB", (W, H), PAPER)
d = ImageDraw.Draw(img)

# warm paper tone + oversized editorial shapes
for y in range(H):
    t = y / H
    d.line([(0, y), (W, y)], fill=(
        int(247 - 8 * t), int(241 - 10 * t), int(231 - 12 * t)))

d.ellipse([790, -180, 1240, 270], fill=(216, 159, 120))
d.ellipse([840, -130, 1190, 220], fill=(193, 90, 50))
d.ellipse([-240, 1030, 320, 1590], fill=(231, 218, 198))

# top rule and kicker
d.line([70, 100, 1010, 100], fill=(31, 59, 87, 40), width=2)
d.text((70, 68), "THE READING CLUB", font=serif_en_b, fill=ACCENT)
d.text((70, 132), "LEARN FREELY  ·  IELTS 8+", font=serif_en, fill=MUTED)

# title
d.text((64, 230), "把雅思词汇，", font=serif_cn, fill=INK)
d.text((64, 350), "放进一幅画里。", font=serif_cn, fill=INK)

# subtitle
d.text((70, 500), "136 张杂志风例图，516 个高分表达。", font=sans, fill=(63, 83, 101))
d.text((70, 542), "自由背诵 · 左右滑动 · 8 分模板句。", font=sans, fill=(63, 83, 101))

# feature chips
chips = ["8 分模板句", "同义替换", "左右滑动", "跨设备同步"]
x, y = 70, 620
for c in chips:
    tw = d.textlength(c, font=sans_s)
    d.rounded_rectangle([x, y, x + tw + 34, y + 46], radius=23,
                        fill=(255, 253, 248), outline=(31, 59, 87, 30), width=2)
    d.text((x + 17, y + 10), c, font=sans_s, fill=INK)
    x += tw + 46

# stats
d.line([70, 720, 470, 720], fill=(31, 59, 87, 45), width=2)
for i, (num, label) in enumerate([("136", "例图词卡"), ("516", "高分表达"), ("20", "地道习语")]):
    bx = 70 + i * 145
    d.text((bx, 750), num, font=serif_cn_s, fill=ACCENT)
    d.text((bx, 812), label, font=sans_xs, fill=MUTED)

# phone screenshot with shadow, slightly tilted
shot = Image.open(SHOT).convert("RGB")
pw = 430
ph = int(shot.height * pw / shot.width)
shot = shot.resize((pw, ph), Image.LANCZOS)
mask = Image.new("L", (pw, ph), 0)
md = ImageDraw.Draw(mask)
md.rounded_rectangle([0, 0, pw, ph], radius=38, fill=255)
phone = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
phone.paste(shot, (0, 0), mask)
# inner border
bd = ImageDraw.Draw(phone)
bd.rounded_rectangle([0, 0, pw - 1, ph - 1], radius=38, outline=(255, 255, 255, 120), width=3)
phone = phone.rotate(-5, resample=Image.BICUBIC, expand=True)

shadow = Image.new("RGBA", (phone.width + 100, phone.height + 100), (0, 0, 0, 0))
sd = ImageDraw.Draw(shadow)
sd.rounded_rectangle([50, 60, 50 + phone.width, 60 + phone.height], radius=46, fill=(20, 37, 52, 110))
shadow = shadow.filter(ImageFilter.GaussianBlur(24))
px, py = 640, 520
img.paste(shadow, (px - 50, py - 40), shadow)
img.paste(phone, (px, py), phone)

# bottom note
d = ImageDraw.Draw(img)
d.text((70, 880), "“不是背一串中文，", font=serif_cn_s, fill=(70, 88, 104))
d.text((70, 946), "而是记住一个画面、", font=serif_cn_s, fill=(70, 88, 104))
d.text((70, 1012), "一句话。”", font=serif_cn_s, fill=(70, 88, 104))
d.text((70, 1110), "EACH CARD, A SCENE.", font=serif_en, fill=ACCENT)
d.text((70, 1248), "词境", font=serif_cn_s, fill=INK)
d.text((182, 1262), "IELTS 8+", font=serif_en_b, fill=ACCENT)
d.text((70, 1325), "GitHub Pages  ·  小红书小工具  ·  纯离线", font=sans_xs, fill=MUTED)
d.line([70, 1210, 500, 1210], fill=(31, 59, 87, 45), width=2)

img.save(OUT, "PNG")
print("wrote", OUT, img.size)
