// Native SVG cursors keep the hotspot on the device pointer at every game zoom.
function cursor(body: string, x: number, y: number, fallback: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" stroke="#43200e" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${fallback}`;
}
const enamel = `<defs>
  <linearGradient id="ivory" x1="0" y1="0" x2=".4" y2="1">
    <stop stop-color="#fffef1"/><stop offset=".6" stop-color="#fff1bc"/><stop offset="1" stop-color="#d89b55"/>
  </linearGradient>
  <linearGradient id="pine" x2="0" y2="1">
    <stop stop-color="#81bc83"/><stop offset=".45" stop-color="#378566"/><stop offset="1" stop-color="#19443c"/>
  </linearGradient>
</defs>`;
const arrow = "M2 2L26 15.5 16.5 17 23 26 18.5 29 12 20 7 27Z";
const glove =
  "M9 17V5Q9 2 11.6 2T14.2 5V11Q17 8.5 19.3 12Q22 10 24 14Q28.3 13 27.4 19L26.7 22Q26 24 24 26H12Q10 25 8 22L3.9 17Q2.5 15 4.7 13.8Q6.5 13 9 17Z";
const style = document.documentElement.style;
style.setProperty(
  "--maple-pointer",
  cursor(
    enamel +
      `
  <path d="${arrow}" fill="#fff4cd" stroke="#fff4cd" stroke-width="3.5"/>
  <path d="${arrow}" fill="url(#ivory)" stroke-width="2.2"/>
  <path d="M4.5 5.4L13.5 16 7.8 23Z" fill="#cb8744" stroke="none"/>
  <path d="M4.5 5.4L22.5 15 13.5 16Z" fill="#fffef2" stroke="none"/>
  <path d="M6 7L17 14 12 14.5 9 18Z" fill="url(#pine)" stroke="#644120" stroke-width=".9"/>
  <path d="M13.5 20.3L17.4 17.5 22 25.7 18.7 27.8Z" fill="url(#pine)" stroke-width="1.2"/>
  <path d="M12 20L17 16.5" stroke-width="4"/>
  <path d="M12 20L17 16.5" stroke="#ffcc58" stroke-width="1.9"/>
  <path d="M18 27L22.5 24" stroke="#ffe68b" stroke-width="1.7"/>`,
    2,
    2,
    "default",
  ),
);
const pointingHand =
  enamel +
  `
  <path d="${glove}" fill="#fff4cd" stroke="#fff4cd" stroke-width="3.8"/>
  <path d="${glove}" fill="url(#ivory)" stroke-width="2"/>
  <path d="M14.2 11V15M19.3 12V16M24 14V17M9 17Q12 17 13 20" stroke="#985b32" fill="none" stroke-width="1.5"/>
  <path d="M11 5V13M16.5 12V14M21.5 13V15" stroke="#fff" stroke-width="1.6"/>
  <path d="M11 23.6V29Q18 30.5 25 29V23.6" fill="none" stroke="#fff4cd" stroke-width="3.6"/>
  <path d="M11 23.6Q18 22 25 23.6V29Q18 30.5 11 29Z" fill="url(#pine)" stroke-width="2"/>
  <path d="M12.5 25Q18 23.8 23.5 25" stroke="#ffdb78" fill="none" stroke-width="1.5"/>
  <path d="M18 23L21 26 18 29 15 26Z" fill="#f8ad32" stroke-width="1.2"/>
  <path d="M17 26L18 25" stroke="#fff8bf" stroke-width="1.3"/>`;
style.setProperty("--maple-action", cursor(pointingHand, 12, 2, "pointer"));
// Keep the same fingertip hotspot. A red enamel seal covers the cuff.
style.setProperty(
  "--maple-disabled",
  cursor(
    pointingHand +
      `
  <circle cx="22" cy="22" r="9" fill="#ffedbd" stroke="#43200e" stroke-width="1.6"/>
  <circle cx="22" cy="22" r="6.7" fill="#fff0cb" stroke="#b53921" stroke-width="2.6"/>
  <path d="M17.4 17.4L26.6 26.6" stroke="#b53921" stroke-width="3"/>
  <path d="M16.6 18Q18.4 15.2 21.3 15.2" fill="none" stroke="#ffaf7a" stroke-width="1"/>`,
    12,
    2,
    "not-allowed",
  ),
);
style.setProperty(
  "--maple-place",
  cursor(
    `
  <circle cx="16" cy="16" r="10" fill="none" stroke-width="4"/>
  <circle cx="16" cy="16" r="10" fill="none" stroke="#ffce54" stroke-width="2"/>
  <path d="M16 2V10M16 22V30M2 16H10M22 16H30" stroke-width="4"/>
  <path d="M16 2V10M16 22V30M2 16H10M22 16H30" stroke="#fff4bd" stroke-width="2"/>
  <circle cx="16" cy="16" r="1.6" fill="#fff6bd"/>`,
    16,
    16,
    "crosshair",
  ),
);
