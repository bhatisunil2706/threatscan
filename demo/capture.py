"""Record every GET /api response the real app makes while browsing it, for the static demo site.

    python demo/capture.py demo/capture.json [--base http://localhost:3000]

Signs in as the demo Admin, visits every page (and every project, threat model and tab), and saves the JSON
responses keyed by path and query string, plus the list of pages visited.
"""
import argparse, json, re
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--base", default="http://localhost:3000")
ap.add_argument("--email", default="maya@northwind.example")
ap.add_argument("--password", default="Demo-ThreatScan-2026!")
ap.add_argument("--chrome", default=None, help="path to a Chrome binary, if Playwright's own isn't installed")
a = ap.parse_args()
BASE = a.base

store: dict = {}
visited: list = []
# Buttons that switch tabs or open panels which load more data.
CLICK = [r"^Threats \(", r"^Trends$", r"^Comments \(", r"^Diagrams$", r"^Repositories", r"^Previously Generated",
         r"^System Overview$", r"^History", r"^Activity"]


def on_response(r):
    u = urlsplit(r.url)
    if not u.path.startswith("/api/") or r.request.method != "GET" or r.status != 200:
        return
    if "json" not in (r.headers.get("content-type") or ""):
        return
    try:
        store[u.path[4:] + (("?" + u.query) if u.query else "")] = r.json()
    except Exception:
        pass


def visit(pg, path):
    try:
        pg.goto(BASE + path, wait_until="networkidle", timeout=30000)
    except Exception:
        pass
    pg.wait_for_timeout(800)
    visited.append(path)
    for pattern in CLICK:
        for btn in pg.get_by_role("button", name=re.compile(pattern)).all()[:1]:
            try:
                btn.click(timeout=2000)
                pg.wait_for_load_state("networkidle", timeout=8000)
                pg.wait_for_timeout(400)
            except Exception:
                pass


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=a.chrome, args=["--no-sandbox"]) if a.chrome else p.chromium.launch()
    pg = b.new_page(viewport={"width": 1440, "height": 900})
    pg.on("response", on_response)
    pg.goto(BASE + "/login")
    pg.fill("input[type=email]", a.email)
    pg.fill("input[type=password]", a.password)
    pg.keyboard.press("Enter")
    pg.wait_for_url("**/dashboard", timeout=30000)
    pg.wait_for_timeout(1500)

    for path in ["/dashboard", "/dashboard/projects", "/dashboard/issues", "/dashboard/diagrams", "/dashboard/users",
                 "/dashboard/checker", "/dashboard/integrations", "/dashboard/settings", "/dashboard/projects/new"]:
        visit(pg, path)

    projects = store.get("/projects", {})
    projects = projects.get("projects", projects) if isinstance(projects, dict) else projects
    for proj in projects or []:
        pid = proj["id"]
        visit(pg, f"/dashboard/projects/{pid}")
        visit(pg, f"/dashboard/projects/{pid}/diagrams")
        visit(pg, f"/dashboard/projects/{pid}/threat-models/new")
        detail = store.get(f"/projects/{pid}", {})
        detail = detail.get("project", detail)
        for tm in detail.get("threatModels", []):
            visit(pg, f"/dashboard/projects/{pid}?model={tm['id']}")
            visit(pg, f"/dashboard/projects/{pid}/threat-models/{tm['id']}/dfd")

    json.dump({"responses": store, "pages": sorted(set(visited))}, open(a.out, "w"))
    print("done", len(set(visited)), "pages,", len(store), "responses")
    b.close()
