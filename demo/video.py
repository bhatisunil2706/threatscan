"""Make the ~30-second tour video from the built demo site.

    python demo/video.py SITE_DIR OUT_DIR [--chrome /usr/bin/google-chrome] [--frames-only]

Serves SITE_DIR at /threatscan, walks through it with Playwright (captions are drawn into the page), encodes one
file per scene with ffmpeg and joins them into OUT_DIR/threatscan-demo.mp4, plus OUT_DIR/video-poster.jpg.
--frames-only writes one sample frame per scene to OUT_DIR so they can be checked before the full render.
"""
import argparse, functools, http.server, os, re, shutil, subprocess, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

W, H, FPS = 1280, 720, 30
BASE = "/threatscan"

ap = argparse.ArgumentParser()
ap.add_argument("site")
ap.add_argument("out")
ap.add_argument("--chrome", default=None)
ap.add_argument("--frames-only", action="store_true")
a = ap.parse_args()
OUT = Path(a.out)
OUT.mkdir(parents=True, exist_ok=True)

# ── Serve the site under /threatscan ──────────────────────────────────────────
root = Path(tempfile.mkdtemp())
os.symlink(Path(a.site).resolve(), root / BASE.strip("/"))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


handler = functools.partial(Quiet, directory=str(root))
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_port}{BASE}"

CAPTION_JS = """
([title, sub]) => {
  document.querySelector('[aria-label="Hide demo notice"]')?.click();
  let el = document.getElementById('tour-caption');
  if (!el) {
    el = document.createElement('div'); el.id = 'tour-caption';
    el.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:9999;' +
      'background:rgba(15,23,42,.92);color:#fff;padding:14px 26px;border-radius:14px;max-width:1000px;' +
      'font:600 24px/1.25 "Geist Variable",system-ui,sans-serif;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.25)';
    document.body.appendChild(el);
  }
  el.innerHTML = title + (sub ? '<div style="font-weight:400;font-size:17px;opacity:.85;margin-top:4px">' + sub + '</div>' : '');
}
"""

CARD_HTML = """<html><body style="margin:0;width:1280px;height:720px;display:flex;align-items:center;justify-content:center;
background:#10162a;font-family:'Geist Variable',system-ui,sans-serif;color:#fff">
<div style="text-align:center">
<svg width="96" height="96" viewBox="0 0 64 64"><path d="M6 20V10a4 4 0 0 1 4-4h10M44 6h10a4 4 0 0 1 4 4v10M58 44v10a4 4 0 0 1-4 4H44M20 58H10a4 4 0 0 1-4-4V44"
 fill="none" stroke="#8da4ef" stroke-width="5" stroke-linecap="round"/><path d="M21 24h22M21 24l11 18M43 24 32 42" stroke="#8da4ef"
 stroke-width="3.2" stroke-linecap="round"/><circle cx="21" cy="24" r="5.5" fill="#8da4ef"/><circle cx="32" cy="42" r="5.5"
 fill="#8da4ef"/><circle cx="43" cy="24" r="6.5" fill="#f0703f"/></svg>
<div style="font-size:64px;font-weight:700;letter-spacing:-1px;margin-top:10px">%TITLE%</div>
<div style="font-size:26px;opacity:.85;margin-top:12px">%SUB%</div>
<div style="font-size:20px;opacity:.6;margin-top:28px">%FOOT%</div></div></body></html>"""


def card(title, sub, foot):
    return CARD_HTML.replace("%TITLE%", title).replace("%SUB%", sub).replace("%FOOT%", foot)


# Each scene: (name, seconds, setup(page), motion) where motion is None (a held still) or a scroll distance in px.
def scenes(ids, models):
    pay, ai = ids["Demo: Payments Platform"], ids["Demo: Customer Support Assistant"]

    def goto(path, caption, sub="", click=None, wait=1800):
        def setup(pg):
            pg.goto(URL + path, wait_until="networkidle")
            pg.wait_for_timeout(wait)
            if click:
                click(pg)
                pg.wait_for_timeout(1500)
            pg.evaluate(CAPTION_JS, [caption, sub])
            pg.wait_for_timeout(300)
        return setup

    def html(content):
        def setup(pg):
            pg.set_content(content)
            pg.wait_for_timeout(300)
        return setup

    def open_threats(pg):
        pg.get_by_role("button", name=re.compile(r"^Threats \(")).first.click()

    def open_diagram(pg):
        pg.get_by_role("button", name=re.compile(r"^Previously Generated")).first.click()
        pg.wait_for_timeout(800)
        pg.get_by_text("System Architecture", exact=False).first.click()

    return [
        ("01-title", 3.0, html(card("ThreatScan", "Open-source threat modeling for every design",
                                    "STRIDE · LINDDUN privacy · OWASP LLM Top 10 · MITRE ATLAS")), None),
        ("02-dashboard", 5.0, goto("/dashboard/", "Security posture across every project",
                                   "Open threats by severity, STRIDE category and trend"), 520),
        ("03-dfd", 5.0, goto(f"/dashboard/projects/{pay}/threat-models/{models[pay]}/dfd/",
                             "Describe the system as a data-flow diagram",
                             "Trust zones, data stores and flows, drafted for you, imported from Terraform or OpenAPI"), None),
        ("04-threats", 6.0, goto(f"/dashboard/projects/{ai}/?model={models[ai]}",
                                 "Threats for every element, ranked by risk",
                                 "Application security, privacy and AI threats, mapped to CWE and CAPEC",
                                 click=open_threats), 600),
        ("05-issues", 4.0, goto("/dashboard/issues/", "Track and fix issues across projects",
                                "Assign owners, filter by engine, push to Jira"), 260),
        ("06-diagrams", 4.5, goto("/dashboard/diagrams/", "Architecture diagrams from your code",
                                  "GitHub, GitLab or Bitbucket", click=open_diagram, wait=1500), None),
        ("07-end", 4.0, html(card("Try it now", "Live demo · self-hosted · Apache-2.0",
                                  "github.com/bhatisunil2706/threatscan")), None),
    ]


