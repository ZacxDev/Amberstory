// Render the same source layers used by the game. No player profile is loaded.
import { createServer } from "vite";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const folder = process.env.WARDROBE_GALLERY ?? "/tmp/amberstory-wardrobe";
mkdirSync(folder, { recursive: true });
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, hmr: false },
  logLevel: "error",
});
const browser = await chromium.launch({ executablePath: chromePath() });
try {
  await server.listen();
  const page = await browser.newPage({
    viewport: { width: 1710, height: 860 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await page.route("**/gallery", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<!doctype html><style>body{margin:0;background:#f9ecd0;font:15px system-ui;color:#452816}table{border-collapse:collapse}th{padding:8px;background:#50331d;color:#ffebc6}td:first-child{width:162px;padding-left:14px;font-weight:600}tr:nth-child(even){background:#eddbb5}canvas{display:block}</style><body></body>",
    }),
  );
  await page.goto(server.resolvedUrls.local[0] + "gallery");
  const report = await page.evaluate(async () => {
    const { renderAvatar, appearanceKey, standing, avatarReady } =
      await import("/avatar.ts");
    await avatarReady();
    const { defaultLook } = await import("/appearance.ts");
    const { itemsList, catalog } = await import("/equipment.ts");
    const { provinces } = await import("/field-data.ts");
    const { smithRecipes } = await import("/smith-patterns.ts");
    const look = defaultLook();
    const outfit = (pieces, meta = {}) => {
      const equipped = {},
        worn = {};
      for (const id of pieces) {
        const slot = catalog[id].slot;
        equipped[slot] = id;
        worn[slot] = { id, ...meta };
      }
      return { equipped, worn, pack: 0, ember: false };
    };
    const rows = [],
      sets = [];
    for (const id of itemsList) {
      const g = outfit([id]),
        slot = catalog[id].slot;
      if (slot === "spear" || ["axe", "pickaxe", "hammer"].includes(slot))
        g.melee = id;
      rows.push([catalog[id].name, g]);
    }
    for (const r of Object.values(smithRecipes)) {
      const g = outfit([r.id], { material: r.material });
      if (r.kind === "haft") g.melee = r.id;
      rows.push([r.name, g]);
    }
    for (const d of Object.values(provinces)) {
      sets.push([d.set, outfit(d.pieces, { set: d.set })]);
      for (const id of d.pieces)
        rows.push([
          d.set + " · " + catalog[id].slot,
          outfit([id], { set: d.set }),
        ]);
    }
    for (const material of ["wildwood", "copper", "bronze"]) {
      const ids = Object.values(smithRecipes)
        .filter((r) => r.kind === "leatherworks" && r.material === material)
        .map((r) => r.id);
      sets.push([material, outfit(ids, { material })]);
    }
    const mixed = outfit(
      [
        "beret",
        "mail",
        "gauntlets",
        "greaves",
        "hikers",
        "bow",
        "spear",
        "feather",
      ],
      { material: "bronze" },
    );
    mixed.worn.hat = { set: "Autumn Ranger" };
    mixed.worn.boots = { set: "Timberland Pioneer" };
    mixed.worn.gloves = { set: "Iron Sentinel" };
    mixed.worn.body = { material: "copper", sockets: ["ruby", "emerald"] };
    mixed.melee = "spear";
    mixed.arrows = 18;
    mixed.pack = 2;
    sets.push(["Mixed", mixed]);
    for (const id of ["spear", "club", "flail", "axe", "hammer", "pickaxe"]) {
      const kit = {
        ...mixed,
        equipped: { ...mixed.equipped, [catalog[id].slot]: id },
        melee: id,
        worn: { ...mixed.worn, [catalog[id].slot]: { material: "bronze" } },
      };
      sets.push([id, kit]);
    }
    for (const fraction of [0.5, 0.15])
      sets.push([
        fraction === 0.5 ? "Worn" : "Damaged",
        {
          ...mixed,
          wear: {
            hat: fraction,
            body: fraction,
            gloves: fraction,
            boots: fraction,
          },
        },
      ]);
    const views = [
      ["Front", "front"],
      ["Side", "side"],
      ["Back", "back"],
      ["Stride", "side", "", 1],
      ["Ready", "side", "ready"],
      ["Work", "side", "axe", 0, 4],
      ["Draw", "side", "bow", 0, 4],
      ["Roll", "side", "roll"],
    ];
    let frames = 0;
    function gallery(name, list) {
      const t = document.createElement("table");
      t.id = name;
      document.body.append(t);
      const header = t.createTHead().insertRow();
      for (const [label] of [[name], ...views])
        header.appendChild(document.createElement("th")).textContent = label;
      for (const [label, g] of list) {
        const row = t.insertRow();
        row.insertCell().textContent = label;
        for (const [, view, action = "", step = 0, phase = 0] of views) {
          const canvas = renderAvatar(look, { view, action, step, phase }, g);
          const tile = row
            .insertCell()
            .appendChild(document.createElement("canvas"));
          tile.width = 186;
          tile.height = 158;
          // Preserve the full reach of an axe, flail or bow along the right edge.
          const left = action === "axe" || action === "ready" ? 128 : 94;
          tile
            .getContext("2d")
            .drawImage(canvas, left, 0, 372, 316, 0, 0, 186, 158);
          frames++;
        }
      }
    }
    gallery("outfits", sets);
    for (let i = 0; i < rows.length; i += 12)
      gallery("items-" + i, rows.slice(i, i + 12));
    // Every hood opening must frame all hair and face variants. Keep the
    // side-by-side cuts large enough to spot a brim passing through an eye.
    const fitting = document.body.appendChild(document.createElement("table"));
    fitting.id = "fit";
    for (const [label, g] of sets.slice(0, 9)) {
      const row = fitting.insertRow();
      row.insertCell().textContent = label;
      for (const hair of [0, 1, 2, 3]) {
        for (const view of ["front", "side", "back"]) {
          const canvas = renderAvatar(
            { ...look, hair, color: hair + 1, skin: hair },
            { ...standing, view },
            g,
          );
          const tile = row
            .insertCell()
            .appendChild(document.createElement("canvas"));
          tile.width = 120;
          tile.height = 130;
          tile
            .getContext("2d")
            .drawImage(canvas, 160, 0, 240, 260, 0, 0, 120, 130);
          frames++;
        }
      }
    }
    const pixels = (g, f = standing) => renderAvatar(look, f, g).toDataURL();
    const check = (name, list, pose = standing) => {
      if (
        new Set(list.map((g) => appearanceKey(look, g))).size !== list.length ||
        new Set(list.map((g) => pixels(g, pose))).size !== list.length
      )
        throw Error("Missing visual distinction: " + name);
    };
    check(
      "same base, different sets",
      ["Autumn Ranger", "Timberland Pioneer", "Fenwalker"].map((set) =>
        outfit(["scout"], { set }),
      ),
    );
    check(
      "quiver",
      [0, 1, 5, 15].map((arrows) => ({ ...mixed, arrows })),
    );
    check(
      "wear",
      [1, 0.5, 0.1].map((f) => ({ ...mixed, wear: { body: f } })),
    );
    check(
      "socket",
      ["ruby", "sapphire"].map((gem) => outfit(["mail"], { sockets: [gem] })),
    );
    check(
      "mixed tools",
      ["plantCord", "sinewCord", "binding"].map((cord) => ({
        ...mixed,
        cords: { axe: cord },
      })),
      { ...standing, action: "axe", phase: 4, view: "side" },
    );
    return {
      frames,
      rows: rows.length,
      galleries: [...document.querySelectorAll("table")].map((t) => t.id),
    };
  });
  for (const id of report.galleries)
    await page
      .locator("#" + id)
      .screenshot({ path: join(folder, id + ".png") });
  assert.deepEqual(errors, []);
  console.log(
    report.frames,
    "frames,",
    report.rows,
    "individual pieces and",
    report.galleries.length,
    "sheets at",
    folder,
  );
} finally {
  await browser.close();
  await server.close();
}
