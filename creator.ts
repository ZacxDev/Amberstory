import { gearKey, type Equipped } from "./equipment";
import { choices, features, encodeLook, type Look } from "./appearance";
import { renderAvatar } from "./avatar";

export function portrait() {
  let key = "",
    image = "";
  return (look: Look, worn: Equipped) => {
    const style = encodeLook(look) + gearKey(worn);
    if (style !== key) {
      key = style;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 200;
      canvas
        .getContext("2d")!
        .drawImage(
          renderAvatar(look, undefined, {
            pack: 0,
            ember: false,
            equipped: worn,
          }),
          164,
          0,
          232,
          232,
          0,
          0,
          200,
          200,
        );
      image = '<img alt="Character" src="' + canvas.toDataURL() + '">';
    }
    return image;
  };
}
const names = {
  hair: "Hairstyle",
  color: "Hair color",
  skin: "Skin tone",
  eyes: "Eyes",
  outfit: "Starting outfit",
  accessory: "Accessory",
  hat: "Hat",
};
export function editor() {
  let worn: Equipped | undefined;
  let draft: Look,
    html = "";
  function compose() {
    const preview = renderAvatar(draft, undefined, {
      pack: 0,
      ember: false,
      equipped: worn,
    });
    const rows = features
      .filter((k) => !worn || !["hat", "outfit", "accessory"].includes(k))
      .map(
        (k) =>
          '<div class="feature"><span>' +
          names[k] +
          '</span><div><button aria-label="Previous ' +
          names[k] +
          '" data-op="style:' +
          k +
          ':-1">‹</button><b>' +
          choices[k][draft[k]] +
          '</b><button aria-label="Next ' +
          names[k] +
          '" data-op="style:' +
          k +
          ':1">›</button></div></div>',
      )
      .join("");
    html =
      '<div class="dresser"><div class="mirror"><img alt="Your adventurer" src="' +
      preview.toDataURL() +
      '"></div><div>' +
      rows +
      '</div></div><div class="finish"><small>Manage clothing and hats in Inventory (I).</small><button data-op="wear">Save look</button></div>';
  }
  return {
    open(look: Look, current?: Equipped) {
      worn = current;
      draft = { ...look };
      compose();
    },
    cycle(k: keyof Look, delta: number) {
      const n = choices[k].length;
      draft[k] = (draft[k] + delta + n) % n;
      compose();
    },
    panel: () => html,
    choice: () => encodeLook(draft),
  };
}
