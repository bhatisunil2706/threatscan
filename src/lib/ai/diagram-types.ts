/**
 * diagram-types.ts
 *
 * Pure constants and types for diagram generation.
 * Safe to import in both client and server components.
 */

export type DiagramType = "HLD" | "LLD" | "SEQUENCE" | "ER" | "DFD"

export const DIAGRAM_TYPE_LABELS: Record<DiagramType, string> = {
  HLD: "HLD — System Architecture",
  LLD: "LLD — Component Detail",
  SEQUENCE: "Sequence — Auth / API Flow",
  ER: "ER Diagram — Data Model",
  DFD: "DFD — Data Flow (STRIDE-ready)",
}

export const DIAGRAM_TYPE_DESCRIPTIONS: Record<DiagramType, string> = {
  HLD: "High-level flowchart of all services, connections, trust zones, and external dependencies",
  LLD: "Detailed component/class diagram showing internal modules, methods, and dependencies",
  SEQUENCE: "Step-by-step sequence diagram tracing the most security-sensitive auth or API flow",
  ER: "Entity-relationship diagram of all database models, fields, and relationships",
  DFD: "STRIDE-style data flow diagram showing where sensitive data enters, flows, and rests",
}
