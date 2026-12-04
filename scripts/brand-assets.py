"""Generate the ThreatScan logo files from one definition (keep in sync with src/components/brand/Logo.tsx).

    python scripts/brand-assets.py

Writes public/logo.svg, public/logo-dark.svg, src/app/icon.svg, src/app/favicon.ico, src/app/apple-icon.png,
docs/images/logo-lockup.svg, docs/images/logo-lockup-dark.svg and docs/images/social-preview.png.
Needs Pillow and a Chromium for rasterising (Playwright).
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INK = {"light": "#3e63dd", "dark": "#8da4ef"}
FLAG = "#f0703f"
NAVY = "#10162a"


def mark(tone="light", x=0, y=0, size=64):
    ink = INK[tone]
    s = size / 64
    return f'''<g transform="translate({x} {y}) scale({s})">
  <path d="M6 20V10a4 4 0 0 1 4-4h10M44 6h10a4 4 0 0 1 4 4v10M58 44v10a4 4 0 0 1-4 4H44M20 58H10a4 4 0 0 1-4-4V44" fill="none" stroke="{ink}" stroke-width="5" stroke-linecap="round"/>
  <path d="M21 24h22M21 24l11 18M43 24 32 42" stroke="{ink}" stroke-width="3.2" stroke-linecap="round"/>
  <circle cx="21" cy="24" r="5.5" fill="{ink}"/><circle cx="32" cy="42" r="5.5" fill="{ink}"/><circle cx="43" cy="24" r="6.5" fill="{FLAG}"/>
</g>'''


def svg(w, h, body, bg=None, rx=0):
    rect = f'<rect width="{w}" height="{h}" rx="{rx}" fill="{bg}"/>' if bg else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">{rect}{body}</svg>\n'


def tile(size):
    """App icon: the dark-tone mark on a navy rounded square (reads on light and dark browser tabs)."""
    pad = size * 0.14
    return svg(size, size, mark("dark", pad, pad, size - 2 * pad), bg=NAVY, rx=size * 0.22)


FONT = "font-family=\"Inter, 'Segoe UI', system-ui, -apple-system, Helvetica, Arial, sans-serif\" font-weight=\"700\""


def lockup(tone):
    color = "#1c2024" if tone == "light" else "#edeef0"
    return svg(330, 64, mark(tone) + f'<text x="78" y="44" {FONT} font-size="36" letter-spacing="-0.5" fill="{color}">ThreatScan</text>')


def social():
    body = (mark("dark", 100, 200, 240)
            + f'<text x="400" y="300" {FONT} font-size="96" letter-spacing="-2" fill="#ffffff">ThreatScan</text>'
            + f'<text x="404" y="364" font-family="Inter, system-ui, sans-serif" font-size="30" fill="#b0b4ba">Open-source threat modeling for security, privacy and AI</text>'
            + f'<text x="404" y="420" font-family="Inter, system-ui, sans-serif" font-size="24" fill="#7c808a">STRIDE · LINDDUN · OWASP LLM Top 10 · MITRE ATLAS</text>')
    return svg(1280, 640, body, bg=NAVY)


def rasterise(svg_text, size, out):
    from playwright.sync_api import sync_playwright
    import os
    with sync_playwright() as p:
        chrome = os.environ.get("CHROME")
        b = p.chromium.launch(executable_path=chrome, args=["--no-sandbox"]) if chrome else p.chromium.launch()
        pg = b.new_page(viewport={"width": size[0], "height": size[1]})
        pg.set_content(f'<html><body style="margin:0;background:transparent">{svg_text}</body></html>')
        pg.screenshot(path=str(out), omit_background=True)
        b.close()


def main():
    (ROOT / "public/logo.svg").write_text(svg(64, 64, mark("light")))
    (ROOT / "public/logo-dark.svg").write_text(svg(64, 64, mark("dark")))
    (ROOT / "src/app/icon.svg").write_text(tile(64))
    (ROOT / "docs/images/logo-lockup.svg").write_text(lockup("light"))
    (ROOT / "docs/images/logo-lockup-dark.svg").write_text(lockup("dark"))

    from PIL import Image
    tmp = ROOT / "demo" / ".build"
    tmp.mkdir(parents=True, exist_ok=True)
    rasterise(tile(256), (256, 256), tmp / "icon-256.png")
    big = Image.open(tmp / "icon-256.png").convert("RGBA")
    big.save(ROOT / "src/app/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    # Apple touch icon: no transparency, full-bleed (iOS rounds the corners itself).
    rasterise(svg(180, 180, mark("dark", 26, 26, 128), bg=NAVY), (180, 180), ROOT / "src/app/apple-icon.png")
    rasterise(social(), (1280, 640), ROOT / "docs/images/social-preview.png")
    print("brand assets written")


if __name__ == "__main__":
    main()
