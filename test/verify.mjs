import assert from "node:assert/strict";
import http from "node:http";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  auditIntegrity,
  batchAuditIntegrity,
  generateIntegrityFixtures,
  getSampleAudit,
  validateAuditInput,
  validateBatchInput,
} from "../src/integrityEngine.js";
import { handleMcpRequest, MCP_TOOLS } from "../src/mcp.js";
import { routeRequest } from "../src/router.js";
import {
  buildSampleZipBuffer,
  buildZipBuffer,
  evaluateTransferReceipt,
  signKitToken,
  verifyKitToken,
} from "../src/txVerifier.js";
import { TRUNCGUARD_GUIDES } from "../src/config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

// 1. Deterministic engine across all 5 fixtures
const fixturesRes = generateIntegrityFixtures({ scenario: "all" });
assert.equal(fixturesRes.count, 5);
for (const fx of fixturesRes.fixtures) {
  const audited = auditIntegrity(fx.input);
  assert.equal(audited.verdict, fx.expectedVerdict, `Fixture ${fx.scenario} verdict mismatch`);
  assert.equal(audited.metrics.droppedCount, fx.expectedDroppedCount);
  assert.equal(audited.metrics.truncatedCount, fx.expectedTruncatedCount);
  assert.equal(audited.metrics.lazyPlaceholderCount, fx.expectedPlaceholderCount);
}

const proteinFail = getSampleAudit("protein_fasta_silent_drop");
assert.equal(proteinFail.detectedFormat, "fasta");
assert.equal(proteinFail.verdict, "FAIL");
assert.equal(proteinFail.droppedItems[0].id, "sp|P38398|BRCA1_HUMAN");
assert.equal(proteinFail.truncatedItems[0].id, "sp|P01116|RASK_HUMAN");

const codeFail = getSampleAudit("code_lazy_ellipsis_placeholder");
assert.equal(codeFail.detectedFormat, "code");
assert.equal(codeFail.verdict, "FAIL");
assert.ok(codeFail.lazyPlaceholders.length >= 1);
assert.ok(codeFail.droppedItems.some((d) => d.id === "enforceDailySpendCap"));

const cleanPass = getSampleAudit("clean_refactor_pass");
assert.equal(cleanPass.verdict, "PASS");
assert.equal(cleanPass.integrityScore, 100);

const batchRes = batchAuditIntegrity({
  items: [fixturesRes.fixtures[0].input, fixturesRes.fixtures[4].input],
});
assert.equal(batchRes.batchVerdict, "FAIL");
assert.equal(batchRes.passCount, 1);
assert.equal(batchRes.failCount, 1);

assert.equal(validateAuditInput({ original: "", transformed: "x" }).ok, false);
assert.equal(validateBatchInput({ items: [] }).ok, false);

// 2. ZIP & 5-chain USDC/USDT verifier
const fullZip = buildZipBuffer();
assert.equal(fullZip.subarray(0, 2).toString("utf8"), "PK");
const sampleZip = buildSampleZipBuffer();
assert.equal(sampleZip.subarray(0, 2).toString("utf8"), "PK");

const tok = signKitToken({ txHash: "0x" + "b".repeat(64), chain: "base", symbol: "USDC", amountUsd: 19 });
assert.equal(verifyKitToken(tok).valid, true);

const baseOk = evaluateTransferReceipt({
  chainKey: "base",
  receipt: {
    status: "0x1",
    logs: [
      {
        address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        topics: [
          "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
          "0x0000000000000000000000001111111111111111111111111111111111111111",
          "0x000000000000000000000000240c74a953fc04fe8cd713c68b53e94d9b449f8c",
        ],
        data: "0x" + (19_000_000n).toString(16),
      },
    ],
  },
});
assert.equal(baseOk.ok, true);
assert.equal(baseOk.symbol, "USDC");
assert.equal(baseOk.amountUsd, 19);

// 3. MCP Tools & Annotations
const mcpList = await handleMcpRequest({ jsonrpc: "2.0", id: 1, method: "tools/list" });
assert.equal(mcpList.result.tools.length, MCP_TOOLS.length);
for (const tool of mcpList.result.tools) {
  assert.equal(tool.annotations.readOnlyHint, true);
  assert.equal(tool.inputSchema.additionalProperties, false);
}
const mcpCall = await handleMcpRequest({
  jsonrpc: "2.0",
  id: 2,
  method: "tools/call",
  params: { name: "audit_llm_integrity", arguments: { sample: true } },
});
assert.ok(mcpCall.result.content[0].text.includes("sp|P38398|BRCA1_HUMAN"));

// 4. HTTP Router end-to-end checks
const server = http.createServer((req, res) => routeRequest(req, res));
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

try {
  for (const p of [
    "/",
    "/icon.svg",
    "/robots.txt",
    "/sitemap.xml",
    "/llms.txt",
    "/.well-known/x402.json",
    "/.well-known/mcp.json",
    "/openapi.json",
    "/api/health",
    "/api/sample/audit",
    "/api/sample/batch",
    "/api/sample/fixtures",
    "/api/kit-manifest",
    "/api/sample-kit",
    "/report?scenario=protein_fasta_silent_drop",
    "/badge.svg?scenario=protein_fasta_silent_drop",
    `/guides/${TRUNCGUARD_GUIDES[0].slug}`,
  ]) {
    const r = await fetch(`${base}${p}`);
    assert.equal(r.status, 200, `Expected 200 for ${p}, got ${r.status}`);
    const rh = await fetch(`${base}${p}`, { method: "HEAD" });
    assert.equal(rh.status, 200, `Expected HEAD 200 for ${p}, got ${rh.status}`);
  }

  for (const paidPath of ["/api/integrity/audit", "/api/integrity/batch", "/api/integrity/fixtures"]) {
    const r = await fetch(`${base}${paidPath}`, { method: paidPath.endsWith("fixtures") ? "GET" : "POST" });
    assert.equal(r.status, 402, `Expected 402 on ${paidPath}`);
    assert.ok(r.headers.get("payment-required"), `Missing PAYMENT-REQUIRED on ${paidPath}`);
  }

  const dlRes = await fetch(`${base}/api/download-kit?token=${encodeURIComponent(tok)}`);
  assert.equal(dlRes.status, 200);
  const dlBuf = Buffer.from(await dlRes.arrayBuffer());
  assert.equal(dlBuf.subarray(0, 2).toString("utf8"), "PK");

  // 5. CLI stdio MCP + sample audit check
  const cliStdio = spawnSync(
    "node",
    ["bin/cli.mjs", "--stdio"],
    {
      cwd: ROOT_DIR,
      input: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/list" }) + "\n",
      encoding: "utf8",
    }
  );
  assert.equal(cliStdio.status, 0);
  assert.ok(cliStdio.stdout.includes("audit_llm_integrity"));

  const cliSample = spawnSync("node", ["bin/cli.mjs", "--audit", "--sample"], { cwd: ROOT_DIR, encoding: "utf8" });
  assert.equal(cliSample.status, 0);
  assert.ok(cliSample.stdout.includes("sp|P38398|BRCA1_HUMAN"));
} finally {
  server.close();
}

console.log("TruncGuard x402: ALL TESTS PASSED");
