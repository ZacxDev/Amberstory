import { axeStage, axeStages } from "./axe-craft";
import { art } from "./icons";

const steps = {
  flake: ["Flake", "pebble"],
  handle: ["Handle", "branch"],
  head: ["Head", "stone-weight"],
  cord: ["Cord", "binding"],
  assemble: ["Axe", "avatar-axe"],
};

export function axeProcess() {
  return '<ol class="axe-process" aria-label="Make a stone axe">' +
    axeStages.map(({ id, label, detail }) => {
      const [part, image] = steps[id];
      return `<li tabindex="0" aria-label="${label}. ${detail}" data-tip="${detail}">${art(image)}${part}</li>`;
    }).join("") + "</ol>";
}

export function axeCaption(elapsed: number) {
  const stage = axeStage(elapsed);
  return `${axeStages.indexOf(stage) + 1}/${axeStages.length} · ${stage.label}`;
}
