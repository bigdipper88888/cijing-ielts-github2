# -*- coding: utf-8 -*-
"""Merge the four source decks into one app data file."""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, r"C:\Users\winni\Documents\deepseek-harness\default-workspace\雅思口语复习\tools")

import bank_data as B
from examples_a import EXAMPLES_A
from examples_b import EXAMPLES_B
from examples_c import EXAMPLES_C
from examples_idioms import EXAMPLES_IDIOMS
from data_meta import (CATEGORIES, READING_CATEGORY, THEME_CATEGORY, THEME_CN,
                       IDIOMS, READING_SYNONYMS, PHRASE_IPA)
from long_examples import LONG_EXAMPLES

BUILD = os.path.join(ROOT, "tools", "build")
OUT = os.path.join(ROOT, "assets", "data.js")
CJK = re.compile(r"[\u3400-\u9fff]")


def clean_text(s):
    s = (s or "").replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
    s = s.replace("T H E R E A D I N G C L U B", "")
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"\s+([，。；：、！？])", r"\1", s)
    return s.strip()


def load_reading():
    with open(os.path.join(BUILD, "reading.json"), encoding="utf-8") as f:
        rows = json.load(f)
    with open(os.path.join(BUILD, "phonetics.json"), encoding="utf-8") as f:
        phon = json.load(f)
    entries = []
    for row in rows:
        no = row["no"]
        word = clean_text(row["word"])
        note = clean_text(row.get("synNote", ""))
        if note in ("是过重工作量", "information 是套取信息"):
            note = ""
        syn = READING_SYNONYMS.get(word, [])
        if not syn and note:
            # Pull the English near-neighbour out of notes such as "scarce 指供应不足"
            m = re.search(r"\b([A-Za-z][A-Za-z\- ]{1,30}?)\s*(?:更|指|强调|是|用于|多用于)", note)
            if m:
                syn = [m.group(1).strip()]
        if word == "consortium":
            syn = ["syndicate", "alliance", "consortium of companies"]
        entry = {
            "id": row["id"],
            "kind": "word",
            "word": word,
            "cn": clean_text(row["cn"]),
            "phonetic": phon.get(row["word"], "") or PHRASE_IPA.get(word, ""),
            "category": READING_CATEGORY.get(no, "society"),
            "source": "reading",
            "sourceLabel": "阅读词库 Vol.01",
            "scene": row.get("img", ""),
            "root": clean_text(row.get("root", "")),
            "examples": [clean_text(row.get("example", ""))],
            "syn": syn,
            "synNote": note,
            "tag": "READING CLUB · %03d" % no,
            "band": 8,
        }
        entries.append(entry)
    return entries


def parse_examples(d):
    # The existing banks use ** around the target phrase.
    return [clean_text(v[0]) for v in d.values() if v]


def load_expressions():
    all_examples = {}
    for block in (EXAMPLES_A, EXAMPLES_B, EXAMPLES_C):
        all_examples.update(block)
    entries = []
    idx = 0
    for theme, day, topic_cn, prompt_cn, items in B.DAYS:
        cat = THEME_CATEGORY.get(theme, "society")
        for word, cn in items:
            idx += 1
            examples = all_examples.get(word)
            if not examples:
                examples = []
            else:
                examples = list(examples)
            entries.append({
                "id": "s%03d" % idx,
                "kind": "expression",
                "word": word,
                "cn": cn,
                "phonetic": "",
                "category": cat,
                "source": "speak",
                "sourceLabel": "SPEAK 30天",
                "scene": "",
                "root": "",
                "examples": [clean_text(x) for x in examples],
                "syn": [],
                "synNote": "",
                "tag": "%s · %s" % (theme, day.replace("DAY ", "D")),
                "topic": "%s · %s" % (topic_cn, prompt_cn),
                "band": 8,
            })
    return entries


def load_idioms():
    entries = []
    for i, (word, examples) in enumerate(EXAMPLES_IDIOMS.items(), 1):
        cn, syn, note = IDIOMS.get(word, ("", [], ""))
        entries.append({
            "id": "i%02d" % i,
            "kind": "idiom",
            "word": word,
            "cn": cn,
            "phonetic": "",
            "category": "idioms",
            "source": "idioms",
            "sourceLabel": "James 习语",
            "scene": "",
            "root": "习语 · 地道表达",
            "examples": [clean_text(examples[0]), clean_text(examples[1])],
            "syn": syn,
            "synNote": note,
            "tag": "IDIOM · %02d" % i,
            "band": 8,
        })
    return entries


def main():
    entries = load_reading() + load_expressions() + load_idioms()
    for e in entries:
        pair = LONG_EXAMPLES.get(e["id"])
        if pair:
            e["examples"].insert(0, clean_text(pair[0]))
            e["model"] = True
            if pair[1]:
                e["hit"] = pair[1]
    # A compact search field saves repeated work on every keystroke.
    for e in entries:
        e["s"] = (e["word"] + " " + e["cn"] + " " + " ".join(e.get("examples", []))
                  + " " + e.get("tag", "") + " " + " ".join(e.get("syn", []))).lower()
    cats = []
    for c in CATEGORIES:
        c = dict(c)
        c["count"] = sum(1 for e in entries if e["category"] == c["id"])
        cats.append(c)
    payload = {
        "version": 1,
        "title": "词境 · IELTS 8+",
        "categories": cats,
        "entries": entries,
        "meta": {
            "total": len(entries),
            "reading": sum(1 for e in entries if e["source"] == "reading"),
            "speak": sum(1 for e in entries if e["source"] == "speak"),
            "idioms": sum(1 for e in entries if e["source"] == "idioms"),
            "images": sum(1 for e in entries if e.get("scene")),
        },
    }
    js = "window.WORD_DATA = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(js)
    print("entries", len(entries))
    print("categories", [(c["id"], c["count"]) for c in cats])
    print("data bytes", os.path.getsize(OUT))
    print("meta", payload["meta"])


if __name__ == "__main__":
    main()
