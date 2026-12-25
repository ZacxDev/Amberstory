import assert from "node:assert/strict";
import test from "node:test";
import { claims } from "../claims.ts";
import { industryRecipes } from "../industry.ts";
import { claimView, foundation } from "./foundation.ts";
import { extract } from "./graph.ts";
import { compare } from "./history.mjs";
import { readFileSync } from "node:fs";

const { nodes } = await extract();

test("every piece of content shows a claim", () => {
  const view = claimView(nodes);
  assert.equal(view.claims.length, Object.keys(claims).length);
  for (const n of nodes)
    if (["material", "recipe", "kit", "good", "project", "plan", "item", "furnishing", "enemy", "resource", "gem", "lighting"].includes(n.kind))
      assert.ok(view.byRecord[n.id]?.length, n.id);
  assert.equal(view.byRecord["recipe:bronze"][0], view.byRecord["material:bronze"][0]);
  // Tanning has no registry entry of its own and shares the leather claim.
  assert.equal(view.byRecord["recipe:tan"][0], view.byRecord["material:leather"][0]);
  // A recipe also shows the claims behind its steps, after its own label.
  assert.equal(view.byRecord["recipe:bronzeSpear"][0], "bronze-casting");
  assert.ok(view.byRecord["recipe:bronzeSpear"].includes("socketed-spears"));
  assert.equal(view.byRecord["recipe:assemble:axe:plantCord"].length > 0, true);
  const metals = view.claims.find((c) => c.id === "planned-metals")!;
  assert.deepEqual([metals.records, metals.planned], [[], ["Embersteel", "moonsteel"]]);
  for (const c of view.claims) assert.equal(c.kind === "historical", c.cites.length > 0, c.id);
});

test("a record without a claim, or a claim without a record, stops the Atlas", () => {
  const extra = { ...nodes.find((n) => n.id === "material:wood")!, id: "material:mithril" };
  assert.throws(() => claimView([...nodes, extra]), /No historical claim for material:mithril/);
  assert.throws(() => claimView(nodes.filter((n) => n.id !== "good:honey")), /No Atlas record for claimed good:honey/);
  const monster = { ...nodes.find((n) => n.kind === "enemy")!, id: "enemy:newBeast" };
  assert.throws(() => claimView([...nodes, monster]), /No historical claim for enemy:newBeast/);
  assert.throws(() => claimView([...nodes, { ...extra, id: "spell:frost", kind: "spell" }]), /New kind of record spell/);
});

test("health reports the rules, the shortages and the open reviews", () => {
  const view = claimView(nodes);
  const status = () => {
    const { checks, shortages } = foundation(view);
    return { by: Object.fromEntries(checks.map((c) => [c.id, c])), shortages };
  };
  const { by, shortages } = status();
  for (const id of ["gated-recipes", "smelting-order", "metal-balance", "material-supply"])
    assert.equal(by[id].status, "pass", by[id].detail);
  const open = Object.values(claims).filter((c) => !c.reviewed).length;
  assert.equal(by["historical-sources"].status, open ? "review" : "pass");
  assert.deepEqual(shortages.map((r) => [r.id, r.stopped]), [["thrifty", undefined], ["hungriest", undefined]]);

  // A recipe that needs its own product fails the rule and strands the route.
  const { copper } = industryRecipes;
  industryRecipes.copper = { ...copper, cost: { copperOre: 2, bronze: 1 } };
  try {
    const { by, shortages } = status();
    assert.equal(by["gated-recipes"].status, "fail");
    assert.match(by["gated-recipes"].detail, /No way to reach bronze/);
    assert.equal(by["material-supply"].status, "fail");
    assert.ok(shortages.every((r) => r.stopped));
  } finally {
    industryRecipes.copper = copper;
  }
});

test("history lists changed claims, and older snapshots have none to compare", () => {
  const old = JSON.parse(readFileSync(new URL("../atlas-history/launch.json", import.meta.url), "utf8"));
  const [c] = claimView(nodes).claims;
  const withClaim = (reviewed: boolean) => ({
    ...old,
    claims: [{ ...c, reviewed, records: [], planned: ["test"] }],
    claimsByRecord: {},
  });
  assert.deepEqual(compare(old, withClaim(false)).changedClaims, []);
  assert.deepEqual(compare(withClaim(false), withClaim(true)).changedClaims, [c.id]);
});
