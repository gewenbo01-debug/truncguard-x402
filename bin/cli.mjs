#!/usr/bin/env node
import fs from "node:fs";
import readline from "node:readline";
import { auditIntegrity, generateIntegrityFixtures, getSampleAudit } from "../src/integrityEngine.js";
import { handleMcpRequest } from "../src/mcp.js";

const args = process.argv.slice(2);

function getArg(flag, fallback = null) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith("--")) return args[idx + 1];
  return fallback;
}

if (args.includes("--stdio")) {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const rpc = JSON.parse(trimmed);
      const reply = await handleMcpRequest(rpc);
      if (reply !== null) process.stdout.write(`${JSON.stringify(reply)}\n`);
    } catch (err) {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } })}\n`
      );
    }
  });
} else if (args.includes("--audit")) {
  const idx = args.indexOf("--audit");
  const origFile = args[idx + 1];
  const candFile = args[idx + 2];
  if (args.includes("--sample") || !origFile || !candFile || origFile.startsWith("--")) {
    console.log(JSON.stringify(getSampleAudit(getArg("--scenario", "protein_fasta_silent_drop")), null, 2));
  } else {
    const out = auditIntegrity({
      original: fs.readFileSync(origFile, "utf8"),
      transformed: fs.readFileSync(candFile, "utf8"),
      format: getArg("--format", "auto"),
    });
    console.log(JSON.stringify(out, null, 2));
    if (out.verdict === "FAIL") process.exitCode = 1;
  }
} else if (args.includes("--fixtures")) {
  const scenario = getArg("--fixtures", "all");
  console.log(JSON.stringify(generateIntegrityFixtures({ scenario }), null, 2));
} else {
  console.log(`TruncGuard x402 CLI (https://truncguard.psyverse.fun)
Usage:
  truncguard-x402 --stdio
  truncguard-x402 --audit <original_file> <transformed_file> [--format auto|fasta|jsonl|json|csv|code]
  truncguard-x402 --audit --sample [--scenario protein_fasta_silent_drop]
  truncguard-x402 --fixtures [all|protein_fasta_silent_drop|...]`);
}
