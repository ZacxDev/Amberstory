// The claim records live in Tangent (domain amberstory). The game reads a pinned
// copy, ground/claims.lock.json, pulled with ground/pull.sh and never edited by
// hand. Development and test data only, like claims.ts.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const lockFile = new URL("./ground/claims.lock.json", import.meta.url);

// One claim as Tangent exports it (its §4 object).
export type LockedClaim = {
  id: string;
  domain: string;
  kind: "fact" | "convention" | "abstraction" | "fiction";
  statement: string;
  verdict: "supported" | "single-source" | "disputed" | "unsupported" | null;
  verdict_reason: string | null;
  confidence: "high" | "medium" | "low" | null;
  period: string | null;
  region: string | null;
  departs: string;
  options: string[];
  note: string | null;
  reviewed: boolean;
  version: number;
  grounds: { module: string; path: string; quote: string; status?: string }[];
  cites: { title: string; url: string; archive?: string; read?: string; quote: string }[];
  form: Record<string, unknown> | null;
};
export type Lock = { schema: 1; source: "tangent"; domains: string[]; sha256: string; claims: LockedClaim[] };

// The checker's canonical JSON: keys sorted, no whitespace, no HTML escaping.
// Go's encoder also escapes U+2028, U+2029 and the control characters that
// JSON.stringify writes as \b and \f.
export function canonical(value: unknown): string {
  const sorted = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(sorted)
      : v && typeof v === "object"
        ? Object.fromEntries(Object.keys(v).sort(bytewise).map((k) => [k, sorted((v as Record<string, unknown>)[k])]))
        : v;
  // Escapes are read in pairs, so an escaped backslash before a "b" stays as it is.
  return JSON.stringify(sorted(value))
    .replace(/\\(.)/g, (pair, c) => (c === "b" ? "\\u0008" : c === "f" ? "\\u000c" : pair))
    .replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}
const bytewise = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

// The lock's sha256: the claims in (domain, id) order, canonical, SHA-256.
export function lockHash(claims: readonly LockedClaim[]) {
  const ordered = [...claims].sort((a, b) => bytewise(a.domain, b.domain) || bytewise(a.id, b.id));
  return createHash("sha256").update(canonical(ordered)).digest("hex");
}

// Refuses a lock whose claims were edited after the pull.
export function readLock(text = readFileSync(lockFile, "utf8")): Lock {
  const lock = JSON.parse(text) as Lock;
  if (lock.schema !== 1 || lock.source !== "tangent" || !Array.isArray(lock.claims))
    throw Error("ground/claims.lock.json is not a Tangent claims lock");
  const sum = lockHash(lock.claims);
  if (sum !== lock.sha256)
    throw Error(`ground/claims.lock.json was edited by hand (its claims hash to ${sum}, not ${lock.sha256}). ` +
      "Change claims in Tangent and run ground/pull.sh.");
  return lock;
}
