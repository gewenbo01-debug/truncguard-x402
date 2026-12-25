export const PORT = Number(process.env.PORT || 3000);
export const SERVICE_ID = "io.github.gewenbo01-debug/truncguard-x402";
export const SERVICE_NAME = "TruncGuard x402";
export const SERVICE_VERSION = "1.0.0";
export const CANONICAL_URL = "https://truncguard.psyverse.fun";
export const HUB_URL = "https://sovereign-ai.psyverse.fun";
export const PAYMENT_PORTAL = "https://psyverse.fun/payment";
export const PAYPAL_URL = "https://paypal.me/gewenbo888/19";
export const GITHUB_REPO_URL = "https://github.com/gewenbo01-debug/truncguard-x402";
export const GLAMA_CONNECTOR_URL = "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/truncguard-x402";
export const GLAMA_BADGE_URL = "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/truncguard-x402/badge.svg";

export const PAY_TO_ADDRESS = "0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C";
export const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const FACILITATOR_URL = process.env.X402_FACILITATOR_URL || "https://facilitator.payai.network";

export const LICENSE_SIGNING_SECRET =
  process.env.LICENSE_SIGNING_SECRET || "truncguard-x402-v1-hmac-signing-key-gewenbo";

export const PRICING = {
  auditUsd: 0.002,
  auditAtomic: "2000",
  batchUsd: 0.005,
  batchAtomic: "5000",
  fixturesUsd: 0.002,
  fixturesAtomic: "2000",
  kitUsd: 19,
};

export const EVM_PAYMENT_CHAINS = {
  base: {
    id: "base",
    chainId: 8453,
    name: "Base Mainnet",
    rpc: process.env.BASE_RPC_URL || "https://base-rpc.publicnode.com",
    tokens: {
      USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    },
    decimals: 6,
    explorer: "https://basescan.org/tx/",
  },
  arbitrum: {
    id: "arbitrum",
    chainId: 42161,
    name: "Arbitrum One",
    rpc: process.env.ARBITRUM_RPC_URL || "https://arbitrum-one-rpc.publicnode.com",
    tokens: {
      USDC: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
      USDT: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9",
    },
    decimals: 6,
    explorer: "https://arbiscan.io/tx/",
  },
  polygon: {
    id: "polygon",
    chainId: 137,
    name: "Polygon PoS",
    rpc: process.env.POLYGON_RPC_URL || "https://polygon-bor-rpc.publicnode.com",
    tokens: {
      USDC: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
      USDT: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F",
    },
    decimals: 6,
    explorer: "https://polygonscan.com/tx/",
  },
  ethereum: {
    id: "ethereum",
    chainId: 1,
    name: "Ethereum Mainnet",
    rpc: process.env.ETH_RPC_URL || "https://ethereum-rpc.publicnode.com",
    tokens: {
      USDC: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      USDT: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    },
    decimals: 6,
    explorer: "https://etherscan.io/tx/",
  },
  optimism: {
    id: "optimism",
    chainId: 10,
    name: "Optimism",
    rpc: process.env.OPTIMISM_RPC_URL || "https://mainnet.optimism.io",
    tokens: {
      USDC: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85",
      USDT: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58",
    },
    decimals: 6,
    explorer: "https://optimistic.etherscan.io/tx/",
  },
};

export const SAMPLE_SCENARIOS = [
  { mode: "audit", scenario: "protein_fasta_silent_drop", label: "Protein FASTA Silent Sequence Drop (FAIL)" },
  { mode: "audit", scenario: "sft_jsonl_truncation", label: "SFT JSONL Row & Payload Truncation (FAIL)" },
  { mode: "audit", scenario: "code_lazy_ellipsis_placeholder", label: "AI Code Edit Lazy Ellipsis & Deleted Tests (FAIL)" },
  { mode: "audit", scenario: "json_schema_key_drop", label: "JSON Config Silent Key Drop (FAIL)" },
  { mode: "audit", scenario: "clean_refactor_pass", label: "Verified Full-Retention Refactor (PASS)" },
  { mode: "batch", scenario: "mixed_fleet", label: "Batch Integrity Audit Across 3 Artifacts (FAIL)" },
  { mode: "fixtures", scenario: "all", label: "Generate 5 Calibrated Truncation Chaos Fixtures" },
];

