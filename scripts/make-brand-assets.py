"""Draws Keepsy's icon and installer images with Pillow.

Run:  python scripts/make-brand-assets.py
Then: npx tauri icon src-tauri/icons/app-icon.png
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "src-tauri" / "icons"
INSTALLER = ROOT / "src-tauri" / "installer"
PUBLIC = ROOT / "public"

VIOLET = (139, 92, 246)
PINK = (236, 72, 153)
DARK = (11, 11, 16)


def gradient(size, c1=VIOLET, c2=PINK):
    w, h = size
    img = Image.new("RGB", size)
    px = img.load()
    for y in range(h):
        for x in range(w):
            t = (x / max(w - 1, 1) + y / max(h - 1, 1)) / 2
            px[x, y] = tuple(round(a + (b - a) * t) for a, b in zip(c1, c2))
    return img


def logo(size=1024):
    s = 4  # supersample
    S = size * s
    base = gradient((256, 256)).resize((S, S), Image.BICUBIC)

    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.25), fill=255)

    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    out.paste(base, (0, 0), mask)

    d = ImageDraw.Draw(out)
    u = S / 64  # design units from the 64x64 SVG

    # White bookmark
    bm = [
        (22 * u, 16 * u), (42 * u, 16 * u), (45 * u, 19 * u), (45 * u, 48.5 * u),
        (32 * u, 41.5 * u), (19 * u, 48.5 * u), (19 * u, 19 * u),
    ]
    d.polygon(bm, fill=(255, 255, 255, 245))
    d.rounded_rectangle([19 * u, 16 * u, 45 * u, 30 * u], radius=int(3 * u), fill=(255, 255, 255, 245))

    # Gradient arrow on the bookmark
    arrow = Image.new("L", (S, S), 0)
    a = ImageDraw.Draw(arrow)
    w = int(3.6 * u)
    a.line([(32 * u, 22.5 * u), (32 * u, 34.5 * u)], fill=255, width=w)
    a.line([(27 * u, 29.5 * u), (32 * u, 34.5 * u), (37 * u, 29.5 * u)], fill=255, width=w, joint="curve")
    for cx, cy in [(32, 22.5), (27, 29.5), (37, 29.5), (32, 34.5)]:
        r = w / 2
        a.ellipse([cx * u - r, cy * u - r, cx * u + r, cy * u + r], fill=255)
    out.paste(base, (0, 0), arrow)

    return out.resize((size, size), Image.LANCZOS)


def font(size, bold=True):
    for name in (["segoeuib.ttf", "seguisb.ttf"] if bold else ["segoeui.ttf"]):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def installer_images():
    INSTALLER.mkdir(parents=True, exist_ok=True)

    # Sidebar 164x314 (welcome / finish pages)
    sb = gradient((164, 314), (70, 40, 160), (190, 40, 120))
    mark = logo(84)
    sb.paste(mark, ((164 - 84) // 2, 70), mark)
    d = ImageDraw.Draw(sb)
    f1, f2 = font(26), font(12, bold=False)
    for text, f, y in (("Keepsy", f1, 170), ("by Shachin Studio", f2, 206)):
        w = d.textlength(text, font=f)
        d.text(((164 - w) / 2, y), text, font=f, fill=(255, 255, 255))
    sb.save(INSTALLER / "sidebar.bmp")

    # Header 150x57 (inner pages, top right)
    hd = Image.new("RGB", (150, 57), (255, 255, 255))
    m = logo(40)
    hd.paste(m, (100, 8), m)
    hd.save(INSTALLER / "header.bmp")


def main():
    ICONS.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    big = logo(1024)
    big.save(ICONS / "app-icon.png")
    logo(256).save(PUBLIC / "logo.png")
    installer_images()
    print("Brand assets written.")


if __name__ == "__main__":
    main()
