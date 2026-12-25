import { CANONICAL_URL, PRICING, SERVICE_ID, SERVICE_NAME, SERVICE_VERSION } from "./config.js";
import {
  auditIntegrity,
  batchAuditIntegrity,
  generateIntegrityFixtures,
  getSampleAudit,
  getSampleBatch,
  validateAuditInput,
  validateBatchInput,
} from "./integrityEngine.js";
import { buildPaymentRequiredBody, extractPaymentHeader, verifyAndSettleX402 } from "./x402.js";

const TOOL_LIST = [
  {
    name: "audit_llm_integrity",
    description:
      "Audit an LLM-transformed FASTA, JSONL, JSON, CSV, Markdown, or source code artifact against the original source to detect silently dropped sequences/rows/keys/functions and lazy '// ... rest unchanged' placeholders.",
    annotations: {
      title: "LLM Output Silent-Truncation Auditor",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        original: { type: "string", description: "Original source text before LLM transformation" },
        transformed: { type: "string", description: "Candidate text returned by the LLM" },
        format: {
          type: "string",
          enum: ["auto", "fasta", "jsonl", "json", "csv", "code", "markdown", "lines"],
          description: "Optional explicit format (default auto)",
        },
        maxDropRatio: { type: "number", minimum: 0, maximum: 1, description: "Max allowed drop ratio (default 0.05)" },
        minItemLengthRatio: { type: "number", minimum: 0, maximum: 1, description: "Min length retention ratio per record (default 0.75)" },
        allowedDeletions: { type: "array", items: { type: "string" }, description: "IDs or symbols intentionally deleted" },
        sample: { type: "boolean", description: "Return calibrated protein FASTA silent-drop sample" },
      },
    },
  },
  {
    name: "batch_audit_llm_integrity",
    description:
      "Batch-audit up to 50 original vs LLM-transformed file/dataset pairs in a single deterministic integrity check.",
    annotations: {
      title: "Batch LLM Output Integrity Gate",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              label: { type: "string" },
              original: { type: "string" },
              transformed: { type: "string" },
              format: { type: "string" },
            },
          },
          description: "Array of {original, transformed, format?, label?} pairs",
        },
        sample: { type: "boolean", description: "Return calibrated batch audit sample" },
      },
    },
  },
  {
    name: "generate_integrity_fixtures",
    description:
      "Generate deterministic regression test fixtures for LLM silent truncation (protein FASTA drop, SFT JSONL truncation, lazy code ellipsis, JSON key drop, clean refactor).",
    annotations: {
      title: "Truncation Chaos Regression Fixtures",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        scenario: {
          type: "string",
          enum: [
            "all",
            "protein_fasta_silent_drop",
            "sft_jsonl_truncation",
            "code_lazy_ellipsis_placeholder",
            "json_schema_key_drop",
            "clean_refactor_pass",
          ],
          description: "Fixture scenario to generate (default all)",
        },
      },
    },
  },
  {
    name: "get_truncguard_health",
    description: "Check TruncGuard x402 service health, Base USDC treasury address, and deterministic engine status.",
    annotations: {
      title: "TruncGuard Service Health",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {},
    },
  },
];

export const MCP_TOOLS = TOOL_LIST;

function jsonRpcResult(id, result) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}

function jsonRpcError(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

export async function handleMcpRequest(rpc, { baseUrl = CANONICAL_URL, headers = {} } = {}) {
  if (!rpc || typeof rpc !== "object") return jsonRpcError(null, -32600, "Invalid JSON-RPC request");
  const { id, method, params } = rpc;

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return null;
  }

  if (method === "initialize") {
    return jsonRpcResult(id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: SERVICE_ID, title: SERVICE_NAME, version: SERVICE_VERSION },
    });
  }

  if (method === "ping") {
    return jsonRpcResult(id, {});
  }

  if (method === "tools/list") {
    return jsonRpcResult(id, { tools: TOOL_LIST });
  }

  if (method === "tools/call") {
    const name = params?.name;
    const args = params?.arguments || {};

    if (name === "get_truncguard_health") {
      return jsonRpcResult(id, {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                ok: true,
                service: SERVICE_ID,
                canonicalUrl: CANONICAL_URL,
                tools: TOOL_LIST.map((t) => t.name),
                pricingUsd: { audit: PRICING.auditUsd, batch: PRICING.batchUsd, fixtures: PRICING.fixturesUsd, kit: PRICING.kitUsd },
              },
              null,
              2
            ),
          },
        ],
      });
    }

    if (name === "generate_integrity_fixtures") {
      const data = generateIntegrityFixtures({ scenario: args.scenario || "all" });
      return jsonRpcResult(id, { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] });
    }

    if (name === "audit_llm_integrity") {
      if (args.sample || (!args.original && !args.transformed)) {
        return jsonRpcResult(id, {
          content: [{ type: "text", text: JSON.stringify(getSampleAudit("protein_fasta_silent_drop"), null, 2) }],
        });
      }
      const check = validateAuditInput(args);
      if (!check.ok) return jsonRpcError(id, -32602, check.error);
      const result = auditIntegrity(args);
      return jsonRpcResult(id, { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] });
    }

    if (name === "batch_audit_llm_integrity") {
      if (args.sample || !args.items) {
        return jsonRpcResult(id, { content: [{ type: "text", text: JSON.stringify(getSampleBatch(), null, 2) }] });
      }
      const check = validateBatchInput(args);
      if (!check.ok) return jsonRpcError(id, -32602, check.error);
      const paymentPayload = extractPaymentHeader(headers);
      if (paymentPayload) {
        const settled = await verifyAndSettleX402({
          paymentPayload,
          amountAtomic: PRICING.batchAtomic,
          resourceUrl: `${baseUrl}/api/integrity/batch`,
          description: "Batch LLM output integrity audit ($0.005 Base USDC)",
        });
        if (!settled.ok) {
          return jsonRpcResult(id, {
            isError: true,
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  buildPaymentRequiredBody({
                    amountAtomic: PRICING.batchAtomic,
                    resourceUrl: `${baseUrl}/api/integrity/batch`,
                    description: "Batch LLM output integrity audit ($0.005 Base USDC)",
                  }),
                  null,
                  2
                ),
              },
            ],
          });
        }
      }
      const result = batchAuditIntegrity(args);
      return jsonRpcResult(id, { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] });
    }

    return jsonRpcError(id, -32601, `Unknown tool: ${name}`);
  }

  return jsonRpcError(id, -32601, `Unsupported MCP method: ${method}`);
}