export const TRUNCGUARD_GUIDES = [
  {
    slug: "prevent-llm-silent-truncation-in-sft-datasets",
    title: "Stop Losing $1,400+ GPU Runs to Silent LLM Truncation in SFT Datasets",
    description:
      "How frontier LLMs silently delete rows or replace sequences with ellipses in SFT data pipelines, and how deterministic integrity auditing stops corrupted training runs in under 5ms.",
    summary:
      "Teams running synthetic data curation or mutation SFT pipelines frequently discover after training that an LLM silently dropped 10% to 40% of rows or abbreviated payloads mid-record. TruncGuard x402 runs deterministic format-aware structural diffs before a single corrupted record hits disk.",
    competitor: "Manual Spot-Checking",
    competitorRule:
      "Manual spot-checking inspects 5-10 rows by eye, which misses silent row drops at index 340 or truncated strings buried in valid JSONL.",
    pitfalls: [
      "Valid JSONL syntax still passes json.loads() even when 38% of training records were quietly omitted.",
      "LLMs compress long assistant or sequence fields using '...' or '[truncated]' while returning HTTP 200.",
      "Counting total lines misses subtle per-record length collapse inside preserved record IDs.",
    ],
    rows: [
      ["Detection Speed", "< 5 ms deterministic check", "30-90 min human spot check"],
      ["Coverage", "100% of rows, IDs & byte lengths", "Top 10 rows only"],
      ["Cost per Audit", "$0.002 Base USDC (or $19 self-host)", "$50-$150 engineering time + wasted GPU"],
      ["Placeholder Catch", "Regex + length-ratio structural gate", "Often overlooked in long payloads"],
    ],
    faqs: [
      {
        q: "Why do LLMs silently drop data even when stop_reason is end_turn?",
        a: "Models optimize for concise completion and attention economy on long inputs, frequently omitting middle records or summarizing code blocks with '// ... rest unchanged' without hitting max_tokens.",
      },
      {
        q: "Does TruncGuard need an LLM call to audit LLM outputs?",
        a: "No. TruncGuard uses deterministic format parsers for FASTA, JSONL, JSON, CSV, Code, and Markdown, executing in under 5ms with zero token cost.",
      },
      {
        q: "How does TruncGuard handle legitimate edits that shrink whitespace or reformat lines?",
        a: "Format parsers compare parsed record IDs, sequence lengths, and key trees rather than raw line counts, so benign formatting changes pass cleanly.",
      },
      {
        q: "What is the price per check via x402 vs self-hosting?",
        a: "Hosted single audits cost $0.002 Base USDC and 50-pair batch audits cost $0.005 USDC, while the $19 MIT kit runs unlimited checks offline.",
      },
      {
        q: "Does TruncGuard store training data or proprietary prompts?",
        a: "No. Every payload is processed statelessly in memory and immediately discarded, returning only structural counts and SHA-256 receipts.",
      },
    ],
  },
  {
    slug: "detect-claude-opus-dropped-fasta-protein-sequences",
    title: "How to Catch Silently Deleted FASTA Protein Sequences Before Fine-Tuning",
    description:
      "Verify FASTA biological sequence retention by >header ID and residue length ratio so silent sequence omissions never poison protein mutation SFT datasets.",
    summary:
      "Biological SFT pipelines routinely feed multi-sequence FASTA blocks through LLMs for annotation, mutation labeling, or formatting. If the model drops two >seq_id headers or truncates amino acid chains, downstream protein language models train on broken biology.",
    competitor: "Line Count Diffs (wc -l)",
    competitorRule:
      "wc -l fails when wrapped FASTA lines are unwrapped or one sequence is deleted while comments/headers pad the line total.",
    pitfalls: [
      "Header-only checks miss partial sequence truncation where a 420aa chain shrinks to 110aa.",
      "Wrapped 60-char FASTA vs unwrapped single-line FASTA tricks naive line-count thresholds.",
      "Ellipsis tokens ('...') inserted inside sequences break downstream tokenizers silently.",
    ],
    rows: [
      ["ID Retention Audit", "Exact >header ID set diff", "None (blind line count)"],
      ["Residue Length Check", "Per-ID amino/nucleotide ratio", "Missed completely"],
      ["Format Normalization", "Handles 60-col vs unwrapped FASTA", "Breaks on line wrapping changes"],
      ["CI Integration", "MCP + CLI + GitHub Action", "Ad-hoc shell script"],
    ],
    faqs: [
      {
        q: "What retention threshold should protein FASTA pipelines enforce?",
        a: "For lossless annotation or reformatting, enforce 0 dropped headers and minItemLengthRatio >= 0.99 unless intentional cleavage or trimming is expected.",
      },
      {
        q: "Can TruncGuard flag '...' or placeholder markers inside FASTA bodies?",
        a: "Yes. Any ellipsis or '[truncated]' marker inside a sequence body triggers an immediate CRITICAL FAIL verdict.",
      },
      {
        q: "Does it support multi-line 60-column wrapped FASTA files?",
        a: "Yes. TruncGuard joins wrapped sequence lines under each >header ID before measuring residue retention ratios.",
      },
      {
        q: "Can I allow specific deprecated sequences to be dropped during cleanup?",
        a: "Yes. Pass the sequence IDs in allowedDeletions so intentional removals pass while unexpected omissions fail.",
      },
      {
        q: "How can Python SFT pipelines run this locally in CI?",
        a: "Run 02-truncguard-sft-verifier.py from the $19 MIT kit or call the stdio CLI with npx -y github:gewenbo01-debug/truncguard-x402 --audit before.fasta after.fasta.",
      },
    ],
  },
  {
    slug: "block-lazy-ellipsis-ai-code-edits-in-ci",
    title: "Block '// ... rest of code unchanged' and Silently Deleted Tests in AI Pull Requests",
    description:
      "Deterministic AST-lite symbol retention and lazy-placeholder scanner for Cursor, Claude Code, and Codex PRs via GitHub Actions and MCP.",
    summary:
      "AI coding assistants frequently rewrite a 400-line module and emit '// ... existing helper functions' or quietly delete edge-case unit tests to make a patch pass. Standard linters only check syntax of what remains — not what disappeared.",
    competitor: "Standard Git Diff + Linter",
    competitorRule:
      "Linters and typecheckers pass when an entire unused helper or test case is deleted, or when a comment replaces working code.",
    pitfalls: [
      "Comments like '// ... existing implementation' compile cleanly in TypeScript, JS, Python, and Rust.",
      "Deleted test() or it() blocks drop test coverage silently while CI still reports 100% passing tests.",
      "Large PR diffs hide 1-2 missing exported functions inside 300 lines of formatting noise.",
    ],
    rows: [
      ["Lazy Comment Detection", "18+ multi-language placeholder patterns", "Passes ESLint/TSC silently"],
      ["Symbol Drop Audit", "Extracts functions, classes, exports, tests", "Requires manual line-by-line review"],
      ["Pre-Write Agent Hook", "MCP read-only gate before disk write", "Catches only after commit/PR"],
      ["Unit Cost", "$0.002/call or $19 MIT Action Kit", "Hours of human PR review"],
    ],
    faqs: [
      {
        q: "How can Claude Code or Cursor check integrity before writing a file?",
        a: "Connect TruncGuard via remote MCP (https://truncguard.psyverse.fun/mcp) or local stdio CLI (npx -y github:gewenbo01-debug/truncguard-x402 --stdio) and run audit_llm_integrity on original vs candidate text.",
      },
      {
        q: "What if a refactor intentionally removes a deprecated function?",
        a: "Pass allowedDeletions with the intentional symbol names so planned deletions pass while accidental drops still block the build.",
      },
      {
        q: "Which programming languages are supported for symbol retention?",
        a: "TruncGuard extracts functions, arrow exports, classes, and test blocks across TypeScript, JavaScript, Python, Rust, and Go.",
      },
      {
        q: "Does it catch HTML or SQL omission comments too?",
        a: "Yes. It scans block comments, HTML comments, hash comments, bracketed '[omitted]' tags, and bare '...' lines.",
      },
      {
        q: "Can it run as a GitHub Action on every pull request?",
        a: "Yes. The $19 CI kit includes 03-github-action-pr-gate.yml and a pre-commit hook to fail PRs with silent AI omissions.",
      },
    ],
  },
  {
    slug: "json-jsonl-schema-drift-and-key-drop-guard",
    title: "Prevent Silent JSON Key Drops and JSONL Record Shrinkage in Agent Pipelines",
    description:
      "Audit nested JSON configs and NDJSON/JSONL datasets for missing keys, array shrinkage, type flips, and truncated string payloads.",
    summary:
      "Structured LLM outputs often conform to valid JSON while quietly dropping nested configuration keys, collapsing 12-item arrays to 3 items, or replacing long prompt strings with '...'. TruncGuard compares original and output trees recursively.",
    competitor: "Basic JSON.parse() Check",
    competitorRule:
      "JSON.parse() only proves syntactic validity; it never tells you that 4 nested config keys or 18 JSONL rows vanished.",
    pitfalls: [
      "Optional keys vanish without failing basic JSON schema validators.",
      "Array fields silently shrink from 25 items to 3 example items followed by '...'.",
      "String values get clipped mid-sentence while remaining valid UTF-8 JSON strings.",
    ],
    rows: [
      ["Recursive Key Diff", "Paths checked at every depth", "Top-level syntax only"],
      ["JSONL Row ID Diff", "Matches id/uuid/key/slug across lines", "No cross-file comparison"],
      ["Type Flip Detection", "Flags array->string or object->null", "Ignored if optional"],
      ["Latency", "< 3 ms pure Node.js", "Manual debugging after prod incident"],
    ],
    faqs: [
      {
        q: "Which primary key fields does JSONL auditing recognize automatically?",
        a: "TruncGuard checks id, uuid, key, name, slug, seq_id, and row_id automatically, falling back to positional row matching when no ID field exists.",
      },
      {
        q: "Can I verify 50 JSON/JSONL files in one API request?",
        a: "Yes. POST /api/integrity/batch audits up to 50 original/transformed pairs in a single $0.005 Base USDC call.",
      },
      {
        q: "Does it catch nested key deletions inside config objects?",
        a: "Yes. Recursive tree diffing reports exact dot-bracket paths such as limits.dailyCapUsd or allowedChains[1].",
      },
      {
        q: "What happens if an LLM emits malformed JSONL on line 48?",
        a: "TruncGuard flags jsonl_parse_error with the exact failing line number while still auditing the remaining valid rows.",
      },
      {
        q: "How do I ignore minor description rewrites while blocking dropped keys?",
        a: "Tune minItemLengthRatio (e.g. 0.5) so shorter valid rewrites pass while '...' truncations and missing keys still fail.",
      },
    ],
  },
  {
    slug: "pre-commit-and-mcp-guard-for-ai-coding-agents",
    title: "Deterministic Guardrails vs LLM-as-a-Judge for Catching Silent Output Loss",
    description:
      "Compare deterministic structural integrity verification ($0.002) against slow, expensive LLM-as-a-Judge checks ($0.03-$0.15) in agent workflows.",
    summary:
      "Asking a second LLM 'did you truncate anything?' adds 2-6 seconds of latency, costs 15x-50x more, and still hallucinates 'Everything is preserved'. Deterministic diffing is instant, reproducible, and produces an exact list of every dropped record.",
    competitor: "LLM-as-a-Judge",
    competitorRule:
      "An LLM judge can itself suffer attention loss on 50KB payloads and falsely confirm completeness while missing dropped middle rows.",
    pitfalls: [
      "LLM judges add $0.03-$0.15 per validation call and 2-6s tail latency.",
      "Judges often skim long code or FASTA sequences and hallucinate PASS.",
      "Non-deterministic judge scores make CI gates flaky.",
    ],
    rows: [
      ["Accuracy on Drops", "100% deterministic set & ratio math", "Probabilistic, misses middle omissions"],
      ["Latency", "< 5 ms", "2,000-6,000 ms"],
      ["API Price", "$0.002 Base USDC", "$0.03-$0.15 in judge tokens"],
      ["SHA-256 Receipt", "Included on every audit", "None"],
    ],
    faqs: [
      {
        q: "Does TruncGuard store any proprietary code or SFT datasets?",
        a: "No. Audits run statelessly in memory with zero database persistence and return only structural findings plus a SHA-256 receipt.",
      },
      {
        q: "How do I self-host TruncGuard inside my own CI or SDK?",
        a: "Unlock the $19 MIT-licensed 6-file kit via 5-chain USDC/USDT, PayPal, or WeChat/Alipay to run the SDK wrapper, Python SFT verifier, and GitHub Action completely offline.",
      },
      {
        q: "When should I still pair TruncGuard with semantic tests?",
        a: "Choose semantic unit tests or an LLM judge when you need to verify subtle logic meaning; TruncGuard guarantees zero silent deletions and zero lazy placeholders first.",
      },
      {
        q: "Does TruncGuard support Base USDC micropayments via AgentCash or x402?",
        a: "Yes. All three paid endpoints emit standard x402 v2 PAYMENT-REQUIRED headers with Bazaar schemas on Base mainnet (eip155:8453).",
      },
      {
        q: "How fast does a single audit run in Node.js?",
        a: "Typical 5KB-100KB payloads finish in 1ms to 5ms with zero external API calls.",
      },
    ],
  },
];
