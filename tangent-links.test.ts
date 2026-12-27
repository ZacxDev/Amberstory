import assert from "node:assert/strict";
import test from "node:test";
import { reviewSteps } from "./claims-review.ts";
import { claimPage, claimsPage, domainPage } from "./tangent-links.ts";

test("each claim's page on Tangent is claims.html?claim=amberstory/<id>, encoded", () => {
  assert.equal(claimPage("bronze-alloy", "https://tangent.example"),
    "https://tangent.example/claims.html?claim=amberstory%2Fbronze-alloy");
  // A path on the app's address is kept, with or without its last slash.
  for (const base of ["https://tangent.example/app", "https://tangent.example/app/", " https://tangent.example/app/?x=1#top\n"])
    assert.equal(claimPage("stone-tipped-spears", base),
      "https://tangent.example/app/claims.html?claim=amberstory%2Fstone-tipped-spears", base);
  assert.equal(claimPage("iron-mail", "http://10.42.0.10:8150/"), "http://10.42.0.10:8150/claims.html?claim=amberstory%2Firon-mail");
  // The id is a query value, never part of the address.
  assert.equal(claimPage("a b&c=d/#?", "https://tangent.example"),
    "https://tangent.example/claims.html?claim=amberstory%2Fa+b%26c%3Dd%2F%23%3F");
});

test("Amberstory's list on Tangent is claims.html?domain=amberstory", () => {
  assert.equal(domainPage("https://tangent.example/app"), "https://tangent.example/app/claims.html?domain=amberstory");
  assert.equal(claimsPage("https://tangent.example"), "https://tangent.example/claims.html");
});

test("without a usable Tangent address there is no link", () => {
  for (const base of [undefined, "", "  ", "tangent.example", "javascript:alert(1)", "file:///etc/passwd", "ftp://tangent.example/"]) {
    assert.equal(claimPage("bronze-alloy", base), "", String(base));
    assert.equal(domainPage(base), "", String(base));
  }
});

test("the review steps open Amberstory's list on Tangent when its address is known", () => {
  assert.deepEqual(reviewSteps([], "https://tangent.example/app").slice(0, 3), [
    "Claims are reviewed in Tangent, not here. Only you can set the review mark, signed in to:",
    "  https://tangent.example/app/claims.html?domain=amberstory",
    "It lists only amberstory. Mark each claim reviewed, or write a note saying what to change.",
  ]);
  // Unknown: the page is named and the domain is chosen by hand, as before.
  assert.deepEqual(reviewSteps([], "").slice(0, 3), [
    "Claims are reviewed in Tangent, not here. Only you can set the review mark, signed in to:",
    "  Tangent's claims page (claims.html in the Tangent web app; set TANGENT_WEB_URL to print its address)",
    "Choose the domain amberstory, then mark each claim reviewed, or write a note saying what to change.",
  ]);
});
