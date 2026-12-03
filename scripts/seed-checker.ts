// Seed sample TM checks into the database
import * as dotenv from "dotenv"
dotenv.config()

import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@prisma/client"
import { runCheckerAI } from "../src/lib/ai/checker"

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! })
const prisma = new PrismaClient({ adapter })

const samples = [
  {
    featureName: "Player Wallet Top-Up (Stripe)",
    description:
      "Add a feature that lets poker players top up their in-game wallet using a credit/debit card via Stripe. " +
      "The player enters their card details on a new payment page. We store the Stripe customer ID against the player account in PostgreSQL. " +
      "On success, the wallet balance is increased and a ledger entry is written. " +
      "Failed payments are logged. There is no 3DS enforcement currently planned.",
    signals: ["processes_payments", "handles_pii", "new_api_endpoint", "new_third_party"],
    linkToProject: "Payment",
  },
  {
    featureName: "New Poker Table Background Theme",
    description:
      "A designer wants to ship a new 'Classic Wood' background texture for the poker table. " +
      "The image is a static PNG asset bundled into the frontend build. " +
      "Players can toggle it in Display Settings. No backend changes, no data stored.",
    signals: [],
    linkToProject: null,
  },
  {
    featureName: "Admin Hand History Export (CSV)",
    description:
      "Add an admin-only endpoint /api/admin/hands/export that streams all hand histories for a date range as a CSV file. " +
      "The CSV includes player IDs, chip amounts, cards dealt, and timestamps. " +
      "Access is restricted to ADMIN role via JWT claim check. " +
      "The endpoint is rate-limited to 1 request per hour per admin.",
    signals: ["privileged_context", "handles_pii", "new_api_endpoint", "data_retention"],
    linkToProject: "Payment",
  },
  {
    featureName: "Google OAuth Login",
    description:
      "Allow players to sign up and log in using their Google account via OAuth 2.0. " +
      "On first login, a new player account is created with the Google email and profile picture. " +
      "Existing accounts can link their Google identity for one-click login. " +
      "The Google access token is not stored — only the player's Google sub ID is saved.",
    signals: ["auth_changes", "new_third_party"],
    linkToProject: null,
  },
]

async function main() {
  const user = process.env.SEED_ADMIN_EMAIL
    ? await prisma.user.findUnique({ where: { email: process.env.SEED_ADMIN_EMAIL } })
    : await prisma.user.findFirst({ where: { globalRole: "ADMIN" }, orderBy: { createdAt: "asc" } })
  if (!user) throw new Error("No Admin account found. Register first, or set SEED_ADMIN_EMAIL.")

  const paymentProject = await prisma.project.findFirst({ where: { name: { contains: "Payment" } } })

  console.log(`Seeding ${samples.length} TM checks...`)

  for (const sample of samples) {
    process.stdout.write(`  • ${sample.featureName} ... `)
    try {
      const result = await runCheckerAI({
        featureName: sample.featureName,
        description: sample.description,
        signals: sample.signals,
      })

      const projectId = sample.linkToProject && paymentProject ? paymentProject.id : null

      await prisma.tmCheck.create({
        data: {
          featureName: sample.featureName,
          description: sample.description,
          signals: sample.signals,
          verdict: result.verdict,
          reasons: result.reasons,
          riskSignals: result.riskSignals,
          suggestedCategories: result.suggestedCategories,
          userId: user.id,
          projectId,
        },
      })

      console.log(`${result.verdict}`)
    } catch (err) {
      console.log(`ERROR: ${(err as Error).message}`)
    }
  }

  await prisma.$disconnect()
  console.log("\nDone. Open /dashboard/checker to see the results.")
}

main()
