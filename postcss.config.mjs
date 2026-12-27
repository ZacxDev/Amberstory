// Adapt legacy parchment colors without copying selectors or changing painted sprites.
// Explicit theme styles and the standalone Atlas own their palettes.
function pigment(hex) {
  const digits = hex.slice(1);
  return (
    digits.length < 5 ? [...digits].map((c) => c + c) : digits.match(/../g)
  ).map((n) => parseInt(n, 16));
}
function token(hex, prop) {
  const [r, g, b, alpha = 255] = pigment(hex);
  if (alpha < 100) return;
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  if (prop === "color") {
    if (l > 155) return;
    if (g > r * 1.08 && g > b) return "status-success";
    if (r > 115 && r > g * 2) return "status-danger";
    if (b > r * 1.2) return "text-primary";
    return l < 100 ? "text-primary" : "text-secondary";
  }
  if (prop.startsWith("border") || prop === "outline")
    return l > 145 ? "border-default" : undefined;
  if (l < 155 || b > r + 38 || g > r + 32) return;
  return l >= 230 ? "surface-panel" : "surface-raised";
}
const colors = /#[\da-f]{3,8}\b|\bwhite\b/gi;
export default {
  plugins: [
    {
      postcssPlugin: "amberstory-parchment",
      Once(root) {
        const file = root.source?.input.file || "";
        if (
          /node_modules|atlas-tools|candle-|axe-motion|travel-fade/.test(file)
        )
          return;
        root.walkDecls(
          /^(?:color|background(?:-color)?|border(?:-(?:top|right|bottom|left))?(?:-color)?|outline)$/,
          (d) => {
            if (
              /url\(|light-dark\(|var\(/i.test(d.value) ||
              /invite-qr|\.painting|\.swatch|\.rarity|\.health-fill/.test(
                d.parent.selector ?? "",
              )
            )
              return;
            const value = d.value.replace(colors, (c) => {
              const name = token(
                c.toLowerCase() === "white" ? "#fff" : c,
                d.prop,
              );
              return name ? `light-dark(${c},var(--${name}))` : c;
            });
            if (value !== d.value) d.cloneAfter({ value });
          },
        );
      },
    },
  ],
};
