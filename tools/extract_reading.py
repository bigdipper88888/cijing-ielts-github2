# -*- coding: utf-8 -*-
"""Extract the 136 Reading Club entries + illustrations from the source PDF."""
import json
import os
import re
import sys

import fitz
from PIL import Image

PDF = r"D:\植保学院\英语\James_Reading_Club_Vocabulary_Vol01_OneWordPerPage.pdf"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG_DIR = os.path.join(ROOT, "assets", "img", "words")
DATA_DIR = os.path.join(ROOT, "tools", "build")
os.makedirs(IMG_DIR, exist_ok=True)
os.makedirs(DATA_DIR, exist_ok=True)

CJK = re.compile(r"[\u3400-\u9fff]")
LABEL_ROOT = "ROOT & MEMORY"
LABEL_SPEAK = "I E LT S S P E A K I N G"
LABEL_SYN = "S Y N O N Y M N OT E"
LABEL_END = "T H E R E A D I N G C L U B"


def clean(s):
    return re.sub(r"\s+", " ", s.replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')).strip()


def join_lines(lines, hyphen=True):
    out = ""
    for line in lines:
        line = line.strip()
        if not line:
            continue
        if not out:
            out = line
        elif hyphen and out.endswith("-") and not out.endswith(" -"):
            out = out + line
        else:
            out += " " + line
    out = clean(out)
    out = re.sub(r"\s+([，。；：、！？）])", r"\1", out)
    out = re.sub(r"([（])\s+", r"\1", out)
    return out


def parse_page(text):
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    # drop running heads / feet
    lines = [ln for ln in lines if ln not in (
        "T H E R E A D I N G C L U B", "James VOCABULARY · Vol. 01",
        "James English Studio", "爵士英语研习社 · Magazine Edition")]
    lines = [ln for ln in lines if not re.fullmatch(r"\d{2,3}", ln)]
    lines = [ln for ln in lines if not re.match(r"^No\.\s*\d+", ln)]
    if not lines:
        return None
    # first line should be number; word = up to first CJK line
    word_lines = []
    i = 0
    while i < len(lines) and not CJK.search(lines[i]):
        word_lines.append(lines[i])
        i += 1
    if not word_lines or i >= len(lines):
        return None
    word = join_lines(word_lines)
    word = re.sub(r"^(WO R D FA M I LY|F E AT U R E W O R D)\s*", "", word)
    word = re.sub(r"^.*?\b\d\s*/\s*\d\s+", "", word)
    word = re.sub(r"\s+\d\s*/\s*\d$", "", word).strip()
    def_lines = []
    while i < len(lines) and lines[i] != LABEL_ROOT:
        def_lines.append(lines[i])
        i += 1
    if i >= len(lines):
        return None
    i += 1
    root_lines = []
    while i < len(lines) and not lines[i].startswith(LABEL_SPEAK):
        root_lines.append(lines[i])
        i += 1
    if i >= len(lines):
        return None
    i += 1
    ex_lines = []
    while i < len(lines) and not lines[i].startswith(LABEL_SYN):
        ex_lines.append(lines[i])
        i += 1
    if i >= len(lines):
        return None
    i += 1
    syn_lines = []
    while i < len(lines) and not lines[i].startswith(LABEL_END):
        syn_lines.append(lines[i])
        i += 1
    definition = join_lines(def_lines)
    root = join_lines(root_lines)
    example = join_lines(ex_lines).strip('"“” ')
    syn = join_lines(syn_lines)
    return {
        "word": word,
        "cn": definition,
        "root": root,
        "example": example,
        "synNote": syn,
    }


def main():
    doc = fitz.open(PDF)
    entries = []
    for page_index in range(3, doc.page_count):
        text = doc[page_index].get_text()
        item = parse_page(text)
        if not item:
            continue
        num = len(entries) + 1
        item["id"] = "r%03d" % num
        item["no"] = num
        item["source"] = "reading"
        item["page"] = page_index + 1
        # illustration: largest image on the page
        images = doc[page_index].get_images(full=True)
        if images:
            best = None
            for info in images:
                xref = info[0]
                try:
                    raw = doc.extract_image(xref)
                except Exception:
                    continue
                area = raw.get("width", 0) * raw.get("height", 0)
                if best is None or area > best[0]:
                    best = (area, raw)
            if best:
                raw = best[1]
                ext = raw["ext"]
                tmp = os.path.join(DATA_DIR, "_tmp.%s" % ext)
                with open(tmp, "wb") as fh:
                    fh.write(raw["image"])
                im = Image.open(tmp).convert("RGB")
                # keep a crisp but light 3:2-ish rendition
                im.thumbnail((560, 560), Image.LANCZOS)
                out = os.path.join(IMG_DIR, "%s.webp" % item["id"])
                im.save(out, "WEBP", quality=70, method=6)
                os.remove(tmp)
                item["img"] = "assets/img/words/%s.webp" % item["id"]
        entries.append(item)
    out_json = os.path.join(DATA_DIR, "reading.json")
    with open(out_json, "w", encoding="utf-8") as fh:
        json.dump(entries, fh, ensure_ascii=False, indent=2)
    print("entries:", len(entries))
    print("with images:", sum(1 for e in entries if e.get("img")))
    print("image bytes:", sum(os.path.getsize(os.path.join(IMG_DIR, f)) for f in os.listdir(IMG_DIR)))
    for e in entries:
        print("%03d\t%s\t%s" % (e["no"], e["word"], e["cn"]))


if __name__ == "__main__":
    main()
