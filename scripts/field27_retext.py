"""Replace the word "Crewtavo" inside three screenshots with "Field-27" in the app's own font.
Usage: python3 retext.py <shots-dir> <src-dir> <figtree.woff2>  (reads src, so it can run again)"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
out, src, font = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
S = 16
# name, word start x, word end x, row top, row bottom, weight, font size
P = [("anthropic-activity", 489, 541.2, 64, 81, 400, 12), ("anthropic-activity", 1057.5, 1113.8, 772, 790, 400, 13.5),
     ("anthropic-connected", 566, 629, 237, 255, 600, 14), ("anthropic-connected", 489, 541.2, 293, 310, 400, 12),
     ("anthropic-connected", 297, 349.2, 794, 811, 400, 12),
     ("chatgpt-connected", 566, 629, 237, 255, 600, 14), ("chatgpt-connected", 489, 541.2, 293, 310, 400, 12),
     ("chatgpt-connected", 840.5, 894.3, 880, 896, 400, 12)]
for theme in ("light", "dark"):
    ims = {}
    for name, x0, x1, y0, y1, wt, _ in P:
        a = ims.setdefault(name, np.asarray(Image.open(out / f"{name}-{theme}.webp").convert("RGB")).astype(float).copy())
        row = a[y0:y1]
        bg = np.median(row.reshape(-1, 3), axis=0)
        X0, X1 = int(x0), int(round(x1))
        d = np.abs(row - bg).sum(axis=2)
        col = d.max(axis=0) > 40
        word = d[:, X0:X1]
        ink = np.median(row[:, X0:X1][word >= np.percentile(word, 98.5)], axis=0)
        xs = np.where(col[X0:X1])[0]
        real = (xs[-1] - xs[0] + 1)
        f = ImageFont.truetype(font, 100 * 4); f.set_variation_by_axes([wt])
        bb = f.getbbox("Crewtavo"); size = real / ((bb[2] - bb[0]) / 400)
        base = y0 + np.where((d[:, X0:X1] > 120).any(axis=1))[0][-1] + 1
        g = ImageFont.truetype(font, round(size * S)); g.set_variation_by_axes([wt])
        bn = g.getbbox("Field-27"); new_w = (bn[2] - bn[0]) / S
        # where the line ends: the first long run of plain background
        end = X1
        while end < 1439 and col[end:end + 22].any(): end += 1
        shift = int(round(real - new_w))
        tail = row[:, X1:end].copy()
        row[:, X0:end] = bg
        row[:, X1 - shift:X1 - shift + tail.shape[1]] = tail
        W = X1 - X0 + 4
        m = Image.new("L", (W * S, (y1 - y0) * S), 0)
        ImageDraw.Draw(m).text((xs[0] * S - bn[0], (base - y0) * S), "Field-27", font=g, fill=255, anchor="ls")
        k = np.asarray(m.resize((W, y1 - y0), Image.BOX)).astype(float)[..., None] / 255
        z = row[:, X0:X0 + W]
        z[:] = z + (ink - z) * np.clip(k * 1.1, 0, 1)
        print(theme, name, round(size, 1), "shift", shift, "line end", end)
    for name, a in ims.items():
        Image.fromarray(a.clip(0, 255).round().astype("uint8")).save(out / f"{name}-{theme}.webp", "WEBP", quality=92, method=6)
