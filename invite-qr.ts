import qrcode from "qrcode-generator";

// The invite is a one-use credential. Render it locally and leave a four-module
// quiet zone. High error correction covers the small central maple seal.
export function inviteQR(url: string) {
  const qr = qrcode(0, "H");
  qr.addData(url, "Byte");
  qr.make();
  const n = qr.getModuleCount(),
    size = n + 8,
    center = size / 2;
  let cells = "";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (qr.isDark(y, x)) cells += `M${x + 4} ${y + 4}h1v1h-1z`;
  return `<figure class="invite-qr">
    <figcaption>Amberstory</figcaption>
    <svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Scan to join Amberstory" width="${size * 4}" height="${size * 4}" viewBox="0 0 ${size} ${size}">
      <rect width="100%" height="100%" fill="white"/>
      <path fill="#321e15" shape-rendering="crispEdges" d="${cells}"/>
      <g transform="translate(${center} ${center})">
        <circle r="4" fill="white"/>
        <circle r="3.5" fill="#ffedbe" stroke="#b6621c" stroke-width=".22"/>
        <path fill="#b73b0c" d="M0 -3 .7 -1.6 1.3 -1.9 1 -.2 2 -1.2 2.1 -.6 2.9 -.6 2.4 .3 2.7 .6 1 1.4 1.2 1.9 .17 1.7 .2 2.8 -.2 2.8 -.17 1.7 -1.2 1.9 -1 1.4 -2.7 .6 -2.4 .3 -2.9 -.6 -2.1 -.6 -2 -1.2 -1 -.2 -1.3 -1.9 -.7 -1.6Z"/>
      </g>
    </svg>
    <small>Scan to join · One use</small>
  </figure>`;
}
