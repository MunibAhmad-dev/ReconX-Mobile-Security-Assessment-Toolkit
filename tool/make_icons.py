"""Generates the ReconX launcher icons (Android, web) from code.

Run from the project root:  python tool/make_icons.py
Output: Android mipmaps, web icons/favicon and a 512px Play Store icon.
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

S = 1024
BG = (11, 13, 18)
CYAN = (59, 130, 246)
VIOLET = (37, 99, 235)


def radial(size, color, radius, center, max_alpha):
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx, cy = center
    for r in range(int(radius), 0, -4):
        a = int(max_alpha * (1 - r / radius) ** 1.6)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color + (a,))
    return layer


def make(full_bleed: bool) -> Image.Image:
    img = Image.new("RGBA", (S, S), BG + (255,))
    # Background glows.
    img = Image.alpha_composite(img, radial(S, CYAN, 700, (S * 0.8, S * 0.15), 90))
    img = Image.alpha_composite(img, radial(S, VIOLET, 760, (S * 0.15, S * 0.95), 80))

    c = S / 2
    scale = 0.78 if full_bleed else 1.0  # keep inside the adaptive safe zone
    rings = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(rings)
    for i, r in enumerate([340, 250, 160]):
        r *= scale
        d.ellipse([c - r, c - r, c + r, c + r], outline=CYAN + (110 - i * 10,), width=int(10 * scale))
    # Radar sweep wedge.
    sweep = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sweep)
    R = 340 * scale
    for k in range(60):
        a0 = -140 + k
        alpha = int(150 * (k / 60) ** 2)
        sd.pieslice([c - R, c - R, c + R, c + R], a0, a0 + 1.5, fill=CYAN + (alpha,))
    img = Image.alpha_composite(img, sweep)
    img = Image.alpha_composite(img, rings)

    # Glowing "X" mark in the centre (cyan → violet).
    mark = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    md = ImageDraw.Draw(mark)
    L = 120 * scale
    w = int(54 * scale)
    md.line([(c - L, c - L), (c + L, c + L)], fill=CYAN + (255,), width=w)
    md.line([(c + L, c - L), (c - L, c + L)], fill=VIOLET + (255,), width=w)
    glow = mark.filter(ImageFilter.GaussianBlur(28 * scale))
    img = Image.alpha_composite(img, glow)
    img = Image.alpha_composite(img, glow)
    img = Image.alpha_composite(img, mark)

    # Target dot.
    dot = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    dd = ImageDraw.Draw(dot)
    px, py = c + 230 * scale * math.cos(math.radians(-60)), c + 230 * scale * math.sin(math.radians(-60))
    rr = 22 * scale
    dd.ellipse([px - rr, py - rr, px + rr, py + rr], fill=(34, 197, 94, 255))
    img = Image.alpha_composite(img, dot.filter(ImageFilter.GaussianBlur(10)))
    img = Image.alpha_composite(img, dot)
    return img


def rounded(img: Image.Image, radius_ratio=0.22) -> Image.Image:
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.size[0], img.size[1]], int(img.size[0] * radius_ratio), fill=255)
    out = img.copy()
    out.putalpha(mask)
    return out


root = Path(__file__).resolve().parent.parent
icon = make(full_bleed=False)
safe = make(full_bleed=True)

for folder, px in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
    rounded(icon).resize((px, px), Image.LANCZOS).save(root / f"android/app/src/main/res/mipmap-{folder}/ic_launcher.png")

web = root / "web"
rounded(icon).resize((192, 192), Image.LANCZOS).save(web / "icons/Icon-192.png")
rounded(icon).resize((512, 512), Image.LANCZOS).save(web / "icons/Icon-512.png")
safe.resize((192, 192), Image.LANCZOS).convert("RGB").save(web / "icons/Icon-maskable-192.png")
safe.resize((512, 512), Image.LANCZOS).convert("RGB").save(web / "icons/Icon-maskable-512.png")
rounded(icon).resize((64, 64), Image.LANCZOS).save(web / "favicon.png")

store = root / "store_assets"
store.mkdir(exist_ok=True)
icon.resize((512, 512), Image.LANCZOS).convert("RGB").save(store / "play_store_icon_512.png")
print("Icons generated.")
