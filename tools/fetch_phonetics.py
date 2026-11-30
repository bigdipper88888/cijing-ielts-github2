# -*- coding: utf-8 -*-
"""Fetch IPA for single-word Reading Club entries (build time only)."""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "build", "reading.json")
OUT = os.path.join(ROOT, "tools", "build", "phonetics.json")


def fetch(word):
    url = "https://api.dictionaryapi.dev/api/v2/entries/en/" + urllib.parse.quote(word)
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            data = json.load(r)
        for item in data:
            for p in item.get("phonetics", []):
                text = (p.get("text") or "").strip()
                if text:
                    return text
            ph = (item.get("phonetic") or "").strip()
            if ph:
                return ph
    except Exception as exc:
        return None
    return None


def main():
    with open(SRC, encoding="utf-8") as f:
        entries = json.load(f)
    result = {}
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            result = json.load(f)
    for e in entries:
        word = e["word"]
        if word in result:
            continue
        if " " in word or "/" in word:
            result[word] = ""
            continue
        clean = re.sub(r"[^A-Za-z\-']", "", word)
        if not clean:
            result[word] = ""
            continue
        result[word] = fetch(clean) or ""
        print(word, result[word])
        time.sleep(0.08)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    print("done", sum(1 for v in result.values() if v), "/", len(result))


if __name__ == "__main__":
    import urllib.parse
    main()
