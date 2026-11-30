# -*- coding: utf-8 -*-
import json

s = open(r"C:\Users\winni\Documents\deepseek-harness\default-workspace\ielts-word-studio\assets\data.js", encoding="utf-8").read()
d = json.loads(s[s.index("{"):s.rindex(";")])
es = [e for e in d["entries"] if e["kind"] in ("word", "idiom")]
bad = []
for e in es:
    t = e.get("hit") or e["word"]
    if t.lower() not in e["examples"][0].lower():
        bad.append((e["id"], e["word"], t))
print("bad highlights", len(bad))
for row in bad:
    print(row)
print("avg words", round(sum(len(e["examples"][0].split()) for e in es) / len(es), 1))
print("min words", min(len(e["examples"][0].split()) for e in es))
print("examples per entry", sorted(set(len(e["examples"]) for e in es)))
