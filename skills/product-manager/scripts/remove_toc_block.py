#!/usr/bin/env python3
"""Remove the outline TOC block from a DingTalk jsonml file.

DingTalk numbers outline TOC entries with a leading 0 when the highest body
heading is h2 (0.1, 0.1.1), while body headings number correctly (1, 1.1).
Navigation relies on DingTalk's native outline, so the TOC block is dropped.
"""
import argparse
import json


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", help="jsonml file produced by md2jsonml.py")
    parser.add_argument("-o", "--output", help="output path (default: overwrite input)")
    args = parser.parse_args()

    with open(args.input, encoding="utf-8") as f:
        root = json.load(f)
    kept = [b for b in root if not (isinstance(b, list) and b and b[0] == "toc")]
    out = args.output or args.input
    with open(out, "w", encoding="utf-8") as f:
        json.dump(kept, f, ensure_ascii=False)
    print(f"removed {len(root) - len(kept)} toc block(s) -> {out}")


if __name__ == "__main__":
    main()
