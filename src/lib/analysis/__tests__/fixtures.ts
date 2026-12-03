import type { DraftInput } from "@/lib/analysis/dfd"

/** A small payment-style system used across tests. */
export const PAYMENTS: DraftInput = {
  techStack: ["Node.js", "PostgreSQL", "Redis", "Stripe"],
  dataClassification: ["PII", "Financial"],
  userRoles: ["Customer", "Admin"],
  externalDeps: ["Stripe", "SendGrid"],
  networkTopology: {
    services: [
      { name: "Web App", type: "Frontend", internetFacing: true, auth: "JWT", description: "Customer web UI" },
      { name: "Payments API", type: "REST API", internetFacing: true, auth: "JWT", description: "Handles card payments and refunds" },
      { name: "Payments DB", type: "Database", internetFacing: false, auth: "Password", description: "Transactions and customer records" },
      { name: "Session Cache", type: "Cache", internetFacing: false, auth: "None", description: "Session state" },
      { name: "Stripe", type: "External API", internetFacing: false, auth: "API Key", description: "Card processor" },
    ],
    connections: [
      { from: "Web App", to: "Payments API", protocol: "HTTPS", dataTransferred: "PII, Financial", encrypted: true },
      { from: "Payments API", to: "Payments DB", protocol: "SQL", dataTransferred: "Financial", encrypted: false },
      { from: "Payments API", to: "Session Cache", protocol: "Redis", dataTransferred: "session tokens", encrypted: false },
      { from: "Payments API", to: "Stripe", protocol: "HTTPS", dataTransferred: "card tokens", encrypted: true },
    ],
  },
}
