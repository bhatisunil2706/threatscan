// Quick test — runs the TM Checker AI with a sample feature and prints the verdict
// Usage: npx tsx scripts/test-checker.ts

import * as dotenv from "dotenv"
dotenv.config()

import { runCheckerAI } from "../src/lib/ai/checker"

const samples = [
  {
    label: "Real-money wallet top-up via Stripe",
    input: {
      featureName: "Player Wallet Top-Up (Stripe)",
      description:
        "Add a feature that lets poker players top up their in-game wallet using a credit/debit card via Stripe. " +
        "The player enters their card details on a new payment page. We store the Stripe customer ID against the player account in PostgreSQL. " +
        "On success, the wallet balance is increased and a ledger entry is written. " +
        "Failed payments are logged. There is no 3DS enforcement currently planned.",
      signals: ["processes_payments", "handles_pii", "new_api_endpoint", "new_third_party"],
    },
  },
  {
    label: "Change the poker table background image",
    input: {
      featureName: "New Poker Table Background Theme",
      description:
        "A designer wants to ship a new 'Classic Wood' background texture for the poker table. " +
        "The image is a static PNG asset bundled into the frontend build. " +
        "Players can toggle it in Display Settings. No backend changes, no data stored.",
      signals: [],
    },
  },
  {
    label: "Admin: export all hand histories as CSV",
    input: {
      featureName: "Admin Hand History Export (CSV)",
      description:
        "Add an admin-only endpoint /api/admin/hands/export that streams all hand histories for a date range as a CSV file. " +
        "The CSV includes player IDs, chip amounts, cards dealt, and timestamps. " +
        "Access is restricted to ADMIN role via JWT claim check. " +
        "The endpoint is rate-limited to 1 request per hour per admin.",
      signals: ["privileged_context", "handles_pii", "new_api_endpoint", "data_retention"],
    },
  },
]

async function run() {
  for (const sample of samples) {
    console.log("\n" + "═".repeat(70))
    console.log(`FEATURE: ${sample.label}`)
    console.log("─".repeat(70))
    try {
      const result = await runCheckerAI(sample.input)
      console.log(`VERDICT : ${result.verdict}`)
      console.log("\nREASONS:")
      result.reasons.forEach((r, i) => console.log(`  ${i + 1}. ${r}`))
      console.log("\nRISK SIGNALS DETECTED:")
      result.riskSignals.length
        ? result.riskSignals.forEach((s) => console.log(`  • ${s}`))
        : console.log("  (none)")
      console.log("\nSUGGESTED STRIDE FOCUS:")
      result.suggestedCategories.length
        ? result.suggestedCategories.forEach((c) => console.log(`  • ${c}`))
        : console.log("  (none — not required)")
    } catch (err) {
      console.error("ERROR:", (err as Error).message)
    }
  }
  console.log("\n" + "═".repeat(70))
}

run()
