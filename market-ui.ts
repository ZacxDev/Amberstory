import { materialSprite } from "./material-ui";
import { art } from "./icons";
import { materialName, roomFor } from "./inventory";
import {
  canUseFreight,
  freightAmount,
  freightLimit,
  freightWeight,
  lots,
  supplierPrice,supplierTerms,
  recoveryNeeds,
  staples, supplierAt,
} from "./market";
import type { Player, World } from "./world";
const button = (action: string, text: string, disabled = false) =>
  '<button data-op="' +
  action +
  '" ' +
  (disabled ? "disabled" : "") +
  ">" +
  text +
  "</button>";
export function cargoControls(p: Player) {
  const c = p.cart;
  if (!canUseFreight(p)) return "";
  const rows = staples
    .filter((k) => p[k] || c.freight?.[k])
    .map((k) => {
      const load = freightAmount(p, k, true),
        unload = freightAmount(p, k, false);
      return (
        '<div class="freight-row">' +
        art(materialSprite[k]) +
        "<span><b>" +
        materialName(k) +
        "</b><small>Pack " +
        p[k] +
        " · Cart " +
        (c.freight?.[k] ?? 0) +
        "</small></span>" +
        (p[k] ? button("fieldLoad:" + k, "Load " + (load || ""), !load) : "") +
        (c.freight?.[k]
          ? button("fieldUnload:" + k, "Unload " + (unload || ""), !unload)
          : "") +
        "</div>"
      );
    })
    .join("");
  return (
    "<h3>Handcart · " +
    freightWeight(p) +
    " / " +
    freightLimit +
    "</h3><small>Transfer up to 20 units at once. Unload all supplies before loading a chest.</small>" +
    rows
  );
}
export function commerce(w: World, p: Player) {
  const supplier=supplierAt(w);
  const terms=supplierTerms(w,p);
  const here = p.zone === "Crossroads" && !terms.reason,
    relief = recoveryNeeds(w, p);
  const rows = staples
    .map((k) => {
      const n = lots[k].amount,
        buy = supplierPrice(w,p,k),
        gold = p.gold >= buy;
      return (
        '<div class="freight-row">' +
        art(materialSprite[k]) +
        "<span><b>" +
        materialName(k) +
        " ×" +
        n +
        "</b><small>Pack " +
        p[k] +
        " · "+supplier.lots[k]+" lots</small></span>" +
        button(
          "fieldImport:" + k,
          "Buy · " + buy,
          !here || !supplier.lots[k] || !gold || roomFor(p, k) < n,
        ) +
        button("fieldSell:" + k, "Sell · " + lots[k].sell, !here || supplier.gold < lots[k].sell || p[k] < n) +
        (canUseFreight(p)
          ? button(
              "fieldImportCart:" + k,
              "To cart · " + buy,
              !here || !supplier.lots[k] || !gold || freightWeight(p) + n > freightLimit,
            )
          : "") +
        "</div>"
      );
    })
    .join("");
  return (
    (Object.keys(relief).length
      ? "<h3>Starter supplies</h3><p>Once per day, replace missing wood, stone and fiber when local patches run out.</p>" +
        button(
          "fieldRelief",
          "Recover " +
            Object.entries(relief)
              .map(([k, n]) => n + " " + k)
              .join(", "),
        )
      : "") +
    cargoControls(p) +
    (terms.reason?"<p>"+terms.reason+"</p>":terms.adjustment?"<p>"+(terms.adjustment>0?"Wary merchant · +1 gold per purchase":"Trusted buyer · Save up to 1 gold per purchase")+"</p>":"")+
    "<h3>Trade bundles · " +
    p.gold +
    " gold</h3><small>King’s Crossing · "+supplier.gold+" gold to spend. Shared bundles restock at dawn. Nearby carts can receive purchases directly.</small>" +
    rows
  );
}
