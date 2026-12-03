import { test } from "node:test"
import assert from "node:assert/strict"
import { githubReader, gitlabReader, isValidRepoId, splitUnifiedDiff } from "@/lib/integrations/git-providers"
import { scanRepositoryWith, type RepoReader } from "@/lib/integrations/bitbucket"

test("repo identifiers are validated per provider", () => {
  assert.ok(isValidRepoId("github", "acme/payments-api"))
  assert.ok(!isValidRepoId("github", "acme/../secrets"))
  assert.ok(!isValidRepoId("github", "acme"))
  assert.ok(isValidRepoId("gitlab", "group/sub/project"))
  assert.ok(!isValidRepoId("gitlab", "project"))
  assert.ok(isValidRepoId("bitbucket", "my-repo"))
  assert.ok(!isValidRepoId("bitbucket", "a/b"))
})

test("unified diff is split per file with status", () => {
  const diff = [
    "diff --git a/src/app.ts b/src/app.ts",
    "index 1..2 100644",
    "--- a/src/app.ts",
    "+++ b/src/app.ts",
    "@@ -1 +1 @@",
    "-a",
    "+b",
    "diff --git a/prisma/schema.prisma b/prisma/schema.prisma",
    "new file mode 100644",
    "--- /dev/null",
    "+++ b/prisma/schema.prisma",
    "@@ -0,0 +1 @@",
    "+model X {}",
  ].join("\n")
  const files = splitUnifiedDiff(diff)
  assert.deepEqual(files.map((f) => [f.path, f.status]), [["src/app.ts", "modified"], ["prisma/schema.prisma", "added"]])
  assert.match(files[1].patch, /\+model X/)
})

test("GitHub and GitLab readers build encoded URLs and reject traversal", async () => {
  const seen: string[] = []
  const original = globalThis.fetch
  globalThis.fetch = (async (url: string) => {
    seen.push(String(url))
    if (String(url).includes("/repository/tree") || String(url).endsWith("contents?ref=main")) {
      return new Response(JSON.stringify(String(url).includes("tree") ? [{ path: "src", type: "tree" }] : [{ path: "src", type: "dir" }]), { status: 200 })
    }
    return new Response("hello", { status: 200 })
  }) as typeof fetch
  try {
    const gh = githubReader({ token: "t" }, "acme/api", "main")
    assert.equal(await gh.readFile("src/my file.ts"), "hello")
    assert.deepEqual(await gh.listDir(""), [{ path: "src", type: "commit_directory" }])
    await assert.rejects(() => gh.readFile("../../etc/passwd"), /Invalid repository path/)
    const gl = gitlabReader({ token: "t" }, "group/api", "main")
    await gl.readFile("src/a.ts")
    assert.deepEqual(await gl.listDir("src"), [{ path: "src", type: "commit_directory" }])
    assert.ok(seen.includes("https://api.github.com/repos/acme/api/contents/src/my%20file.ts?ref=main"))
    assert.ok(seen.some((u) => u.startsWith("https://gitlab.com/api/v4/projects/group%2Fapi/repository/files/src%2Fa.ts/raw?ref=main")))
    assert.throws(() => githubReader({ token: "t", apiBase: "http://169.254.169.254" }, "a/b", "main"), /Invalid API base URL/)
  } finally {
    globalThis.fetch = original
  }
})

test("scanner works through any RepoReader", async () => {
  const files: Record<string, string> = {
    "package.json": JSON.stringify({ dependencies: { express: "4", pg: "8", jsonwebtoken: "9", stripe: "1" } }),
  }
  const reader: RepoReader = {
    repoUrl: "https://example.test/acme/api",
    readFile: async (p) => files[p] ?? null,
    listDir: async (p) => (p === "" ? Object.keys(files).map((path) => ({ path, type: "commit_file" as const })) : []),
  }
  const scan = await scanRepositoryWith(reader, false)
  assert.equal(scan.repoUrl, "https://example.test/acme/api")
  assert.ok(scan.filesScanned.includes("package.json"))
  assert.ok(scan.techStack.length > 0)
})
