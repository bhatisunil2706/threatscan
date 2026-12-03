#!/usr/bin/env node
// Seed script — run with: node seed.js

const { Client } = require('pg')
const bcrypt = require('bcryptjs')

const client = new Client({
  connectionString:
    process.env.DATABASE_URL ||
    'postgresql://threatforge:threatforge_password@localhost:5432/threatforge'
})

const ADMIN_ID = 'cmolhawlf000001mlvfhl3e0j'
const PASSWORD_HASH = bcrypt.hashSync('Demo@1234', 10)

function cuid() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let id = 'c'
  for (let i = 0; i < 24; i++) id += chars[Math.floor(Math.random() * chars.length)]
  return id
}

async function run() {
  // This script wipes existing data. Never let it run against production.
  if (process.env.NODE_ENV === 'production' && process.env.SEED_FORCE !== 'true') {
    throw new Error('Refusing to seed: NODE_ENV=production (set SEED_FORCE=true to override)')
  }
  await client.connect()
  console.log('Connected to DB')

  // ── 1. Clean all data except admin user ───────────────────────────────────
  await client.query(`DELETE FROM comments`)
  await client.query(`DELETE FROM threats`)
  await client.query(`DELETE FROM threat_models`)
  await client.query(`DELETE FROM project_watchers`)
  await client.query(`DELETE FROM user_project_access`)
  await client.query(`DELETE FROM projects`)
  await client.query(`DELETE FROM users WHERE id != $1`, [ADMIN_ID])
  console.log('Cleaned existing data')

  // ── 2. Demo users ──────────────────────────────────────────────────────────
  const devId    = cuid()
  const secId    = cuid()
  const readId   = cuid()

  await client.query(`
    INSERT INTO users (id, email, name, password, "globalRole", scope, "createdAt", "updatedAt")
    VALUES
      ($1, 'alex.dev@threatforge.io',      'Alex Developer',    $4, 'DEVELOPER',         'ENTIRE_ORG', NOW(), NOW()),
      ($2, 'priya.sec@threatforge.io',     'Priya Security',    $4, 'SECURITY_CHAMPION',  'ENTIRE_ORG', NOW(), NOW()),
      ($3, 'tom.readonly@threatforge.io',  'Tom Read-Only',     $4, 'READONLY',           'ENTIRE_ORG', NOW(), NOW())
  `, [devId, secId, readId, PASSWORD_HASH])
  console.log('Created 3 demo users  (password: Demo@1234)')

  // ── 3. Projects ────────────────────────────────────────────────────────────
  const proj1Id = cuid()
  const proj2Id = cuid()

  await client.query(`
    INSERT INTO projects (id, name, description, status, "businessCriticality", tags, "creatorId", owner_id, "createdAt", "updatedAt")
    VALUES
      ($1, 'Payment Service',
           'Core payment processing service handling card transactions, refunds, and fraud detection for our e-commerce platform.',
           'IN_REVIEW', 'Mission-Critical',
           ARRAY['payments','pci-dss','backend'],
           $3, $3, NOW() - INTERVAL '10 days', NOW()),
      ($2, 'Mobile Banking App',
           'Customer-facing iOS and Android app for retail banking — account management, transfers, and biometric authentication.',
           'DRAFT', 'High',
           ARRAY['mobile','fintech','auth'],
           $3, $3, NOW() - INTERVAL '3 days', NOW())
  `, [proj1Id, proj2Id, ADMIN_ID])
  console.log('Created 2 projects')

  // ── 4. Threat models for Project 1 (3 models) ─────────────────────────────
  const tm1Id = cuid()
  const tm2Id = cuid()
  const tm3Id = cuid()

  const techStack1 = JSON.stringify(['Node.js', 'PostgreSQL', 'Redis', 'Stripe SDK', 'Docker'])
  const dataCls1   = JSON.stringify(['Financial', 'PII', 'Credentials'])
  const userRoles1 = JSON.stringify(['Customer', 'Merchant', 'Admin', 'Fraud Analyst'])
  const extDeps1   = JSON.stringify(['Stripe', 'Twilio', 'SendGrid', 'AWS KMS'])
  const compliance1= JSON.stringify(['PCI-DSS', 'GDPR'])
  const deploy1    = JSON.stringify({ environment: 'Production', hosting: 'AWS', region: 'us-east-1' })

  const techStack2 = JSON.stringify(['Node.js', 'PostgreSQL', 'Redis', 'Stripe SDK', 'Docker', 'HMAC Signing'])
  const userRoles2 = JSON.stringify(['Customer', 'Merchant', 'Admin', 'Fraud Analyst', 'Compliance Officer'])

  await client.query(`
    INSERT INTO threat_models
      (id, name, version, "systemDescription", "techStack", "dataClassification", "userRoles",
       "externalDeps", "complianceReqs", "deploymentModel", "analysisStatus", "reviewStatus",
       "projectId", "createdById", "createdAt", "updatedAt")
    VALUES
      ($1, 'Initial Security Analysis', 1,
       'Payment service built on Node.js with PostgreSQL for transaction storage and Redis for session caching. Processes card payments via Stripe SDK, handles refunds, and includes rule-based fraud detection. Communicates with mobile clients over HTTPS REST API. All card data is tokenised — no raw PANs stored. Admin dashboard accessible via internal VPN only.',
       $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb,
       'COMPLETED', 'APPROVED',
       $10, $11, NOW() - INTERVAL '9 days', NOW() - INTERVAL '9 days'),
      ($2, 'v2 — Apple Pay & Google Pay Integration', 2,
       'Extended payment service to support Apple Pay and Google Pay via Payment Request API. Added device-binding token flow and cryptogram validation. New webhook endpoint for real-time payment status pushed to merchant apps.',
       $12::jsonb, $5::jsonb, $13::jsonb, $7::jsonb, $8::jsonb, $9::jsonb,
       'COMPLETED', 'IN_REVIEW',
       $10, $11, NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days'),
      ($3, 'Q3 Fraud Detection Overhaul', 3,
       'Redesigning fraud scoring engine. Replacing static rules with ML model (scikit-learn) served via internal REST API. Adding velocity checks, device fingerprinting, and real-time Kafka event stream for transaction monitoring.',
       $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb,
       'ANALYZING', 'PENDING_REVIEW',
       $10, $11, NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day')
  `, [tm1Id, tm2Id, tm3Id, techStack1, dataCls1, userRoles1, extDeps1, compliance1, deploy1, proj1Id, ADMIN_ID, techStack2, userRoles2])
  console.log('Created 3 threat models for Payment Service')

  // ── 5. Threats for TM1 ────────────────────────────────────────────────────
  const threats1 = [
    { title: 'SQL Injection in transaction query builder',          cat: 'TAMPERING',              risk: 'CRITICAL', likelihood: 'Medium', impact: 'High',
      desc: 'Dynamic SQL construction in the transaction search endpoint does not sanitise merchant-supplied filter parameters, allowing injection of arbitrary SQL.',
      mitigation: 'Replace all dynamic SQL with parameterised queries / ORM methods. Add input validation layer at API boundary.',
      status: 'IN_PROGRESS', assigneeId: devId },
    { title: 'Broken authentication on refund endpoint',            cat: 'SPOOFING',               risk: 'CRITICAL', likelihood: 'High',  impact: 'High',
      desc: 'The POST /refunds endpoint verifies the JWT signature but does not check that the refund amount is ≤ original transaction amount, allowing negative-value fraud.',
      mitigation: 'Add server-side validation: refund amount ≤ original transaction. Add idempotency key to prevent duplicate refund submissions.',
      status: 'OPEN', assigneeId: secId },
    { title: 'Stripe webhook signature not verified',               cat: 'TAMPERING',              risk: 'HIGH',     likelihood: 'Medium', impact: 'High',
      desc: 'Incoming Stripe webhook events are processed without validating the Stripe-Signature header, allowing an attacker to forge payment events.',
      mitigation: 'Validate webhook signatures using Stripe SDK stripe.webhooks.constructEvent() before processing any event.',
      status: 'RESOLVED', assigneeId: devId },
    { title: 'Plaintext logging of card-related metadata',          cat: 'INFORMATION_DISCLOSURE', risk: 'HIGH',     likelihood: 'High',  impact: 'Medium',
      desc: 'Application logs include last-4 digits and expiry date of payment cards in plaintext, violating PCI-DSS logging requirements.',
      mitigation: 'Mask all card-related fields in log statements. Implement structured logging with automatic PII scrubbing middleware.',
      status: 'IN_PROGRESS', assigneeId: devId },
    { title: 'No rate limiting on payment initiation',              cat: 'DENIAL_OF_SERVICE',      risk: 'HIGH',     likelihood: 'High',  impact: 'Medium',
      desc: 'The POST /payments endpoint has no per-IP or per-user rate limiting, enabling brute-force card enumeration and DoS attacks.',
      mitigation: 'Implement sliding-window rate limiting (max 10 requests/min per user, 100/min per IP). Add CAPTCHA for guest checkouts.',
      status: 'OPEN', assigneeId: null },
    { title: 'Admin panel accessible without MFA',                  cat: 'ELEVATION_OF_PRIVILEGE', risk: 'HIGH',     likelihood: 'Medium', impact: 'High',
      desc: 'Admin dashboard requires only password authentication. No MFA enforced for privileged operations (refund override, user management).',
      mitigation: 'Enforce TOTP/WebAuthn MFA for all admin accounts. Implement step-up auth for sensitive operations.',
      status: 'OPEN', assigneeId: secId },
    { title: 'Redis session cache not encrypted at rest',           cat: 'INFORMATION_DISCLOSURE', risk: 'MEDIUM',   likelihood: 'Low',   impact: 'High',
      desc: 'Session tokens and temporary payment state stored in Redis are not encrypted. A Redis compromise exposes active user sessions.',
      mitigation: 'Enable Redis AUTH and TLS in transit. Encrypt sensitive values before storing using AES-256-GCM via AWS KMS.',
      status: 'OPEN', assigneeId: null },
    { title: 'No audit trail for admin refund overrides',           cat: 'REPUDIATION',            risk: 'MEDIUM',   likelihood: 'Medium', impact: 'Medium',
      desc: 'Admin-initiated refund overrides are processed without writing an immutable audit log entry, making forensic investigation impossible.',
      mitigation: 'Write tamper-evident audit log (append-only table or CloudTrail) for all privileged actions with actor identity and timestamp.',
      status: 'ACCEPTED', assigneeId: null },
    { title: 'Dependency: lodash 4.17.20 (CVE-2021-23337)',        cat: 'TAMPERING',              risk: 'LOW',      likelihood: 'Low',   impact: 'Medium',
      desc: 'Outdated lodash version with known prototype pollution vulnerability. Exploitable if user input flows into affected lodash methods.',
      mitigation: 'Upgrade lodash to >=4.17.21. Run npm audit in CI and block merges with critical/high vulnerabilities.',
      status: 'RESOLVED', assigneeId: devId },
  ]

  for (const t of threats1) {
    await client.query(`
      INSERT INTO threats
        (id, title, description, "strideCategory", "affectedComponent", "riskLevel",
         likelihood, impact, mitigation, "mitigationStatus", "assigneeId",
         "isManual", "threatModelId", "createdAt", "updatedAt")
      VALUES ($1,$2,$3,$4::\"StrideCategory\",$5,$6::\"RiskLevel\",$7,$8,$9,$10::\"MitigationStatus\",$11,false,$12,NOW(),NOW())
    `, [cuid(), t.title, t.desc, t.cat,
        t.cat === 'SPOOFING' ? 'Authentication Layer' :
        t.cat === 'TAMPERING' ? 'API Gateway / Data Layer' :
        t.cat === 'INFORMATION_DISCLOSURE' ? 'Logging / Storage Layer' :
        t.cat === 'DENIAL_OF_SERVICE' ? 'API Rate Limiter' :
        t.cat === 'ELEVATION_OF_PRIVILEGE' ? 'Admin Dashboard' : 'Audit System',
        t.risk, t.likelihood, t.impact, t.mitigation, t.status, t.assigneeId || null, tm1Id])
  }
  console.log(`Inserted ${threats1.length} threats into TM1`)

  // ── 6. Threats for TM2 (fewer, focused on new scope) ─────────────────────
  const threats2 = [
    { title: 'Replay attack on Apple Pay cryptogram',               cat: 'TAMPERING',              risk: 'CRITICAL', likelihood: 'Medium', impact: 'High',
      desc: 'Apple Pay payment cryptograms have a one-time use guarantee from Apple servers, but the service does not maintain a local nonce store to reject replayed cryptograms in case of Apple server lag.',
      mitigation: 'Store processed cryptogram IDs with TTL in Redis. Reject duplicate cryptograms within 5-minute window.', status: 'OPEN', assigneeId: secId },
    { title: 'Merchant webhook URL not validated',                  cat: 'SPOOFING',               risk: 'HIGH',     likelihood: 'Medium', impact: 'High',
      desc: 'Merchants can register arbitrary webhook URLs including internal RFC-1918 addresses, enabling SSRF attacks against internal services.',
      mitigation: 'Validate webhook URLs against allowlist of public IP ranges. Block RFC-1918 and loopback addresses. Enforce HTTPS.',
      status: 'IN_PROGRESS', assigneeId: devId },
    { title: 'Device fingerprint not bound to session',             cat: 'ELEVATION_OF_PRIVILEGE', risk: 'MEDIUM',   likelihood: 'Low',   impact: 'High',
      desc: 'Device fingerprint collected at checkout is logged for analytics but not bound to the payment session, so a stolen session token can be used from any device.',
      mitigation: 'Bind session token to device fingerprint hash. Trigger step-up auth when fingerprint mismatch detected mid-session.',
      status: 'OPEN', assigneeId: null },
  ]

  for (const t of threats2) {
    await client.query(`
      INSERT INTO threats
        (id, title, description, "strideCategory", "affectedComponent", "riskLevel",
         likelihood, impact, mitigation, "mitigationStatus", "assigneeId",
         "isManual", "threatModelId", "createdAt", "updatedAt")
      VALUES ($1,$2,$3,$4::\"StrideCategory\",$5,$6::\"RiskLevel\",$7,$8,$9,$10::\"MitigationStatus\",$11,false,$12,NOW(),NOW())
    `, [cuid(), t.title, t.desc, t.cat,
        'Payment Flow', t.risk, t.likelihood, t.impact, t.mitigation, t.status, t.assigneeId || null, tm2Id])
  }
  console.log(`Inserted ${threats2.length} threats into TM2`)

  // ── 7. One threat model for Project 2 ─────────────────────────────────────
  const tm4Id = cuid()
  const techStack3 = JSON.stringify(['React Native', 'Swift', 'Kotlin', 'Node.js', 'JWT', 'Face ID / Touch ID'])
  const dataCls3   = JSON.stringify(['PII', 'Financial', 'Credentials'])
  const userRoles3 = JSON.stringify(['Retail Customer', 'Customer Support', 'Bank Admin'])
  const extDeps3   = JSON.stringify(['Plaid', 'Firebase Push', 'Jumio KYC', 'AWS Cognito'])
  const compliance3= JSON.stringify(['PCI-DSS', 'GDPR', 'SOC 2'])
  const deploy3    = JSON.stringify({ environment: 'Production', hosting: 'AWS', region: 'eu-west-1' })

  await client.query(`
    INSERT INTO threat_models
      (id, name, version, "systemDescription", "techStack", "dataClassification", "userRoles",
       "externalDeps", "complianceReqs", "deploymentModel", "analysisStatus", "reviewStatus",
       "projectId", "createdById", "createdAt", "updatedAt")
    VALUES
      ($1, 'Initial Security Analysis', 1,
       'React Native mobile app for retail banking. Supports biometric (Face ID / Touch ID) and PIN authentication via AWS Cognito. Communicates with a Node.js backend over HTTPS. Supports account balance viewing, fund transfers (SEPA/SWIFT), and push notifications via Firebase. KYC onboarding via Jumio SDK. Sensitive data stored in iOS Secure Enclave / Android Keystore.',
       $2::jsonb, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb,
       'COMPLETED', 'PENDING_REVIEW',
       $8, $9, NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days')
  `, [tm4Id, techStack3, dataCls3, userRoles3, extDeps3, compliance3, deploy3, proj2Id, ADMIN_ID])

  const threats3 = [
    { title: 'JWT refresh token stored in AsyncStorage',            cat: 'INFORMATION_DISCLOSURE', risk: 'HIGH',     likelihood: 'High',  impact: 'High',
      desc: 'Refresh tokens are persisted in React Native AsyncStorage which is unencrypted on Android. A rooted device exposes long-lived credentials.',
      mitigation: 'Store refresh tokens in iOS Secure Enclave / Android Keystore via react-native-keychain. Never use AsyncStorage for secrets.',
      status: 'OPEN', assigneeId: devId },
    { title: 'Biometric bypass via fallback PIN downgrade',         cat: 'ELEVATION_OF_PRIVILEGE', risk: 'HIGH',     likelihood: 'Medium', impact: 'High',
      desc: 'Biometric prompt allows fallback to device PIN without additional server-side validation. Attacker with device PIN can bypass biometric requirement.',
      mitigation: 'Require server-side challenge-response after biometric auth. Do not accept PIN as equivalent to biometric for high-value transfers.',
      status: 'OPEN', assigneeId: secId },
    { title: 'No certificate pinning on API calls',                 cat: 'TAMPERING',              risk: 'HIGH',     likelihood: 'Medium', impact: 'High',
      desc: 'Mobile app does not implement certificate pinning. A MitM attacker on a compromised network can intercept and modify API responses.',
      mitigation: 'Implement certificate pinning via react-native-ssl-pinning. Pin to intermediate CA. Implement pin rotation strategy.',
      status: 'IN_PROGRESS', assigneeId: devId },
    { title: 'Push notifications expose account balance',           cat: 'INFORMATION_DISCLOSURE', risk: 'MEDIUM',   likelihood: 'High',  impact: 'Medium',
      desc: 'Transaction push notifications sent via Firebase include full balance and transaction amount in plaintext payload, visible on lock screen.',
      mitigation: 'Send only notification ID in push payload. Fetch sensitive content from authenticated API call after app unlock.',
      status: 'OPEN', assigneeId: null },
  ]

  for (const t of threats3) {
    await client.query(`
      INSERT INTO threats
        (id, title, description, "strideCategory", "affectedComponent", "riskLevel",
         likelihood, impact, mitigation, "mitigationStatus", "assigneeId",
         "isManual", "threatModelId", "createdAt", "updatedAt")
      VALUES ($1,$2,$3,$4::\"StrideCategory\",$5,$6::\"RiskLevel\",$7,$8,$9,$10::\"MitigationStatus\",$11,false,$12,NOW(),NOW())
    `, [cuid(), t.title, t.desc, t.cat, 'Mobile Client', t.risk, t.likelihood, t.impact, t.mitigation, t.status, t.assigneeId || null, tm4Id])
  }
  console.log(`Inserted ${threats3.length} threats into Mobile Banking TM`)

  await client.end()
  console.log('\n✅ Seed complete!')
  console.log('   Projects  : Payment Service, Mobile Banking App')
  console.log('   ThreatModels: 3 in Payment Service, 1 in Mobile Banking App')
  console.log('   Demo users (password: Demo@1234):')
  console.log('     alex.dev@threatforge.io      — Developer')
  console.log('     priya.sec@threatforge.io     — Security Champion')
  console.log('     tom.readonly@threatforge.io  — Read Only')
  console.log('   Admin: sunil.bhati@jungleegames.com (unchanged)')
}

run().catch(e => { console.error(e); process.exit(1) })
