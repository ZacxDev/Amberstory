import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { chromePath } from "../scripts/browser.mjs";
const path = process.argv[2];
assert.ok(path, "Pass the generated HTML path");
const browser = await chromium.launch({ executablePath: chromePath() });
try {
  const visit = async (width) => {
    const errors = [];
    const page = await browser.newPage({
      viewport: { width, height: 840 },
      offline: true,
      colorScheme: "dark",
    });
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    await page.goto(pathToFileURL(path).href);
    assert.deepEqual(errors, []);
    const action = (k) =>
      page
        .locator('[data-action="' + k + '"]')
        .first()
        .click();
    const tab = async (k) => {
      const button = page.locator('[data-action="view:' + k + '"]').first();
      if (!(await button.isVisible())) await page.locator("#views .menu", { has: page.locator('[data-action="view:' + k + '"]') }).locator("summary").click();
      await button.click();
    };
    const at = () => page.evaluate(() => location.hash);
    const crumbs = () => page.locator(".crumbs li").allInnerTexts();
    const check = async () =>
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 2,
        ),
      );
    const shot = async (name) => {
      if (process.env.ATLAS_PREVIEW) {
        await page.evaluate(() => Promise.allSettled(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished)));
        await page.screenshot({
          path: "/tmp/amber-" + name + "-" + width + ".png",
        });
      }
    };
    const download = async () => {
      const save = page.waitForEvent("download");
      await action("export");
      const xml = readFileSync(await (await save).path(), "utf8");
      assert.doesNotMatch(xml, /var\(|light-dark\(/);
      assert.ok(
        xml.includes(
          await page.evaluate(() =>
            getComputedStyle(document.documentElement)
              .getPropertyValue("--paper")
              .trim(),
          ),
        ),
      );
      assert.ok(
        await page.evaluate(
          (x) =>
            !new DOMParser()
              .parseFromString(x, "image/svg+xml")
              .querySelector("parsererror"),
          xml,
        ),
      );
    };
    // The quest line opens first. Walk it, follow a material, and come back.
    assert.equal(await at(), "#/quests/stop-1");
    assert.equal(await page.locator(".stop-dot").count(), 34);
    assert.equal(await page.locator('.trail img[src^="data:image/webp"]').count(), 34);
    await page.locator('.trail a[href="#/quests/stop-14"]').click();
    assert.deepEqual(await crumbs(), ["Quests", "From stone to bronze", "14 Furnace"]);
    assert.match(await page.innerText("#stop"), /Raise a stone furnace[\s\S]*Stone × 8/);
    await page.keyboard.press("ArrowRight");
    assert.equal(await at(), "#/quests/stop-15");
    await page.locator('.tiles a[href="#/quests/stop-15/material:copper"]').click();
    assert.match(await page.innerText("#thing"), /Copper ore × 2[\s\S]*Bronze[\s\S]*Smelting copper/);
    await check();
    await shot("quests");
    const place = await page.evaluate(() => (scrollTo(0, 300), scrollY));
    // A real click could scroll the page first.
    await page.getByRole("button", { name: "Open in the mechanics map" }).evaluate((b) => b.click());
    assert.equal(await at(), "#/map/material:copper?from=quests/stop-15/material:copper");
    assert.deepEqual(await crumbs(), ["Quests", "From stone to bronze", "15 Copper", "Copper", "On the map"]);
    await page.goBack();
    assert.equal(await at(), "#/quests/stop-15/material:copper");
    assert.equal(await page.evaluate(() => scrollY), place);
    await page.goForward();
    await page.reload();
    assert.equal(await page.innerText(".detail h2"), "Copper");
    await page.locator(".crumbs a", { hasText: "15 Copper" }).click();
    assert.equal(await at(), "#/quests/stop-15");
    // Every stop and everything on it opens without an error or an overflow.
    for (const to of await page.evaluate(() => snapshot.claimJourney.stops.map((s) => s.id))) {
      await page.evaluate((id) => (location.hash = "#/quests/" + id), to);
      await page.locator('.stop-dot.here[href="#/quests/' + to + '"]').waitFor();
      await check();
    }
    // An unknown address shows the opening view instead of an error.
    // Wait for the router to finish canonicalizing each fragment. A same-document
    // goto can otherwise race the following reload in Chromium.
    for (const invalid of ["#/map/%zz?from=javascript:1", "#/quests/none/<b>"]) {
      await page.evaluate(text=>{location.hash=text},invalid);
      await page.waitForFunction(()=>location.hash==="#/quests/stop-1");
      await page.locator('.stop-dot.here[href="#/quests/stop-1"]').waitFor();
    }
    await page.reload();
    await page.locator('.stop-dot.here[href="#/quests/stop-1"]').waitFor();
    assert.equal(await at(), "#/quests/stop-1");
    // The menus close on Escape and on a click elsewhere.
    await page.locator("#views .menu summary").first().click();
    assert.ok(await page.locator('[data-action="view:Depth"]').isVisible());
    await check();
    await shot("menu");
    await page.keyboard.press("Escape");
    assert.ok(!(await page.locator('[data-action="view:Depth"]').isVisible()));
    await page.locator("#views .menu summary").last().click();
    await page.locator("h1").click();
    assert.equal(await page.locator(".menu[open]").count(), 0);
    await tab("Map");
    const theme = page.getByRole("combobox", { name: "Theme" });
    const mode = () =>
      page.evaluate(() => document.documentElement.dataset.mode);
    assert.equal(await theme.inputValue(), "auto");
    await page.getByRole("button",{name:"Appearance settings"}).click();
    assert.equal(await page.locator("#theme-light").inputValue(),"07:00");
    assert.equal(await page.locator("#theme-dark").inputValue(),"19:00");
    await page.keyboard.press("Escape");
    await theme.selectOption("system");
    assert.equal(await mode(), "dark");
    await shot("dark-map");
    await download();
    await page.emulateMedia({ colorScheme: "light" });
    await page.waitForFunction(
      () => document.documentElement.dataset.mode === "light",
    );
    assert.equal(await mode(), "light");
    await check();
    await shot("map");
    await theme.selectOption("dark");
    await page.reload();
    assert.equal(await mode(), "dark");
    await tab("Health");
    await page
      .getByText("Simultaneous positive and negative relationships")
      .waitFor();
    assert.ok((await page.locator(".health-card").count()) > 12);
    await check();
    await page.getByText("7 days without player actions").waitFor();
    await page
      .getByRole("heading", { name: "Maintenance", exact: true })
      .waitFor();
    await page
      .getByText("Bronze axe from a fresh start", { exact: true })
      .waitFor();
    await shot("health");
    await tab("Social");
    await page.locator(".social-network").waitFor();
    await check();
    await shot("social");
    await page.locator('.social-network a').first().click();
    const selectedSocial=await at();
    assert.notEqual(selectedSocial,"#/social/relationships/0");
    await page.reload();
    assert.equal(await at(),selectedSocial);
    await page.locator(".social-tabs a",{hasText:"Events"}).click();
    assert.equal(await page.locator(".social-days a").count(),30);
    await page.locator(".social-days a").last().click();
    assert.equal(await at(),"#/social/events/30");
    await check();
    await page.locator(".social-tabs a",{hasText:"Reputation"}).click();
    await page.locator(".social-standing").waitFor();
    await check();
    await page.locator(".social-tabs a",{hasText:"Gossip"}).click();
    assert.equal(await page.locator(".social-chain li").count(),4);
    await check();
    await shot("social-gossip");
    await tab("Playstyles");
    await page.getByText("Different choices on the way to bronze").waitFor();
    await check();
    await shot("playstyles");
    await action("profile:spend-first");
    assert.equal(await page.inputValue("#style-focus-id"), "spend-first");
    await page.getByText("Stress test", { exact: true }).first().waitFor();
    await page.selectOption("#style-reference", "builder");
    await page.selectOption("#style-focus-id", "explorer");
    assert.equal(await page.inputValue("#style-focus-id"), "explorer");
    await check();
    await tab("Experiment");
    await page.fill("#exp-seconds", "15");
    await page.click("#exp-apply");
    assert.match(await page.innerText("#exp-results"), /372\.5[\s\S]*378\.5/);
    await check();
    await shot("experiment");
    const saveDraft = page.waitForEvent("download");
    await page.click("#exp-save");
    const draft = readFileSync(await (await saveDraft).path());
    await page.fill("#exp-cost", "missingOre=1");
    await page.click("#exp-apply");
    assert.match(await page.innerText("#exp-results"), /Missing source/);
    await page.click("#exp-reset");
    await page.locator("#exp-load").setInputFiles({
      name: "draft.json",
      mimeType: "application/json",
      buffer: draft,
    });
    await page.getByText("Scenario loaded.").waitFor();
    assert.match(await page.innerText("#exp-results"), /378\.5/);
    await tab("Insights");
    await page.getByText(/% of processing time/).waitFor();
    assert.equal(await page.locator(".insight").count(), 6);
    await check();
    await shot("insights");
    await page.locator(".insight .link").first().click();
    await page
      .getByText(/One batch/)
      .first()
      .waitFor();
    await action("all");
    await theme.selectOption("light");
    await download();
    // Drag from a node without selecting it. A real click must still work.
    const combat = page.locator('svg [data-id="system:combat"]');
    await combat.scrollIntoViewIfNeeded();
    const initial = await at();
    const camera = page.locator(".network .diagram-pane");
    const left = () => camera.evaluate((p) => p.scrollLeft);
    const x0 = await left();
    const rect = await combat.boundingBox();
    const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx - 44, cy - 8, { steps: 4 });
    await page.mouse.up();
    assert.ok(await left() > x0 + 32);
    assert.equal(await at(), initial);
    const diagramWidth = () => page.locator(".network svg").evaluate((el) => el.getBoundingClientRect().width);
    const original = await diagramWidth();
    await page.locator('.diagram-tools button[aria-label="Zoom in"]').click();
    assert.ok(await diagramWidth() > original);
    await page.locator(".diagram-tools").getByText("Fit", {exact:true}).click();
    assert.ok(await diagramWidth() <= await camera.evaluate(el=>el.clientWidth)+1);
    await page.locator(".diagram-tools").getByText("Center", {exact:true}).click();
    await combat.click();
    await action("catalog");
    await page.locator(".grid button").first().click();
    await check();
    await tab("Catalog");
    await page.locator("#query").fill("recipe:bronzeAxe");
    await page.locator('.grid [data-id="recipe:bronzeAxe"]').first().click();
    await page
      .getByText(/One batch/)
      .first()
      .waitFor();
    await shot("recipe");
    await tab("Catalog");
    await page.locator("#query").fill("quest:");
    assert.ok(await page.locator(".grid button").count());
    await page.locator(".grid button").first().click();
    await check();
    // Read a source on a record, follow it to the ledger, then review two claims.
    await tab("Catalog");
    await page.locator("#query").fill("recipe:bronze");
    await page.locator('.grid [data-id="recipe:bronze"]').first().click();
    const claim = (k) => page.locator('[data-claim-action="' + k + '"]').first();
    const record = page.locator(".claim-record");
    await record.getByRole("heading", { name: "Historical source" }).waitFor();
    assert.match(await record.innerText(), /Unreviewed/);
    assert.ok((await record.locator('a[href^="https://"]').count()) > 0);
    await check();
    await shot("claim-record");
    assert.match(await record.innerText(), /Suggestion · /);
    await record.getByRole("link", { name: "Review this claim" }).click();
    assert.equal(await page.locator(".claim-card").count(), 1);
    assert.equal(await at(), "#/sources/claim/bronze-alloy");
    assert.deepEqual(await crumbs(), ["Sources", "19 Tin", "The bronze mix"]);
    await page.getByRole("link", { name: "Next ›" }).click();
    assert.notEqual(await at(), "#/sources/claim/bronze-alloy");
    await page.locator(".crumbs a", { hasText: "Sources" }).click();
    await page.evaluate(() => (location.hash = "#/sources?order=doubt&q=bronze"));
    await page.locator('#claim-query').waitFor();
    assert.equal(await page.inputValue("#claim-query"), "bronze");
    // In play order each claim sits at the stop where it is first met.
    await page.locator("#claim-query").fill("");
    await claim("order:journey").click();
    assert.equal(await at(), "#/sources");
    const stops = page.locator("details[data-stop][open]");
    assert.equal(await stops.count(), 1);
    assert.equal(await page.locator(".journey-map .dot").count(), 35);
    await page.locator('.journey-map [aria-label^="Furnace ·"]').click();
    assert.equal(await stops.count(), 2);
    const furnace = page.locator('details[data-stop="stop-14"]');
    assert.match(await furnace.innerText(), /Fire and stone[\s\S]*Smelting copper/);
    await check();
    await shot("claim-journey");
    // Closing a stop and marking a claim elsewhere leaves it closed.
    await furnace.locator("summary").first().click();
    assert.equal(await stops.count(), 1);
    // A search shows its matches in place, then gives the stops back.
    await page.locator("#claim-query").fill("spoked wheel");
    await page.locator("#claim-query").fill("yew");
    assert.ok((await stops.count()) > 0);
    await page.locator("#claim-query").fill("");
    assert.equal(await stops.count(), 1);
    // Only the claims where something should change.
    const changes = Number((await claim("plan:change").innerText()).match(/\d+/)[0]);
    const same = Number((await claim("plan:keep").innerText()).match(/\d+/)[0]);
    assert.equal(changes + same, await page.evaluate(() => snapshot.claims.length));
    await claim("plan:change").click();
    assert.equal(await page.locator(".claim-card").count(), changes);
    assert.equal(await page.locator(".suggestion.keep").count(), 0);
    await shot("claim-changes");
    await claim("plan:").click();
    await claim("order:doubt").click();
    const more = page.locator("details.more summary");
    await more.click();
    await page.selectOption("#claim-level", "low");
    assert.match(await at(), /order=doubt.*level=low/);
    const cards = await page.locator(".claim-card").count();
    assert.ok(cards > 0 && cards < 12);
    assert.equal(await page.locator('[data-claim-action^="approve:"]').count(), 0);
    await claim("mode").click();
    await check();
    await claim("export").click();
    await page.getByText("Mark at least one claim first.").waitFor();
    const ids = await page
      .locator('[data-claim-action^="approve:"]')
      .evaluateAll((all) => all.map((b) => b.dataset.claimAction.slice(8)));
    await claim("approve:" + ids[0]).click();
    await claim("revise:" + ids[1]).click();
    await claim("export").click();
    await page.getByText(/^Say what should change for “/).waitFor();
    const note = 'Find a "better" <b>source</b>';
    await page.locator('[data-claim-note="' + ids[1] + '"]').fill(note);
    await page.getByText("Marked approved", { exact: true }).waitFor();
    await check();
    await shot("claim-review");
    // Marks outlive a reload. Text typed into a note is never markup.
    await page.reload();
    await tab("Sources");
    await page.getByText("2 claims marked").waitFor();
    // A suggestion becomes the note, and never replaces one already typed.
    await page.evaluate(() => (location.hash = "#/sources/claim/bow-plate"));
    await claim("ask:bow-plate").click();
    assert.match(await page.inputValue('[data-claim-note="bow-plate"]'), /^Change the game: Replace the plate/);
    await page.locator('[data-claim-note="bow-plate"]').fill("My own words");
    await claim("ask:bow-plate").click();
    assert.match(await page.inputValue('[data-claim-note="bow-plate"]'), /^My own words\nChange the game: /);
    await claim("clear:bow-plate").click();
    await tab("Sources");
    await claim("order:doubt").click();
    await page.selectOption("#claim-state", "revise");
    assert.equal(await page.inputValue('[data-claim-note="' + ids[1] + '"]'), note);
    assert.equal(await page.locator(".claim-card b", { hasText: /^source$/ }).count(), 0);
    const saveReview = page.waitForEvent("download");
    await claim("export").click();
    const review = readFileSync(await (await saveReview).path(), "utf8");
    if (process.env.ATLAS_REVIEW) writeFileSync(process.env.ATLAS_REVIEW, review);
    assert.deepEqual(
      JSON.parse(review).marks.map((m) => [m.id, m.verdict, m.note]).sort(),
      [[ids[0], "approved", ""], [ids[1], "revise", note]].sort(),
    );
    // A mark on text that has since changed is dropped, not carried over.
    await page.evaluate(() => {
      const key = "amberstory.atlas.review.1";
      const saved = JSON.parse(localStorage[key]);
      saved.marks[0].digest = "0".repeat(16);
      localStorage[key] = JSON.stringify(saved);
    });
    await page.reload();
    await tab("Sources");
    await page.getByText("1 earlier mark was dropped").waitFor();
    await page.getByText("1 claim marked").waitFor();
    // Only claims the evidence supports can be approved together.
    await claim("order:doubt").click();
    await more.click();
    const batch = page.locator('[data-claim-action="batch"]');
    for (const doubtful of ["", "disputed", "single-source"]) {
      await page.selectOption("#claim-check", doubtful);
      assert.equal(await batch.count(), 0);
    }
    await page.selectOption("#claim-check", "supported");
    const size = Number((await batch.innerText()).match(/\d+/)[0]);
    assert.ok(size > 1);
    await check();
    await shot("claim-group");
    await batch.click();
    await page.getByText(size + 1 + " claims marked").waitFor();
    assert.equal(await batch.count(), 0);
    await claim("mode").click();
    await page.getByRole("button", { name: "Review claims" }).waitFor();
    await shot("sources");
    await tab("Health");
    await page.getByText("Where a new player runs short").waitFor();
    await page.getByText("Metal is never created", { exact: true }).waitFor();
    await check();
    await tab("Depth");
    await action("sort:scaling");
    await check();
    await tab("Scaling");
    await check();
    await shot("scaling");
    await download();
    await theme.selectOption("dark");
    await shot("dark-scaling");
    await download();
    await check();
    await tab("Simulations");
    await page.locator("#timeline .plot").waitFor();
    await page.locator('#timeline a[href$="run=compare"]').click();
    await page.locator("#metric").selectOption("raids");
    await page.locator("#timeline .series-key strong").nth(1).waitFor();
    await page.locator("#instant").focus();
    await page.keyboard.press("Home");
    assert.match(await page.locator("#timeline output").innerText(), /Day 1/);
    await page.locator("#latest").click();
    await page.locator("#timeline details").first().evaluate(el=>el.open=true);
    await check();
    await page.getByRole("button",{name:"Rival settlements",exact:true}).click();
    const supplyCards = page.locator(".rv-supplies article");
    const count = await supplyCards.count();
    assert.ok(count>=4);
    assert.equal(await page.locator(".rv-supplies .rv-plot:visible").count(),count);
    assert.equal(await page.locator(".rv-progress .rv-plot:visible").count(),33);
    assert.equal(await page.locator(".rv-progress select").count(),0);
    assert.ok(await page.locator(".rv-chips img").evaluateAll(async imgs=>{await Promise.all(imgs.map(i=>i.decode()));return imgs.every(i=>i.naturalWidth>0)}));
    await page.locator('[data-supply="wood"]').click();
    assert.equal(await supplyCards.count(),count-1);
    await page.locator('[data-only="food"]').click();
    assert.equal(await supplyCards.count(),1);
    await page.locator(".rv-supplies .rv-plot").waitFor();
    await page.locator('.rv-supplies [data-show="all"]').click();
    assert.equal(await supplyCards.count(),count);
    await page.locator('[data-pane="skills"]').click();
    const skillPlot = page.locator('[aria-label="Logging history"]');
    await skillPlot.click();
    const selectedTick = Number(await page.locator('#rival-study input').inputValue());
    assert.ok(selectedTick > 80 && selectedTick < 3680);
    assert.equal(await page.locator(".rv-cursor").evaluateAll(lines=>new Set(lines.map(l=>l.getAttribute("transform"))).size),1);
    assert.ok(await page.locator(".rv-clock").evaluate(el=>el.getBoundingClientRect().top>=-1));
    assert.ok(await skillPlot.evaluate(el=>el.getBoundingClientRect().bottom>0));
    await page.locator(".rv-start").click();
    await page.locator('[data-pane="combat"]').click();
    await page.locator('[aria-label="Leader damage history"]').waitFor();
    await check();
    await page.locator('[data-pane="replay"]').click();
    await page.locator(".rv-filter").selectOption("harvest");
    await page.locator(".rv-next").click();
    assert.match(await page.locator(".rv-forest").innerText(), /88 of 143/);
    await page.locator('#rival-study nav a[href$="run=winter"]').click();
    await page.locator("#rival-study summary").click();
    assert.equal(await page.locator("#rival-study details tbody tr").count(),12);
    await check();
    await tab("Audit");
    await check();
    await page.getByText("Verified playthroughs").waitFor();
    await tab("History");
    const old = await page.evaluate(() =>
      JSON.stringify({
        ...snapshot,
        sourceHash: "b".repeat(64),
        health: {
          ...snapshot.health,
          milestones: snapshot.health.milestones.map((m, i) =>
            i ? m : { ...m, ticks: 1 },
          ),
        },
        nodes: snapshot.nodes.map((n, i) =>
          i ? n : { ...n, label: "Old name" },
        ),
      }),
    );
    await page.locator("#previous").setInputFiles({
      name: "old.json",
      mimeType: "application/json",
      buffer: Buffer.from(old),
    });
    await page.locator("#output .stats").waitFor();
    await page.getByText("Changed · 1", { exact: true }).waitFor();
    await page.getByText("Timing changes to review").waitFor();
    await shot("history");
    await check();
    assert.deepEqual(errors, []);
    await page.close();
    console.log(
      "Offline atlas navigation, filters, source review, chart and map SVGs, history at",
      width,
    );
  };
  // Each has its own page and storage, so desktop and phone go side by side.
  await Promise.all([1340, 390].map(visit));
} finally {
  await browser.close();
}
