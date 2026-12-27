// Where the operator reviews the claims: npm run claims:review [-- FILE]
// The records and their review marks belong to Tangent, so nothing here can set
// one. With a review exported from the Atlas, it checks the file and lists the
// marks to make on Tangent's claims page. Afterwards, ground/pull.sh brings the
// marks into ground/claims.lock.json.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { reviewFormat, type Mark } from "./atlas-desk.ts";
import { claimDigest } from "./claims-doc.ts";
import { claims } from "./claims.ts";
import { domainPage } from "./tangent-links.ts";

export { reviewFormat, type Mark };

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

export function reviewSteps(marks: Mark[] = [], base = process.env.TANGENT_WEB_URL) {
  const page = domainPage(base);
  return [
    "Claims are reviewed in Tangent, not here. Only you can set the review mark, signed in to:",
    "  " + (page || "Tangent's claims page (claims.html in the Tangent web app; set TANGENT_WEB_URL to print its address)"),
    page ? "It lists only amberstory. Mark each claim reviewed, or write a note saying what to change."
      : "Choose the domain amberstory, then mark each claim reviewed, or write a note saying what to change.",
    ...(marks.length ? ["", "Marks from your Atlas review:",
      ...marks.map((m) => `  ${m.id}: ${m.verdict === "approved" ? "mark reviewed" : "note: " + m.note}`)] : []),
    "",
    "Then bring the marks into the game:",
    "  ground/pull.sh && node --import tsx claims-doc.ts",
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const path = process.argv[2];
    const marks = path ? readReview(readFileSync(resolve(process.env.INIT_CWD ?? ".", path), "utf8")) : [];
    console.log(reviewSteps(marks).join("\n"));
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}