def make_poster(src, dst):
    """The dashboard frame, dimmed, with a round play button and a label, like a video thumbnail."""
    from PIL import Image, ImageDraw, ImageFont
    im = Image.open(src).convert("RGB")
    im = Image.blend(im, Image.new("RGB", im.size, (15, 23, 42)), 0.6)
    d = ImageDraw.Draw(im)
    cx, cy, r = W // 2, H // 2 - 20, 58
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255))
    d.polygon([(cx - 18, cy - 28), (cx - 18, cy + 28), (cx + 30, cy)], fill=(13, 148, 136))
    try:
        font = ImageFont.truetype("DejaVuSans-Bold.ttf", 30)
    except OSError:
        font = ImageFont.load_default()
    label = "Watch the 30-second tour"
    w = d.textlength(label, font=font)
    ty = cy + r + 26
    d.rounded_rectangle([(W - w) / 2 - 22, ty - 12, (W + w) / 2 + 22, ty + 46], radius=29, fill=(15, 23, 42))
    d.text(((W - w) / 2, ty), label, fill=(255, 255, 255), font=font)
    tmp = dst.with_name(dst.stem + ".part.jpg")
    im.save(tmp, quality=88)
    tmp.rename(dst)


ENC = ["-c:v", "libx264", "-crf", "20", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", str(FPS)]


def encode_scene(name, frames_dir, seconds, still, out):
    tmp = out.with_name(out.stem + ".part.mp4")
    fade = f"fade=t=in:st=0:d=0.4,fade=t=out:st={seconds - 0.4:.2f}:d=0.4"
    if still:
        cmd = ["ffmpeg", "-y", "-v", "error", "-framerate", str(FPS), "-i", str(frames_dir / "f0000.jpg"),
               "-vf", f"format=yuv420p,loop=-1:1,trim=duration={seconds},{fade}", *ENC, str(tmp)]
    else:
        cmd = ["ffmpeg", "-y", "-v", "error", "-framerate", str(FPS), "-i", str(frames_dir / "f%04d.jpg"),
               "-vf", f"format=yuv420p,{fade}", *ENC, str(tmp)]
    subprocess.run(cmd, check=True)
    tmp.rename(out)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=a.chrome, args=["--no-sandbox"]) if a.chrome else p.chromium.launch()
    pg = b.new_context(viewport={"width": W, "height": H}).new_page()
    # Ids from the recorded projects list.
    pg.goto(f"{URL}/dashboard/projects/", wait_until="networkidle")
    projects = pg.evaluate(f"fetch('/api/projects').then(r => r.json())")
    projects = projects.get("projects", projects) if isinstance(projects, dict) else projects
    ids = {pr["name"]: pr["id"] for pr in projects}
    models = {}
    for pid in ids.values():
        d = pg.evaluate(f"fetch('/api/projects/{pid}').then(r => r.json())")
        d = d.get("project", d)
        models[pid] = d["threatModels"][0]["id"]

    work = Path(tempfile.mkdtemp())
    parts = []
    for name, seconds, setup, scroll in scenes(ids, models):
        fd = work / name
        fd.mkdir()
        setup(pg)
        if scroll is None or a.frames_only:
            pg.screenshot(path=str(fd / "f0000.jpg"), type="jpeg", quality=92)
            if a.frames_only:
                shutil.copy(fd / "f0000.jpg", OUT / f"{name}.jpg")
                continue
            still = True
        else:
            n = int(seconds * FPS)
            hold = int(0.8 * FPS)  # still at the start, then an eased scroll
            target = pg.evaluate("""() => { const m = document.querySelector('main') ;
                return (m && m.scrollHeight > m.clientHeight) ? 'main' : 'window' }""")
            for i in range(n):
                t = max(0.0, min(1.0, (i - hold) / max(1, n - hold - int(0.6 * FPS))))
                y = scroll * (t * t * (3 - 2 * t))
                if target == "main":
                    pg.evaluate(f"document.querySelector('main').scrollTo(0, {y})")
                else:
                    pg.evaluate(f"window.scrollTo(0, {y})")
                pg.screenshot(path=str(fd / f"f{i:04d}.jpg"), type="jpeg", quality=92)
            still = False
        out = work / f"{name}.mp4"
        encode_scene(name, fd, seconds, still, out)
        parts.append(out)
        if name == "02-dashboard":
            shutil.copy(fd / "f0000.jpg", OUT / "video-poster-src.jpg")
    b.close()

if not a.frames_only:
    (work / "list.txt").write_text("".join(f"file '{p}'\n" for p in parts))
    tmp = OUT / "threatscan-demo.part.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(work / "list.txt"),
                    "-c", "copy", "-movflags", "+faststart", str(tmp)], check=True)
    tmp.rename(OUT / "threatscan-demo.mp4")
    make_poster(OUT / "video-poster-src.jpg", OUT / "video-poster.jpg")
    (OUT / "video-poster-src.jpg").unlink()
    print("written", OUT / "threatscan-demo.mp4", OUT / "video-poster.jpg")
server.shutdown()
