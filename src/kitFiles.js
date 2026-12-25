import { CANONICAL_URL, PAYMENT_PORTAL, PAY_TO_ADDRESS } from "./config.js";

export function buildTruncGuardKitFiles() {
  return [
    {
      name: "01-truncguard-sdk-wrapper.mjs",
      content: `/**
 * TruncGuard Zero-Dependency LLM Output Integrity Wrapper (MIT License)
 * Wrap Anthropic/OpenAI/fetch transforms and fail fast if the model silently drops rows or emits lazy ellipses.
 */
import { auditIntegrity } from "./05-truncguard-cli-probe.mjs";

export class SilentTruncationError extends Error {
  constructor(report) {
    super(
      \`TruncGuard blocked LLM output (\${report.detectedFormat}): score=\${report.integrityScore}/100, dropped=\${report.metrics.droppedCount}, truncated=\${report.metrics.truncatedCount}, placeholders=\${report.metrics.lazyPlaceholderCount}\`
    );
    this.name = "SilentTruncationError";
    this.report = report;
  }
}

export async function runGuardedTransform({ original, callModel, format = "auto", minScore = 95, allowedDeletions = [] }) {
  const transformed = await callModel(original);
  const report = auditIntegrity({ original, transformed, format, allowedDeletions });
  if (report.verdict === "FAIL" || report.integrityScore < minScore) {
    throw new SilentTruncationError(report);
  }
  return { transformed, report };
}
`,
    },
    {
      name: "02-truncguard-sft-verifier.py",
      content: `#!/usr/bin/env python3
"""
TruncGuard SFT Dataset Verifier (FASTA / JSONL / CSV) — MIT License.
Fails CI/training prep if an LLM dropped sequence IDs, shrunk residues, or injected '...' placeholders.
"""
import json
import sys
from pathlib import Path

PLACEHOLDERS = ("// ... rest", "# ... existing", "[truncated]", "[omitted]", "...")


def verify_fasta(orig_text: str, new_text: str, min_ratio: float = 0.95) -> list[str]:
    def parse(txt: str) -> dict[str, str]:
        out: dict[str, str] = {}
        cur = None
        for line in txt.splitlines():
            s = line.strip()
            if not s:
                continue
            if s.startswith(">"):
                cur = s[1:].split()[0]
                out.setdefault(cur, "")
            elif cur is not None:
                out[cur] += s
        return out

    o, n = parse(orig_text), parse(new_text)
    errors = []
    for k, seq in o.items():
        if k not in n:
            errors.append(f"DROPPED_FASTA_ID:{k}")
        elif "..." in n[k] or "[truncated]" in n[k].lower():
            errors.append(f"TRUNCATED_FASTA_MARKER:{k}")
        elif len(seq) > 0 and len(n[k]) / len(seq) < min_ratio:
            errors.append(f"FASTA_SHRINKAGE:{k}:{len(n[k])}/{len(seq)}")
    return errors


def verify_jsonl(orig_text: str, new_text: str, id_key: str = "id") -> list[str]:
    o_rows = [json.loads(l) for l in orig_text.splitlines() if l.strip()]
    n_rows = [json.loads(l) for l in new_text.splitlines() if l.strip()]
    errors = []
    n_map = {str(r[id_key]): r for r in n_rows if isinstance(r, dict) and id_key in r}
    for idx, r in enumerate(o_rows):
        if isinstance(r, dict) and id_key in r:
            rid = str(r[id_key])
            if rid not in n_map:
                errors.append(f"DROPPED_JSONL_ID:{rid}")
            else:
                raw = json.dumps(n_map[rid], ensure_ascii=False)
                if any(p in raw for p in ("[truncated]", "[omitted]")):
                    errors.append(f"PLACEHOLDER_IN_ROW:{rid}")
        elif idx >= len(n_rows):
            errors.append(f"DROPPED_POSITIONAL_ROW:{idx + 1}")
    return errors


if __name__ == "__main__":
    if len(sys.argv) < 4:
        print("Usage: python3 02-truncguard-sft-verifier.py <fasta|jsonl> <orig_file> <new_file>")
        sys.exit(2)
    mode, orig_p, new_p = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
    o_txt, n_txt = orig_p.read_text(encoding="utf-8"), new_p.read_text(encoding="utf-8")
    errs = verify_fasta(o_txt, n_txt) if mode == "fasta" else verify_jsonl(o_txt, n_txt)
    print(json.dumps({"ok": len(errs) == 0, "errors": errs}, indent=2))
    sys.exit(0 if not errs else 1)
`,
    },
    {
      name: "03-github-action-pr-gate.yml",
      content: `name: TruncGuard AI Edit Integrity Gate
on:
  pull_request:
    types: [opened, synchronize, reopened]

jobs:
  truncguard-check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 2
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
      - name: Audit changed files for silent drops or lazy ellipsis placeholders
        run: |
          CHANGED=$(git diff --name-only HEAD~1 HEAD | grep -E '\\.(ts|tsx|js|jsx|mjs|py|rs|go|json|jsonl|fasta|fa)$' || true)
          for f in $CHANGED; do
            if git cat-file -e "HEAD~1:$f" 2>/dev/null && [ -f "$f" ]; then
              git show "HEAD~1:$f" > /tmp/orig_file
              node ./05-truncguard-cli-probe.mjs /tmp/orig_file "$f"
            fi
          done
`,
    },
    {
      name: "04-pre-commit-truncguard.sh",
      content: `#!/usr/bin/env bash
set -euo pipefail
# Copy to .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit
FILES=$(git diff --cached --name-only --diff-filter=M | grep -E '\\.(ts|tsx|js|mjs|py|rs|go|json|jsonl|fasta|fa)$' || true)
for f in $FILES; do
  TMP_ORIG=$(mktemp)
  git show "HEAD:$f" > "$TMP_ORIG" 2>/dev/null || { rm -f "$TMP_ORIG"; continue; }
  node "$(git rev-parse --show-toplevel)/scripts/05-truncguard-cli-probe.mjs" "$TMP_ORIG" "$f"
  rm -f "$TMP_ORIG"
done
`,
    },
    {
      name: "05-truncguard-cli-probe.mjs",
      content: `#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const LAZY_RES = [
  /\\/\\/\\s*\\.{3}.*?(rest|unchanged|existing|omit|previous|remaining|more)/i,
  /#\\s*\\.{3}.*?(rest|unchanged|existing|omit|previous|remaining|more)/i,
  /\\/\\*\\s*\\.{0,3}\\s*(rest|existing|omitted|unchanged|truncated).*?\\*\\//i,
  /\\[(truncated|omitted|rest unchanged|ellipsis)\\]/i,
];

export function auditIntegrity({ original, transformed, format = "auto", allowedDeletions = [] }) {
  const allowed = new Set(allowedDeletions);
  const lazyPlaceholders = [];
  String(transformed || "").split(/\\r?\\n/).forEach((line, idx) => {
    if (LAZY_RES.some((r) => r.test(line)) && !String(original || "").includes(line.trim())) {
      lazyPlaceholders.push({ line: idx + 1, snippet: line.trim().slice(0, 120) });
    }
  });
  const droppedItems = [];
  if (format === "fasta" || /^>\\S+/m.test(original)) {
    const ids = (txt) => [...txt.matchAll(/^>(\\S+)/gm)].map((m) => m[1]);
    const newSet = new Set(ids(transformed));
    for (const id of ids(original)) {
      if (!newSet.has(id) && !allowed.has(id)) droppedItems.push({ kind: "fasta_sequence", id });
    }
  } else {
    const symRe = /^\\s*(?:export\\s+)?(?:async\\s+)?(?:function|def|fn|class)\\s+([A-Za-z_$][\\w$]*)/gm;
    const newSyms = new Set([...transformed.matchAll(symRe)].map((m) => m[1]));
    for (const m of original.matchAll(symRe)) {
      if (!newSyms.has(m[1]) && !allowed.has(m[1])) droppedItems.push({ kind: "symbol", id: m[1] });
    }
  }
  const origBytes = Buffer.byteLength(original, "utf8");
  const newBytes = Buffer.byteLength(transformed, "utf8");
  const verdict = lazyPlaceholders.length || droppedItems.length ? "FAIL" : "PASS";
  const score = Math.max(0, 100 - lazyPlaceholders.length * 30 - droppedItems.length * 25);
  return {
    ok: true,
    detectedFormat: format,
    verdict,
    integrityScore: score,
    metrics: { originalBytes: origBytes, transformedBytes: newBytes, droppedCount: droppedItems.length, truncatedCount: 0, lazyPlaceholderCount: lazyPlaceholders.length },
    droppedItems,
    lazyPlaceholders,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname) && process.argv.length >= 4) {
  const orig = fs.readFileSync(process.argv[2], "utf8");
  const cand = fs.readFileSync(process.argv[3], "utf8");
  const res = auditIntegrity({ original: orig, transformed: cand });
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.verdict === "PASS" ? 0 : 1);
}
`,
    },
    {
      name: "06-DEPLOYMENT-GUIDE.md",
      content: `# TruncGuard CI & SDK Integrity Kit v1.0 (MIT License)

Stop LLMs from silently deleting FASTA sequences, JSONL rows, or functions with \`// ... rest unchanged\`.

## Quick Start
1. Drop \`01-truncguard-sdk-wrapper.mjs\` and \`05-truncguard-cli-probe.mjs\` into your Node project.
2. Run \`python3 02-truncguard-sft-verifier.py fasta before.fasta after.fasta\` in SFT pipelines.
3. Add \`03-github-action-pr-gate.yml\` to \`.github/workflows/truncguard.yml\`.
4. Live hosted x402 API & MCP: ${CANONICAL_URL}
5. Treasury & Invoices: ${PAY_TO_ADDRESS} | ${PAYMENT_PORTAL}
`,
    },
  ];
}

export function buildSampleKitFiles() {
  return buildTruncGuardKitFiles().slice(0, 2);
}
