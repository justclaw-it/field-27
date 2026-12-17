"""Swap the Crewtavo lockup at the top left of the app-page screenshots for the Two7 Design one.
Usage: python3 relogo.py <in-dir> <out-dir> <brand-dir>"""
import sys
from pathlib import Path
from PIL import Image, ImageFilter
import numpy as np
src, out, brand = map(Path, sys.argv[1:4])
out.mkdir(exist_ok=True)
NO_LOGO = ("drive-insurance-viewer", "sveltia-", "team-chat-")
word = Image.open(brand / "two7-wordmark.png").convert("RGBA").getchannel("A")
mark = Image.open(brand / "two7-mark.png").convert("RGBA").getchannel("A")
n = 0
for f in sorted(src.glob("*.webp")):
    if f.stem.startswith(NO_LOGO):
        continue
    im = Image.open(f).convert("RGB")
    collapsed = f.stem.startswith("fal-find-paving") or f.stem.startswith("fal-takeoff")
    box = (8, 10, 60, 58) if collapsed else (8, 10, 160, 58)
    a = np.asarray(im).astype(float)
    reg = a[box[1]:box[3], box[0]:box[2]]
    bg = np.median(np.concatenate([reg[:3].reshape(-1, 3), reg[-3:].reshape(-1, 3)]), axis=0)
    dist = np.abs(reg - bg).sum(axis=2)
    # the neutral ink (not the orange stroke): farthest pixels that are close to grey/navy
    sat = reg.max(axis=2) - reg.min(axis=2)
    cand = np.where(sat < 60, dist, 0)
    ink = np.median(reg[cand >= np.percentile(cand, 99.3)], axis=0)
    ref = mark if collapsed else word
    h = 26 if collapsed else 30
    w = round(ref.width * h / ref.height)
    layer = Image.new("L", (box[2] - box[0], box[3] - box[1]), 0)
    layer.paste(ref.resize((w, h), Image.LANCZOS), ((15 if collapsed else 10), 23 - h // 2))
    # sharp or blurred behind a dialog?
    gy = np.abs(np.diff(reg.sum(axis=2), axis=1)).max() / max(dist.max(), 1)
    blurred = gy < 0.35
    if blurred:
        layer = layer.filter(ImageFilter.GaussianBlur(2.5))
    m = np.asarray(layer).astype(float) / 255
    if blurred:
        ink = bg + (ink - bg) / max(np.percentile(m[m > 0.05], 98), 0.2)
    res = bg + (ink - bg) * m[..., None]
    a[box[1]:box[3], box[0]:box[2]] = res
    Image.fromarray(a.clip(0, 255).round().astype("uint8")).save(out / f.name, "WEBP", quality=90, method=6)
    n += 1
    if f.stem.endswith("dark") and (blurred or collapsed): print(f.stem, "blurred" if blurred else "", "collapsed" if collapsed else "", round(gy, 2))
print(n, "images")
