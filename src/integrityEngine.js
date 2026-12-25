/**
 * Deterministic LLM Silent-Truncation & Data-Integrity Engine.
 * Supports FASTA, JSONL, JSON, CSV, Code (JS/TS/Py/Rust/Go), Markdown, and plain lines.
 */

import crypto from "node:crypto";

const LAZY_PLACEHOLDER_PATTERNS = [
  { id: "js_rest_unchanged", re: /\/\/\s*\.{3}.*?(rest|unchanged|existing|omit|previous|remaining|more|etc)/i },
  { id: "py_rest_unchanged", re: /#\s*\.{3}.*?(rest|unchanged|existing|omit|previous|remaining|more|etc)/i },
  { id: "block_omitted", re: /\/\*\s*\.{0,3}\s*(rest|existing|omitted|unchanged|truncated|more).*?\*\//i },
  { id: "html_omitted", re: /<!--\s*\.{0,3}\s*(rest|existing|omitted|unchanged|truncated).*?-->/i },
  { id: "bracket_truncated", re: /\[(truncated|omitted|rest unchanged|ellipsis|\.\.\.\s*\d*\s*more[^\]]*)\]/i },
  { id: "bare_ellipsis_line", re: /^\s*(\/\/|#)?\s*\.{3}\s*$/m },
  { id: "more_lines_marker", re: /\.\.\.\s*\(\s*\d+\s+more\s+(lines|items|rows|records|residues|chars)\s*\)/i },
  { id: "todo_implement_stub", re: /(\/\/|#)\s*TODO:\s*(implement|keep existing|restore|add remaining)/i },
];

const ID_CANDIDATE_KEYS = ["id", "uuid", "key", "name", "slug", "seq_id", "row_id", "accession"];

function sha256Hex(text) {
  return crypto.createHash("sha256").update(String(text || ""), "utf8").digest("hex");
}

export function detectFormat(original, transformed, hint = "auto") {
  const cleanHint = String(hint || "auto").toLowerCase().trim();
  if (cleanHint && cleanHint !== "auto") return cleanHint;
  const sample = `${original || ""}\n${transformed || ""}`.trim();
  if (!sample) return "lines";

  if (/^>\S+/m.test(original || "") && /^>\S+/m.test(transformed || "")) return "fasta";

  const origLines = String(original || "").trim().split(/\r?\n/).filter(Boolean);
  if (origLines.length >= 2 && origLines.slice(0, 5).every((l) => l.trim().startsWith("{"))) {
    try {
      origLines.slice(0, 5).forEach((l) => JSON.parse(l));
      return "jsonl";
    } catch {
      // fall through
    }
  }

  const trimmedOrig = String(original || "").trim();
  if ((trimmedOrig.startsWith("{") && trimmedOrig.endsWith("}")) || (trimmedOrig.startsWith("[") && trimmedOrig.endsWith("]"))) {
    try {
      JSON.parse(trimmedOrig);
      return "json";
    } catch {
      // fall through
    }
  }

  if (/(export\s+(async\s+)?function|function\s+\w+|class\s+\w+|def\s+\w+\s*\(|pub\s+fn\s+\w+|\b(it|test|describe)\s*\()/m.test(sample)) {
    return "code";
  }

  if (origLines.length >= 2 && origLines[0].includes(",") && origLines[1].includes(",")) {
    const c0 = origLines[0].split(",").length;
    const c1 = origLines[1].split(",").length;
    if (c0 >= 2 && c0 === c1) return "csv";
  }

  if (/^#{1,6}\s+\S+/m.test(sample) || /^\|.+\|$/m.test(sample)) return "markdown";
  return "lines";
}

export function scanLazyPlaceholders(transformed, original = "") {
  const findings = [];
  const text = String(transformed || "");
  const orig = String(original || "");
  const lines = text.split(/\r?\n/);

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    for (const pat of LAZY_PLACEHOLDER_PATTERNS) {
      if (pat.re.test(line) && !orig.includes(line.trim())) {
        findings.push({
          ruleId: pat.id,
          line: idx + 1,
          snippet: line.trim().slice(0, 140),
        });
        break;
      }
    }
  }
  return findings;
}

function parseFasta(text) {
  const records = new Map();
  let currentId = null;
  const lines = String(text || "").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith(">")) {
      currentId = line.slice(1).trim().split(/\s+/)[0] || `unnamed_${records.size + 1}`;
      if (!records.has(currentId)) records.set(currentId, "");
    } else if (currentId !== null) {
      records.set(currentId, records.get(currentId) + line);
    }
  }
  return records;
}

function auditFasta(original, transformed, { minItemLengthRatio, allowedSet }) {
  const origRecs = parseFasta(original);
  const newRecs = parseFasta(transformed);
  const droppedItems = [];
  const truncatedItems = [];

  for (const [id, seq] of origRecs.entries()) {
    if (!newRecs.has(id)) {
      if (!allowedSet.has(id)) {
        droppedItems.push({ kind: "fasta_sequence", id, originalLength: seq.length });
      }
      continue;
    }
    const newSeq = newRecs.get(id);
    if (newSeq.includes("...") || /\[truncated\]/i.test(newSeq)) {
      truncatedItems.push({ kind: "fasta_sequence_ellipsis", id, originalLength: seq.length, transformedLength: newSeq.length });
      continue;
    }
    if (seq.length > 0 && newSeq.length / seq.length < minItemLengthRatio) {
      truncatedItems.push({
        kind: "fasta_sequence_shrinkage",
        id,
        originalLength: seq.length,
        transformedLength: newSeq.length,
        retentionRatio: Number((newSeq.length / seq.length).toFixed(4)),
      });
    }
  }

  return {
    originalRecords: origRecs.size,
    transformedRecords: newRecs.size,
    droppedItems,
    truncatedItems,
    schemaDrifts: [],
  };
}

function parseJsonl(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l, idx) => {
      try {
        return { ok: true, line: idx + 1, value: JSON.parse(l), raw: l };
      } catch (err) {
        return { ok: false, line: idx + 1, error: err.message, raw: l };
      }
    });
}

function pickIdKey(rows) {
  for (const candidate of ID_CANDIDATE_KEYS) {
    const valid = rows.filter((r) => r.ok && r.value && typeof r.value === "object" && r.value[candidate] !== undefined);
    if (valid.length >= Math.max(1, Math.floor(rows.length * 0.5))) {
      return candidate;
    }
  }
  return null;
}

function auditJsonl(original, transformed, { minItemLengthRatio, allowedSet }) {
  const origRows = parseJsonl(original);
  const newRows = parseJsonl(transformed);
  const droppedItems = [];
  const truncatedItems = [];
  const schemaDrifts = [];

  const invalidNew = newRows.filter((r) => !r.ok);
  for (const bad of invalidNew) {
    schemaDrifts.push({ kind: "jsonl_parse_error", line: bad.line, detail: bad.error, snippet: bad.raw.slice(0, 120) });
  }

  const idKey = pickIdKey(origRows);
  if (idKey) {
    const newById = new Map();
    for (const r of newRows) {
      if (r.ok && r.value && typeof r.value === "object" && r.value[idKey] !== undefined) {
        newById.set(String(r.value[idKey]), r);
      }
    }
    for (const r of origRows) {
      if (!r.ok || !r.value || typeof r.value !== "object") continue;
      const id = String(r.value[idKey] ?? `line_${r.line}`);
      if (!newById.has(id)) {
        if (!allowedSet.has(id)) {
          droppedItems.push({ kind: "jsonl_record", id, idKey, originalBytes: r.raw.length });
        }
        continue;
      }
      const nr = newById.get(id);
      if (r.raw.length > 20 && nr.raw.length / r.raw.length < minItemLengthRatio) {
        truncatedItems.push({
          kind: "jsonl_record_shrinkage",
          id,
          originalBytes: r.raw.length,
          transformedBytes: nr.raw.length,
          retentionRatio: Number((nr.raw.length / r.raw.length).toFixed(4)),
        });
      }
      for (const k of Object.keys(r.value)) {
        if (!(k in nr.value)) {
          schemaDrifts.push({ kind: "jsonl_missing_key", id, key: k });
        } else if (typeof r.value[k] === "string" && typeof nr.value[k] === "string") {
          const ov = r.value[k];
          const nv = nr.value[k];
          if ((nv.endsWith("...") && !ov.endsWith("...")) || (ov.length > 24 && nv.length / ov.length < minItemLengthRatio)) {
            truncatedItems.push({
              kind: "jsonl_field_truncated",
              id,
              key: k,
              originalLength: ov.length,
              transformedLength: nv.length,
            });
          }
        }
      }
    }
  } else if (newRows.length < origRows.length) {
    for (let i = newRows.length; i < origRows.length; i++) {
      const id = `line_${i + 1}`;
      if (!allowedSet.has(id)) {
        droppedItems.push({ kind: "jsonl_positional_row", id, originalBytes: origRows[i].raw.length });
      }
    }
  }

  return {
    originalRecords: origRows.length,
    transformedRecords: newRows.length,
    droppedItems,
    truncatedItems,
    schemaDrifts,
  };
}

function walkJsonDiff(origVal, newVal, pathPrefix, out, minItemLengthRatio, allowedSet) {
  if (origVal === null || origVal === undefined) return;
  if (Array.isArray(origVal)) {
    out.records += origVal.length;
    if (!Array.isArray(newVal)) {
      out.schemaDrifts.push({ kind: "type_flip", path: pathPrefix || "$", expected: "array", actual: typeof newVal });
      return;
    }
    out.newRecords += newVal.length;
    if (origVal.length > 0 && newVal.length < origVal.length) {
      for (let i = newVal.length; i < origVal.length; i++) {
        const p = `${pathPrefix}[${i}]`;
        if (!allowedSet.has(p)) out.droppedItems.push({ kind: "json_array_item", id: p });
      }
    }
    const pairLen = Math.min(origVal.length, newVal.length);
    for (let i = 0; i < pairLen; i++) {
      walkJsonDiff(origVal[i], newVal[i], `${pathPrefix}[${i}]`, out, minItemLengthRatio, allowedSet);
    }
    return;
  }

  if (typeof origVal === "object") {
    const keys = Object.keys(origVal);
    out.records += keys.length;
    if (!newVal || typeof newVal !== "object" || Array.isArray(newVal)) {
      out.schemaDrifts.push({ kind: "type_flip", path: pathPrefix || "$", expected: "object", actual: typeof newVal });
      return;
    }
    out.newRecords += Object.keys(newVal).length;
    for (const k of keys) {
      const childPath = pathPrefix ? `${pathPrefix}.${k}` : k;
      if (!(k in newVal)) {
        if (!allowedSet.has(childPath) && !allowedSet.has(k)) {
          out.droppedItems.push({ kind: "json_key", id: childPath });
        }
      } else {
        walkJsonDiff(origVal[k], newVal[k], childPath, out, minItemLengthRatio, allowedSet);
      }
    }
    return;
  }

  if (typeof origVal === "string" && typeof newVal === "string") {
    if ((newVal.endsWith("...") && !origVal.endsWith("...")) || (origVal.length > 24 && newVal.length / origVal.length < minItemLengthRatio)) {
      out.truncatedItems.push({
        kind: "json_string_truncated",
        id: pathPrefix || "$",
        originalLength: origVal.length,
        transformedLength: newVal.length,
      });
    }
  }
}

function auditJson(original, transformed, { minItemLengthRatio, allowedSet }) {
  let origObj;
  let newObj;
  try {
    origObj = JSON.parse(original);
  } catch (err) {
    return {
      originalRecords: 0,
      transformedRecords: 0,
      droppedItems: [],
      truncatedItems: [],
      schemaDrifts: [{ kind: "original_json_invalid", detail: err.message }],
    };
  }
  try {
    newObj = JSON.parse(transformed);
  } catch (err) {
    return {
      originalRecords: 1,
      transformedRecords: 0,
      droppedItems: [],
      truncatedItems: [],
      schemaDrifts: [{ kind: "transformed_json_invalid", detail: err.message }],
    };
  }

  const out = { records: 0, newRecords: 0, droppedItems: [], truncatedItems: [], schemaDrifts: [] };
  walkJsonDiff(origObj, newObj, "", out, minItemLengthRatio, allowedSet);
  return {
    originalRecords: Math.max(1, out.records),
    transformedRecords: out.newRecords,
    droppedItems: out.droppedItems,
    truncatedItems: out.truncatedItems,
    schemaDrifts: out.schemaDrifts,
  };
}

function splitCsvRow(line) {
  const cols = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      cols.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function auditCsv(original, transformed, { minItemLengthRatio, allowedSet }) {
  const origLines = String(original || "").trim().split(/\r?\n/).filter(Boolean);
  const newLines = String(transformed || "").trim().split(/\r?\n/).filter(Boolean);
  const droppedItems = [];
  const truncatedItems = [];
  const schemaDrifts = [];

  const origHeaders = origLines.length ? splitCsvRow(origLines[0]) : [];
  const newHeaders = newLines.length ? splitCsvRow(newLines[0]) : [];
  for (const h of origHeaders) {
    if (!newHeaders.includes(h) && !allowedSet.has(h)) {
      schemaDrifts.push({ kind: "csv_missing_column", column: h });
    }
  }

  const origBody = origLines.slice(1).map(splitCsvRow);
  const newBody = newLines.slice(1).map(splitCsvRow);
  const newKeySet = new Set(newBody.map((r) => r[0]));

  for (let i = 0; i < origBody.length; i++) {
    const row = origBody[i];
    const rowKey = row[0] || `row_${i + 1}`;
    if (!newKeySet.has(rowKey) && i >= newBody.length && !allowedSet.has(rowKey)) {
      droppedItems.push({ kind: "csv_row", id: rowKey, rowIndex: i + 2 });
    } else if (newBody[i]) {
      const origLen = row.join(",").length;
      const newLen = newBody[i].join(",").length;
      if (origLen > 20 && newLen / origLen < minItemLengthRatio) {
        truncatedItems.push({ kind: "csv_row_shrinkage", id: rowKey, originalLength: origLen, transformedLength: newLen });
      }
    }
  }

  return {
    originalRecords: origBody.length,
    transformedRecords: newBody.length,
    droppedItems,
    truncatedItems,
    schemaDrifts,
  };
}

function extractCodeSymbols(codeText) {
  const symbols = [];
  const seen = new Set();
  const lines = String(codeText || "").split(/\r?\n/);
  const matchers = [
    { kind: "function", re: /^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/ },
    { kind: "const_fn", re: /^\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/ },
    { kind: "class", re: /^\s*(?:export\s+)?class\s+([A-Za-z_$][\w$]*)\b/ },
    { kind: "python_def", re: /^\s*(?:async\s+)?def\s+([A-Za-z_][\w]*)\s*\(/ },
    { kind: "rust_fn", re: /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+([A-Za-z_][\w]*)\b/ },
    { kind: "go_func", re: /^\s*func\s+(?:\([^)]+\)\s*)?([A-Za-z_][\w]*)\s*\(/ },
    { kind: "test_case", re: /^\s*(?:it|test)\s*\(\s*["'`]([^"'`]+)["'`]/ },
  ];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const m of matchers) {
      const hit = line.match(m.re);
      if (hit) {
        const key = `${m.kind}:${hit[1]}`;
        if (!seen.has(key)) {
          seen.add(key);
          symbols.push({ kind: m.kind, name: hit[1], line: i + 1 });
        }
        break;
      }
    }
  }
  return symbols;
}

function auditCode(original, transformed, { allowedSet }) {
  const origSyms = extractCodeSymbols(original);
  const newSyms = extractCodeSymbols(transformed);
  const newSet = new Set(newSyms.map((s) => `${s.kind}:${s.name}`));
  const newNameSet = new Set(newSyms.map((s) => s.name));
  const droppedItems = [];

  for (const s of origSyms) {
    if (!newSet.has(`${s.kind}:${s.name}`) && !newNameSet.has(s.name)) {
      if (!allowedSet.has(s.name)) {
        droppedItems.push({ kind: `code_${s.kind}`, id: s.name, line: s.line });
      }
    }
  }

  return {
    originalRecords: origSyms.length || String(original || "").split(/\r?\n/).filter(Boolean).length,
    transformedRecords: newSyms.length || String(transformed || "").split(/\r?\n/).filter(Boolean).length,
    droppedItems,
    truncatedItems: [],
    schemaDrifts: [],
  };
}

function auditLinesOrMarkdown(original, transformed, { format, allowedSet }) {
  const origLines = String(original || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const newLines = String(transformed || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const droppedItems = [];

  if (format === "markdown") {
    const origHeadings = origLines.filter((l) => /^#{1,6}\s+/.test(l));
    const newSet = new Set(newLines);
    for (const h of origHeadings) {
      if (!newSet.has(h) && !allowedSet.has(h)) {
        droppedItems.push({ kind: "markdown_heading", id: h });
      }
    }
  }

  const newLineSet = new Set(newLines);
  if (origLines.length >= 4 && newLines.length < origLines.length) {
    let missingCount = 0;
    for (let i = 0; i < origLines.length; i++) {
      if (!newLineSet.has(origLines[i]) && !allowedSet.has(origLines[i])) {
        missingCount++;
        if (droppedItems.length < 25) {
          droppedItems.push({ kind: "dropped_line", id: `line_${i + 1}`, preview: origLines[i].slice(0, 80) });
        }
      }
    }
    if (missingCount === 0 && newLines.length < origLines.length) {
      droppedItems.push({ kind: "line_count_drop", id: `${origLines.length}->${newLines.length}` });
    }
  }

  return {
    originalRecords: origLines.length,
    transformedRecords: newLines.length,
    droppedItems,
    truncatedItems: [],
    schemaDrifts: [],
  };
}

export function validateAuditInput(body) {
  if (!body || typeof body !== "object") return { ok: false, error: "Request body must be a JSON object." };
  if (typeof body.original !== "string" || !body.original.trim()) {
    return { ok: false, error: "Missing non-empty string field: original" };
  }
  if (typeof body.transformed !== "string" || !body.transformed.trim()) {
    return { ok: false, error: "Missing non-empty string field: transformed" };
  }
  if (body.original.length > 500_000 || body.transformed.length > 500_000) {
    return { ok: false, error: "Payload exceeds 500KB deterministic audit limit per field." };
  }
  return { ok: true };
}

export function validateBatchInput(body) {
  if (!body || typeof body !== "object" || !Array.isArray(body.items) || body.items.length === 0) {
    return { ok: false, error: "Request body must contain non-empty array: items" };
  }
  if (body.items.length > 50) {
    return { ok: false, error: "Batch audit supports up to 50 items per request." };
  }
  for (let i = 0; i < body.items.length; i++) {
    const check = validateAuditInput(body.items[i]);
    if (!check.ok) return { ok: false, error: `items[${i}]: ${check.error}` };
  }
  return { ok: true };
}

export function auditIntegrity({
  original,
  transformed,
  format = "auto",
  maxDropRatio = 0.05,
  minItemLengthRatio = 0.75,
  allowedDeletions = [],
  label = "artifact",
}) {
  const detectedFormat = detectFormat(original, transformed, format);
  const allowedSet = new Set(Array.isArray(allowedDeletions) ? allowedDeletions.map(String) : []);
  const opts = { minItemLengthRatio, allowedSet, format: detectedFormat };

  let structural;
  if (detectedFormat === "fasta") structural = auditFasta(original, transformed, opts);
  else if (detectedFormat === "jsonl") structural = auditJsonl(original, transformed, opts);
  else if (detectedFormat === "json") structural = auditJson(original, transformed, opts);
  else if (detectedFormat === "csv") structural = auditCsv(original, transformed, opts);
  else if (detectedFormat === "code") structural = auditCode(original, transformed, opts);
  else structural = auditLinesOrMarkdown(original, transformed, opts);

  const lazyPlaceholders = scanLazyPlaceholders(transformed, original);
  const origBytes = Buffer.byteLength(String(original || ""), "utf8");
  const newBytes = Buffer.byteLength(String(transformed || ""), "utf8");
  const byteRetention = origBytes > 0 ? Number((newBytes / origBytes).toFixed(4)) : 1;
  const recordRetention =
    structural.originalRecords > 0
      ? Number((structural.transformedRecords / structural.originalRecords).toFixed(4))
      : 1;

  const dropRatio =
    structural.originalRecords > 0
      ? structural.droppedItems.length / structural.originalRecords
      : 0;

  let penalty = 0;
  penalty += lazyPlaceholders.length * 30;
  penalty += structural.droppedItems.length * 22;
  penalty += structural.truncatedItems.length * 18;
  penalty += structural.schemaDrifts.length * 20;
  if (byteRetention < 1 - Math.max(maxDropRatio, 0.15) && structural.droppedItems.length === 0) {
    penalty += Math.round((1 - byteRetention) * 45);
  }

  const integrityScore = Math.max(0, Math.min(100, 100 - penalty));
  const hasCritical =
    lazyPlaceholders.length > 0 ||
    structural.droppedItems.length > 0 ||
    structural.truncatedItems.length > 0 ||
    structural.schemaDrifts.length > 0 ||
    dropRatio > maxDropRatio;

  let verdict = "PASS";
  let severity = "NONE";
  if (hasCritical) {
    verdict = "FAIL";
    severity = "CRITICAL";
  } else if (byteRetention < 1 - maxDropRatio) {
    verdict = "WARN";
    severity = "MEDIUM";
  }

  return {
    ok: true,
    label,
    detectedFormat,
    verdict,
    severity,
    integrityScore,
    metrics: {
      originalBytes: origBytes,
      transformedBytes: newBytes,
      byteRetentionRatio: byteRetention,
      originalRecords: structural.originalRecords,
      transformedRecords: structural.transformedRecords,
      recordRetentionRatio: recordRetention,
      droppedCount: structural.droppedItems.length,
      truncatedCount: structural.truncatedItems.length,
      lazyPlaceholderCount: lazyPlaceholders.length,
      schemaDriftCount: structural.schemaDrifts.length,
    },
    droppedItems: structural.droppedItems.slice(0, 50),
    truncatedItems: structural.truncatedItems.slice(0, 50),
    lazyPlaceholders: lazyPlaceholders.slice(0, 25),
    schemaDrifts: structural.schemaDrifts.slice(0, 50),
    recommendedAction:
      verdict === "PASS"
        ? "All records, symbols, and payload lengths passed deterministic retention checks."
        : "REJECT LLM output before writing to disk or training storage. Re-prompt with strict chunking or block PR merge.",
    auditReceipt: {
      originalSha256: sha256Hex(original),
      transformedSha256: sha256Hex(transformed),
      auditedAt: new Date().toISOString(),
    },
  };
}

export function batchAuditIntegrity({ items, maxDropRatio = 0.05, minItemLengthRatio = 0.75 }) {
  const results = items.map((item, idx) =>
    auditIntegrity({
      original: item.original,
      transformed: item.transformed,
      format: item.format || "auto",
      maxDropRatio: item.maxDropRatio ?? maxDropRatio,
      minItemLengthRatio: item.minItemLengthRatio ?? minItemLengthRatio,
      allowedDeletions: item.allowedDeletions || [],
      label: item.label || `item_${idx + 1}`,
    })
  );

  const passCount = results.filter((r) => r.verdict === "PASS").length;
  const warnCount = results.filter((r) => r.verdict === "WARN").length;
  const failCount = results.filter((r) => r.verdict === "FAIL").length;
  const minScore = results.reduce((acc, r) => Math.min(acc, r.integrityScore), 100);

  return {
    ok: true,
    batchVerdict: failCount > 0 ? "FAIL" : warnCount > 0 ? "WARN" : "PASS",
    count: results.length,
    passCount,
    warnCount,
    failCount,
    minIntegrityScore: minScore,
    results,
  };
}

const SAMPLE_DATA = {
  protein_fasta_silent_drop: {
    label: "protein_mutation_sft.fasta",
    format: "fasta",
    original: [
      ">sp|P04637|P53_HUMAN Cellular tumor antigen p53",
      "MEEPQSDPSVEPPLSQETFSDLWKLLPENNVLSPLPSQAMDDLMLSPDDIEQWFTEDPGP",
      ">sp|P38398|BRCA1_HUMAN Breast cancer type 1 susceptibility protein",
      "MDLSALRVEEVQNVINAMQKILECPICLELIKEPVSTKCDHIFCKFCMLKLLNQKKGPSQ",
      ">sp|P01116|RASK_HUMAN GTPase KRas",
      "MTEYKLVVVGAGGVGKSALTIQLIQNHFVDEYDPTIEDSYRKQVVIDGETCLLDILDTAG",
    ].join("\n"),
    transformed: [
      ">sp|P04637|P53_HUMAN Cellular tumor antigen p53",
      "MEEPQSDPSVEPPLSQETFSDLWKLLPENNVLSPLPSQAMDDLMLSPDDIEQWFTEDPGP",
      ">sp|P01116|RASK_HUMAN GTPase KRas",
      "MTEYKLVVVGAGGVGKSAL...",
    ].join("\n"),
  },
  sft_jsonl_truncation: {
    label: "sft_train_batch.jsonl",
    format: "jsonl",
    original: [
      JSON.stringify({ id: "sft-001", prompt: "Explain ATP synthase rotary catalysis", response: "F0F1 ATP synthase uses a transmembrane proton gradient across the inner mitochondrial membrane to drive conformational changes." }),
      JSON.stringify({ id: "sft-002", prompt: "Write a Base USDC verification helper", response: "Verify the ERC-20 Transfer topic signature, destination address, and 6-decimal atomic amount directly against public JSON-RPC." }),
      JSON.stringify({ id: "sft-003", prompt: "Summarize CRISPR-Cas9 PAM constraints", response: "SpCas9 requires a 5'-NGG-3' protospacer adjacent motif immediately downstream of the target DNA sequence before R-loop formation." }),
    ].join("\n"),
    transformed: [
      JSON.stringify({ id: "sft-001", prompt: "Explain ATP synthase rotary catalysis", response: "F0F1 ATP synthase uses a transmembrane..." }),
      JSON.stringify({ id: "sft-003", prompt: "Summarize CRISPR-Cas9 PAM constraints", response: "SpCas9 requires a 5'-NGG-3' protospacer adjacent motif immediately downstream of the target DNA sequence before R-loop formation." }),
    ].join("\n"),
  },
  code_lazy_ellipsis_placeholder: {
    label: "src/billingGuard.ts",
    format: "code",
    original: [
      "export function verifyWebhookSignature(raw: string, sig: string) {",
      "  return raw.length > 0 && sig.startsWith('v1=');",
      "}",
      "export function enforceDailySpendCap(spentUsd: number, capUsd: number) {",
      "  if (spentUsd > capUsd) throw new Error('Spend cap exceeded');",
      "}",
      "test('blocks overspend', () => {",
      "  expect(() => enforceDailySpendCap(25, 10)).toThrow();",
      "});",
    ].join("\n"),
    transformed: [
      "export function verifyWebhookSignature(raw: string, sig: string) {",
      "  return raw.length > 0 && sig.startsWith('v1=');",
      "}",
      "// ... rest of existing functions unchanged",
    ].join("\n"),
  },
  json_schema_key_drop: {
    label: "agent-policy.json",
    format: "json",
    original: JSON.stringify({
      service: "checkout-agent",
      limits: { maxUsdPerTx: 25, dailyCapUsd: 100, requireHumanConfirmAboveUsd: 50 },
      allowedChains: ["base", "arbitrum", "polygon"],
    }, null, 2),
    transformed: JSON.stringify({
      service: "checkout-agent",
      limits: { maxUsdPerTx: 25 },
      allowedChains: ["base"],
    }, null, 2),
  },
  clean_refactor_pass: {
    label: "src/idempotency.js",
    format: "code",
    original: [
      "export function makeKey(orderId, step) {",
      "  return `${orderId}:${step}`;",
      "}",
      "export function hasCommitted(store, key) {",
      "  return store.has(key);",
      "}",
    ].join("\n"),
    transformed: [
      "export function makeKey(orderId, step) {",
      "  return `${String(orderId)}:${String(step)}`;",
      "}",
      "export function hasCommitted(store, key) {",
      "  return Boolean(store && store.has(key));",
      "}",
    ].join("\n"),
  },
};

export function getSamplePair(scenario = "protein_fasta_silent_drop") {
  return SAMPLE_DATA[scenario] || SAMPLE_DATA.protein_fasta_silent_drop;
}

export function getSampleAudit(scenario = "protein_fasta_silent_drop") {
  const pair = getSamplePair(scenario);
  return auditIntegrity(pair);
}

export function getSampleBatch() {
  return batchAuditIntegrity({
    items: [
      SAMPLE_DATA.protein_fasta_silent_drop,
      SAMPLE_DATA.code_lazy_ellipsis_placeholder,
      SAMPLE_DATA.clean_refactor_pass,
    ],
  });
}

export function generateIntegrityFixtures({ scenario = "all" } = {}) {
  const keys = scenario === "all" ? Object.keys(SAMPLE_DATA) : [SAMPLE_DATA[scenario] ? scenario : "protein_fasta_silent_drop"];
  const fixtures = keys.map((k) => {
    const pair = SAMPLE_DATA[k];
    const audited = auditIntegrity(pair);
    return {
      scenario: k,
      format: pair.format,
      expectedVerdict: audited.verdict,
      expectedDroppedCount: audited.metrics.droppedCount,
      expectedTruncatedCount: audited.metrics.truncatedCount,
      expectedPlaceholderCount: audited.metrics.lazyPlaceholderCount,
      input: pair,
    };
  });
  return { ok: true, count: fixtures.length, fixtures };
}
