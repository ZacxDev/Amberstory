// Apply a review exported from the Atlas: npm run claims:review -- FILE
// Only the operator runs this. Every mark names the claim text it was made on,
// and one that no longer matches stops the whole file before anything is written.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { claimDigest } from "./claims-doc.ts";
import { claims } from "./claims.ts";

export type Mark = { id: string; digest: string; verdict: "approved" | "revise"; note: string };
export const reviewFormat = "amberstory-claim-review";

export function readReview(raw: string): Mark[] {
  const file = JSON.parse(raw);
  if (file?.format !== reviewFormat || file.version !== 1 || !Array.isArray(file.marks))
    throw Error("This is not a claim review exported from the Atlas.");
  const seen = new Set<string>(), wrong: string[] = [];
  const marks = file.marks.map((m: Partial<Mark>): Mark => {
    const id = String(m?.id), verdict = m?.verdict;
    const note = String(m?.note ?? "").replace(/\s+/g, " ").trim();
    if (!Object.hasOwn(claims, id)) wrong.push(id + " is not in the ledger");
    else if (seen.has(id)) wrong.push(id + " is marked twice");
    else if (m.digest !== claimDigest(claims[id])) wrong.push(id + " has changed since it was reviewed");
    if (verdict !== "approved" && verdict !== "revise") wrong.push(id + " has no verdict");
    if (note.length > 1000) wrong.push(id + " has a note over 1000 characters");
    if (verdict === "revise" && !note) wrong.push(id + " needs a note saying what to change");
    seen.add(id);
    return { id, digest: String(m?.digest), verdict: verdict as Mark["verdict"], note };
  });
  if (!marks.length) wrong.push("the review has no marks");
  if (wrong.length) throw Error("Nothing was changed:\n  " + wrong.join("\n  "));
  return marks;
}

// Edit only the two review fields, so comments and layout stay as they are.
export function applyMarks(text: string, marks: Mark[]) {
  const from = text.indexOf("export const claims:"), to = text.indexOf("export const coverage");
  if (from < 0 || to < from) throw Error("Unexpected claims.ts layout");
  let body = text.slice(from, to);
  for (const { id, verdict, note } of marks) {
    const start = [`\n  "${id}": {\n`, `\n  ${id}: {\n`]
      .map((s) => body.indexOf(s)).find((i) => i >= 0);
    const end = start === undefined ? -1 : body.indexOf("\n  },\n", start);
    if (start === undefined || end < 0) throw Error("Cannot find claim " + id);
    const block = body.slice(start, end).replace(/\n    note: ".*",(?=\n)/, "");
    if (block.split(/\n    reviewed: (?:true|false),/).length !== 2)
      throw Error("Cannot find the review field of " + id);
    // A function keeps "$" in a note from being read as a pattern.
    body = body.slice(0, start) +
      block.replace(/\n    reviewed: (?:true|false),/, () =>
        verdict === "approved"
          ? "\n    reviewed: true,"
          : `\n    note: ${JSON.stringify(note)},\n    reviewed: false,`) +
      body.slice(end);
  }
  return text.slice(0, from) + body + text.slice(to);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = process.argv[2];
  if (!path) throw Error("Usage: npm run claims:review -- FILE");
  const root = fileURLToPath(new URL("./", import.meta.url));
  const ledger = resolve(root, "claims.ts");
  try {
    const marks = readReview(readFileSync(resolve(process.env.INIT_CWD ?? ".", path), "utf8"));
    const before = readFileSync(ledger, "utf8");
    writeFileSync(ledger, applyMarks(before, marks));
    const doc = spawnSync(process.execPath, ["--import", "tsx", "claims-doc.ts"], { cwd: root, encoding: "utf8" });
    if (doc.status) {
      writeFileSync(ledger, before);
      throw Error("The edited ledger did not load, so it was restored.\n" + doc.stderr);
    }
    const count = (v: Mark["verdict"]) => marks.filter((m) => m.verdict === v).length;
    console.log(`Approved ${count("approved")}, needs changes ${count("revise")}. Updated claims.ts and SOURCES.md.`);
    console.log("Run npm run atlas to refresh the Atlas.");
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}
