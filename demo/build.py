"""Build the static demo site from a recording made with capture.py.

    python demo/build.py demo/capture.json OUT_DIR [--base-path /threatscan]

Copies the app to a temporary folder, swaps in the demo pieces from demo/files (an /api shim that answers from
recorded data, a static-export config, no server code), writes the recorded responses as JSON files and builds
plain HTML/JS into OUT_DIR, ready for GitHub Pages. The real app is not changed.
"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = ROOT / "demo" / "files"
APP = "src/app/(dashboard)/dashboard"
DYNAMIC = {  # route folder -> (param name, regex over recorded page paths giving the params)
    f"{APP}/projects/[id]": r"^/dashboard/projects/(?!new(?:[/?]|$))([a-z0-9]+)(?:[/?]|$)",
    f"{APP}/projects/[id]/threat-models/[tmId]": r"^/dashboard/projects/([a-z0-9]+)/threat-models/(?!new)([a-z0-9]+)/",
}
REMOVE = ["src/proxy.ts", "src/app/api", "src/app/(auth)/register", "src/app/(auth)/change-password"]
FAKE_HOST = "https://threatscan.northwind.example"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("capture")
    ap.add_argument("out")
    ap.add_argument("--base-path", default="/threatscan")
    a = ap.parse_args()
    cap = json.load(open(a.capture))
    (ROOT / "demo" / ".build").mkdir(exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="site-", dir=ROOT / "demo" / ".build"))
    src = work / "app"
    top_level_skip = {"node_modules", ".next", "out", ".git", "demo", "docs"}  # only at the top: the app has its own docs/
    shutil.copytree(ROOT, src, ignore=lambda d, names: [n for n in names if Path(d) == ROOT and n in top_level_skip])
    # Hard-linked copy of the dependencies (fast, no extra space); bundlers refuse links that leave the project.
    if subprocess.run(["cp", "-al", str(ROOT / "node_modules"), str(src / "node_modules")]).returncode:
        shutil.copytree(ROOT / "node_modules", src / "node_modules", symlinks=True)
    for r in REMOVE:
        p = src / r
        shutil.rmtree(p) if p.is_dir() else p.unlink(missing_ok=True)
    shutil.copy(FILES / "next.config.ts", src / "next.config.ts")
    (src / "src" / "demo").mkdir()
    shutil.copy(FILES / "shim.tsx", src / "src" / "demo" / "shim.tsx")
    shutil.copy(FILES / "layout.tsx", src / "src" / "app" / "layout.tsx")
    shutil.copy(FILES / "redirect-page.tsx", src / "src" / "app" / "page.tsx")
    shutil.copy(FILES / "redirect-page.tsx", src / "src" / "app" / "(auth)" / "login" / "page.tsx")
    if not (ROOT / "node_modules" / "@fontsource-variable" / "geist").exists():
        subprocess.run(["npm", "install", "--no-save", "--no-audit", "--no-fund", "@fontsource-variable/geist"],
                       cwd=src, check=True)

    # Static pages for each recorded project and threat model.
    projects = sorted({m.group(1) for p in cap["pages"] if (m := re.match(DYNAMIC[f"{APP}/projects/[id]"], p))})
    models = sorted({(m.group(1), m.group(2)) for p in cap["pages"]
                     if (m := re.match(DYNAMIC[f"{APP}/projects/[id]/threat-models/[tmId]"], p))})
    layouts = {
        f"{APP}/projects/[id]": [{"id": pid} for pid in projects],
        f"{APP}/projects/[id]/threat-models/[tmId]": [{"id": pid, "tmId": tm} for pid, tm in models],
    }
    for folder, params in layouts.items():
        (src / folder / "layout.tsx").write_text(
            "export const dynamicParams = false\n\n"
            f"export function generateStaticParams() {{\n  return {json.dumps(params)}\n}}\n\n"
            "export default function Layout({ children }: { children: React.ReactNode }) {\n  return children\n}\n")

    responses = {k: v for k, v in cap["responses"].items() if k != "/auth/csrf"}  # nothing to sign in the demo
    extra = json.load(open(FILES / "extra.json"))
    extra.pop("_comment", None)
    responses.update(extra)
    # Keep the demo session valid indefinitely.
    if "/auth/session" in responses:
        responses["/auth/session"]["expires"] = "2099-01-01T00:00:00.000Z"

    data = src / "public" / "demo-data"
    data.mkdir(parents=True)
    exact, by_path = {}, {}
    for key, body in sorted(responses.items()):
        text = json.dumps(body).replace("http://localhost:3000", FAKE_HOST).replace("http://localhost:3123", FAKE_HOST)
        name = hashlib.sha256(key.encode()).hexdigest()[:20] + ".json"
        (data / name).write_text(text.replace("HeadlessChrome", "Chrome"))
        exact[key] = name
        by_path.setdefault(key.split("?")[0], name)
    (data / "index.json").write_text(json.dumps({"exact": exact, "byPath": by_path}, separators=(",", ":")))

    env = {**os.environ, "NEXT_PUBLIC_BASE_PATH": a.base_path, "NEXT_PUBLIC_DEMO": "1", "NEXT_TELEMETRY_DISABLED": "1",
           "DATABASE_URL": "postgresql://demo:demo@localhost:5432/demo"}
    r = subprocess.run(["npx", "next", "build"], cwd=src, env=env)
    if r.returncode:
        sys.exit(f"build failed; sources left in {src}")
    out = Path(a.out)
    shutil.rmtree(out, ignore_errors=True)
    shutil.copytree(src / "out", out)
    (out / ".nojekyll").write_text("")
    print(f"Demo site written to {out} ({len(exact)} recorded responses)")
    shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
