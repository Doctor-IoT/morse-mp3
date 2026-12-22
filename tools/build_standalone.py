#!/usr/bin/env python3
"""Builds standalone/morse.html: a single self-contained page (no external requests)."""
import pathlib

root = pathlib.Path(__file__).resolve().parent.parent
assets = root / "morse-mp3" / "assets"
tpl = (root / "tools" / "standalone.template.html").read_text(encoding="utf8")

# Plain string replacement: the assets contain "$", "\\" and similar characters.
out = (tpl.replace("/*CSS*/", (assets / "morse-mp3.css").read_text(encoding="utf8"))
          .replace("/*LAME*/", (assets / "lame.min.js").read_text(encoding="utf8").replace("</script", "<\\/script"))
          .replace("/*JS*/", (assets / "morse-mp3.js").read_text(encoding="utf8")))
dest = root / "standalone" / "morse.html"
dest.write_text(out, encoding="utf8")
print(f"written {dest} ({dest.stat().st_size} bytes)")
