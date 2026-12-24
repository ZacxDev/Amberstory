export const choices = {
  hair: ["Windswept", "Bob", "High ponytail", "Curls"],
  color: ["Chestnut", "Midnight", "Honey", "Copper", "Silver", "Plum"],
  eyes: ["Hazel", "Ocean", "Moss", "Amethyst"],
  skin: ["Peach", "Honey", "Umber", "Mahogany"],
  outfit: ["Forest scout", "Sky sailor", "Plum mage"],
  accessory: ["Sprout", "Flower", "Feather", "None"],
  hat: ["Cream beanie", "Forest beret", "Sun hat", "Sailor cap", "None"],
};
export type Look = Record<keyof typeof choices, number>;
export const features = Object.keys(choices) as (keyof Look)[];
export const defaultLook = (): Look => ({
  hair: 0,
  color: 0,
  eyes: 0,
  skin: 0,
  outfit: 0,
  accessory: 0,
  hat: 0,
});
export const encodeLook = (look: Look) => features.map((k) => look[k]).join("");
export function decodeLook(s: string) {
  if (s.length === 6)
    s = s.slice(0, 4) + (s[4] === "3" ? "2" : s[4]) + s[5] + "0";
  if (s.length !== features.length || !/^[0-9]+$/.test(s)) return;
  const result = defaultLook();
  for (const [i, k] of features.entries()) {
    if (+s[i] >= choices[k].length) return;
    result[k] = +s[i];
  }
  return result;
}
