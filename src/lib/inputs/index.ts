import type { Dfd } from "@/lib/analysis/dfd"
import { parseKubernetes } from "./kubernetes"
import { parseOpenApi } from "./openapi"
import { parseTerraform } from "./terraform"

export const IMPORT_KINDS = ["terraform", "kubernetes", "openapi"] as const
export type ImportKind = (typeof IMPORT_KINDS)[number]

export function parseImport(kind: ImportKind, content: string): Dfd {
  if (kind === "terraform") return parseTerraform(content)
  if (kind === "kubernetes") return parseKubernetes(content)
  return parseOpenApi(content)
}

export { parseKubernetes, parseOpenApi, parseTerraform }
