import {
  BASE_USDC_ADDRESS,
  CANONICAL_URL,
  GITHUB_REPO_URL,
  HUB_URL,
  PAYMENT_PORTAL,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
  TRUNCGUARD_GUIDES,
} from "./config.js";
import { generateIntegrityFixtures, getSampleAudit, getSampleBatch } from "./integrityEngine.js";

function buildAccept(amountAtomic, description, resourceUrl) {
  return [
    {
      scheme: "exact",
      network: "eip155:8453",
      amount: String(amountAtomic),
      asset: BASE_USDC_ADDRESS,
      payTo: PAY_TO_ADDRESS,
      maxTimeoutSeconds: 120,
      extra: {
        name: "USD Coin",
        version: "2",
        resource: resourceUrl,
        description,
      },
    },
  ];
}

export function buildX402Catalog(baseUrl = CANONICAL_URL) {
  const endpoints = [
    {
      method: "POST",
      url: `${baseUrl}/api/integrity/audit`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Audit an LLM-transformed FASTA, JSONL, JSON, CSV, or code artifact against its original source for silent drops, truncation, and lazy ellipsis placeholders ($0.002 Base USDC)",
      accepts: buildAccept(
        PRICING.auditAtomic,
        "LLM silent-truncation & data-integrity audit ($0.002 Base USDC)",
        `${baseUrl}/api/integrity/audit`
      ),
    },
    {
      method: "POST",
      url: `${baseUrl}/api/integrity/batch`,
      pricing: "$0.005 USDC (Base)",
      description:
        "Batch-audit up to 50 original/transformed file or SFT dataset pairs in one deterministic pass ($0.005 Base USDC)",
      accepts: buildAccept(
        PRICING.batchAtomic,
        "Batch LLM output integrity audit up to 50 pairs ($0.005 Base USDC)",
        `${baseUrl}/api/integrity/batch`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/integrity/fixtures`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Generate 5 calibrated truncation chaos fixtures (FASTA protein drop, SFT JSONL truncation, lazy ellipsis code edit, JSON key drop, clean refactor) ($0.002 Base USDC)",
      accepts: buildAccept(
        PRICING.fixturesAtomic,
        "Calibrated LLM truncation regression fixtures ($0.002 Base USDC)",
        `${baseUrl}/api/integrity/fixtures`
      ),
    },
  ];

  return {
    version: "x402/2",
    x402Version: 2,
    service: `${SERVICE_NAME} — Deterministic LLM Silent-Truncation & Data-Integrity Auditor`,
    payTo: PAY_TO_ADDRESS,
    network: "eip155:8453",
    sampleUrl: `${baseUrl}/api/sample/audit`,
    resources: [
      `${baseUrl}/api/integrity/audit`,
      `${baseUrl}/api/integrity/batch`,
      `${baseUrl}/api/integrity/fixtures`,
    ],
    accepts: endpoints[0].accepts,
    endpoints,
    discovery: {
      mcp: `${baseUrl}/mcp`,
      mcpManifest: `${baseUrl}/.well-known/mcp.json`,
      openapi: `${baseUrl}/openapi.json`,
      llms: `${baseUrl}/llms.txt`,
    },
    hub: HUB_URL,
  };
}

export function buildMcpManifest(baseUrl = CANONICAL_URL) {
  return {
    name: SERVICE_ID,
    displayName: SERVICE_NAME,
    version: SERVICE_VERSION,
    description:
      "Catch LLM silent truncation, dropped FASTA protein sequences, missing JSONL/JSON keys, and '// ... rest unchanged' placeholders.",
    url: baseUrl,
    remotes: [{ type: "streamable-http", url: `${baseUrl}/mcp` }],
    x402: {
      network: "eip155:8453",
      asset: BASE_USDC_ADDRESS,
      payTo: PAY_TO_ADDRESS,
      endpoints: [
        { path: "/api/integrity/audit", method: "POST", priceUsd: "0.002", amountAtomic: PRICING.auditAtomic },
        { path: "/api/integrity/batch", method: "POST", priceUsd: "0.005", amountAtomic: PRICING.batchAtomic },
        { path: "/api/integrity/fixtures", method: "GET", priceUsd: "0.002", amountAtomic: PRICING.fixturesAtomic },
      ],
    },
    repository: GITHUB_REPO_URL,
  };
}

export function buildOpenApiSpec(baseUrl = CANONICAL_URL) {
  const sampleAudit = getSampleAudit("protein_fasta_silent_drop");
  const sampleBatch = getSampleBatch();
  const sampleFixtures = generateIntegrityFixtures({ scenario: "all" });

  return {
    openapi: "3.1.0",
    info: {
      title: SERVICE_NAME,
      version: SERVICE_VERSION,
      description:
        "Deterministic LLM silent-truncation & data-integrity auditor for FASTA protein SFT datasets, JSONL/JSON/CSV files, and AI-edited code via x402 ($0.002) & MCP.",
      contact: { name: "Psyverse", url: PAYMENT_PORTAL },
      "x-guidance": `1. Test FREE /api/health, /api/sample/audit, /api/sample/batch, /api/sample/fixtures, or /mcp first. 2. Paid x402 routes require EIP-3009 Base USDC to ${PAY_TO_ADDRESS} via PAYMENT-SIGNATURE ($0.002–$0.005). 3. Self-host the $19 TruncGuard CI & SDK Kit via POST /api/verify-tx.`,
    },
    servers: [{ url: baseUrl }],
    paths: {
      "/api/health": {
        get: {
          operationId: "getHealth",
          summary: "Service health and endpoint pricing",
          security: [],
          responses: { "200": { description: "Healthy service status JSON" } },
        },
      },
      "/api/sample/audit": {
        get: {
          operationId: "getSampleAudit",
          summary: "Calibrated offline LLM truncation audit sample",
          security: [],
          responses: {
            "200": { description: "Sample integrity audit JSON", content: { "application/json": { example: sampleAudit } } },
          },
        },
      },
      "/api/sample/batch": {
        get: {
          operationId: "getSampleBatch",
          summary: "Calibrated offline batch integrity audit sample",
          security: [],
          responses: {
            "200": { description: "Sample batch integrity JSON", content: { "application/json": { example: sampleBatch } } },
          },
        },
      },
      "/api/sample/fixtures": {
        get: {
          operationId: "getSampleFixtures",
          summary: "Calibrated 5-scenario truncation chaos fixtures sample",
          security: [],
          responses: {
            "200": { description: "Sample chaos fixtures JSON", content: { "application/json": { example: sampleFixtures } } },
          },
        },
      },
      "/api/integrity/audit": {
        post: {
          operationId: "auditIntegrityPost",
          summary: "Audit original vs LLM-transformed payload for silent drops & truncation ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: String(PRICING.auditUsd), currency: "USD" },
          },
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["original", "transformed"],
                  properties: {
                    original: { type: "string" },
                    transformed: { type: "string" },
                    format: { type: "string", enum: ["auto", "fasta", "jsonl", "json", "csv", "code", "markdown", "lines"] },
                    maxDropRatio: { type: "number", example: 0.05 },
                    minItemLengthRatio: { type: "number", example: 0.75 },
                    allowedDeletions: { type: "array", items: { type: "string" } },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Integrity audit JSON" }, "402": { description: "Payment Required (x402 Base USDC)" } },
        },
      },
      "/api/integrity/batch": {
        post: {
          operationId: "batchAuditIntegrityPost",
          summary: "Batch-audit up to 50 original vs transformed artifact pairs ($0.005 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: String(PRICING.batchUsd), currency: "USD" },
          },
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["items"],
                  properties: {
                    items: { type: "array", items: { type: "object" } },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Batch integrity verdict JSON" }, "402": { description: "Payment Required (x402 Base USDC)" } },
        },
      },
      "/api/integrity/fixtures": {
        get: {
          operationId: "getIntegrityFixturesGet",
          summary: "Generate calibrated silent-truncation regression fixtures ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: String(PRICING.fixturesUsd), currency: "USD" },
          },
          parameters: [
            { name: "scenario", in: "query", required: false, schema: { type: "string", default: "all" } },
          ],
          responses: { "200": { description: "Truncation fixtures JSON" }, "402": { description: "Payment Required (x402 Base USDC)" } },
        },
      },
      "/mcp": {
        post: {
          operationId: "mcpRpc",
          summary: "Streamable HTTP MCP endpoint (4 read-only integrity audit tools)",
          security: [],
          responses: { "200": { description: "JSON-RPC 2.0 MCP response" } },
        },
      },
    },
  };
}

export function buildLlmsTxt(baseUrl = CANONICAL_URL) {
  return `# ${SERVICE_NAME}

> Deterministic LLM silent-truncation & data-integrity auditor: catch dropped FASTA sequences, missing JSONL/JSON keys, deleted code functions/tests, and '// ... rest unchanged' edits via x402 ($0.002) & MCP.

## Free Sample & Discovery Endpoints
- Home & Interactive Integrity Auditor: ${baseUrl}/
- OpenAPI 3.1 Spec: ${baseUrl}/openapi.json
- x402 Catalog: ${baseUrl}/.well-known/x402.json
- MCP Streamable HTTP: ${baseUrl}/mcp
- Sample FASTA/JSONL/Code Audit: ${baseUrl}/api/sample/audit
- Sample Batch Audit: ${baseUrl}/api/sample/batch
- Sample Truncation Chaos Fixtures: ${baseUrl}/api/sample/fixtures

## Paid x402 Endpoints (Base Mainnet USDC · eip155:8453)
- POST ${baseUrl}/api/integrity/audit ($0.002 USDC) — Audit original vs transformed FASTA/JSONL/JSON/CSV/code for silent drops & lazy placeholders
- POST ${baseUrl}/api/integrity/batch ($0.005 USDC) — Batch audit up to 50 artifact pairs in one deterministic request
- GET ${baseUrl}/api/integrity/fixtures ($0.002 USDC) — Generate 5 calibrated silent-truncation regression fixtures

## Self-Hosted Kit & Bundle
- TruncGuard CI & SDK Kit ($19 ZIP, 6 files): ${baseUrl}/#kit
- All-Kit Sovereign AI Bundle ($59): ${HUB_URL}
- CLI: npx -y github:gewenbo01-debug/truncguard-x402 --stdio
- Guides: ${TRUNCGUARD_GUIDES.map((g) => `${baseUrl}/guides/${g.slug}`).join(" | ")}
`;
}
