# TruncGuard x402

Deterministic LLM silent-truncation & data-integrity auditor for **FASTA protein SFT datasets**, **JSONL/JSON/CSV files**, and **AI-edited source code** (`// ... rest unchanged`, deleted tests/functions, silent row shrinkage).

[![Glama MCP](https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/truncguard-x402/badge.svg)](https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/truncguard-x402)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-gewenbo01-debug-truncguard-x402-a3ef673d/badge.svg)](https://www.tensorblock.co/mcp/servers/github-gewenbo01-debug-truncguard-x402-a3ef673d)


## Links

- **Live:** [truncguard.psyverse.fun](https://truncguard.psyverse.fun)
- **MCP Endpoint:** `https://truncguard.psyverse.fun/mcp`
- **GitHub:** [github.com/gewenbo01-debug/truncguard-x402](https://github.com/gewenbo01-debug/truncguard-x402)
- **Sovereign AI Bundle:** [sovereign-ai.psyverse.fun](https://sovereign-ai.psyverse.fun)

## Paid x402 Endpoints (Base USDC · `eip155:8453`)

- `POST /api/integrity/audit` (`$0.002`) — Deterministic format-aware diff catching dropped IDs, shrunk payloads & lazy placeholders
- `POST /api/integrity/batch` (`$0.005`) — Batch-audit up to 50 file/dataset pairs
- `GET /api/integrity/fixtures` (`$0.002`) — 5 calibrated truncation chaos regression fixtures

## Local CLI & `stdio` MCP

```bash
npx -y github:gewenbo01-debug/truncguard-x402 --stdio
npx -y github:gewenbo01-debug/truncguard-x402 --audit before.fasta after.fasta
```

## Self-Hosted CI & SDK Kit ($19 MIT)

Includes Node SDK wrapper (`SilentTruncationError`), Python FASTA/JSONL SFT verifier, GitHub Action PR gate, and Git pre-commit hook via 5-chain USDC/USDT or PayPal.

## About

Part of the [Psyverse](https://psyverse.fun) portfolio by [Gewenbo](https://psyverse.fun).
