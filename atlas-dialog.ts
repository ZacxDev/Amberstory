import { ArrowLeft, ArrowRight, ExternalLink, X } from "lucide";
import { icon } from "./icons";
import "./atlas-dialog.css";

// Keep the source dialog mounted, including unsent forms and scroll positions.
// The frame uses the game’s own JS bundle and reads only public report data.
// No change to the game's frame-ancestors or X-Frame-Options is needed.
export function atlasDialog(room: boolean, beforeOpen: () => void) {
  const box = document.createElement("dialog");
  box.id = "atlas-dialog";
  box.setAttribute("aria-label", "Mechanics Atlas");
  box.innerHTML = `<div class="atlas-bar">
 <button type="button" aria-label="Atlas back" disabled>${icon(ArrowLeft)}</button>
 <button type="button" aria-label="Atlas forward" disabled>${icon(ArrowRight)}</button>
 <span>${room ? "Multiplayer · Time continues" : "Solo · Paused"}</span>
 <a target="_blank" rel="noopener" aria-label="Open Atlas in new tab" title="Open in new tab">${icon(ExternalLink)}<b>New tab</b></a>
 <button type="button" aria-label="Close Atlas" autofocus>${icon(X)}</button></div>`;

  const [back, forward, close] = box.querySelectorAll("button");
  const external = box.querySelector("a")!;
  let panel: HTMLIFrameElement | undefined;
  let source: HTMLElement | null = null;
  let scroll: [HTMLElement, number, number][] = [];
  function finish() {
    if (!box.open) return;
    box.close();
    panel?.remove();
    panel = undefined;
    if (source?.isConnected) source.focus({ preventScroll: true });
    for (const [el, x, y] of scroll) if (el.isConnected) el.scrollTo(x, y);
    scroll = [];
    source = null;
  }
  box.oncancel = (e) => {
    e.preventDefault();
    finish();
  };
  close.onclick = finish;
  box.onclick = (e) => {
    e.stopPropagation();
    if (e.target === box) finish();
  };
  box.onkeydown = (e) => {
    e.stopPropagation();
  };
  back.onclick = () =>
    panel?.dispatchEvent(new CustomEvent("atlas-go", { detail: -1 }));
  forward.onclick = () =>
    panel?.dispatchEvent(new CustomEvent("atlas-go", { detail: 1 }));
  function show(url: string) {
    if (box.open) return;
    const address = new URL(url, location.origin);
    if (address.origin !== location.origin || address.pathname !== "/atlas")
      return;
    source = document.activeElement as HTMLElement | null;
    scroll = Array.from(
      document.querySelectorAll<HTMLElement>(
        "dialog[open],dialog[open] *,aside,aside *",
      ),
    )
      .filter((el) => el.scrollTop || el.scrollLeft)
      .map((el) => [el, el.scrollLeft, el.scrollTop]);
    beforeOpen();
    back.disabled = forward.disabled = true;
    external.href = address.href;
    const frame = document.createElement("iframe");
    panel = frame;
    frame.title = "Amberstory Atlas";
    frame.dataset.amberAtlas = "";
    frame.dataset.route = address.hash;
    frame.addEventListener("atlas-route", () => {
      back.disabled = frame.dataset.back !== "true";
      forward.disabled = frame.dataset.forward !== "true";
      external.hash = frame.dataset.route ?? "";
    });
    frame.addEventListener("atlas-close", finish);
    frame.srcdoc =
      '<!doctype html><html lang="en"><meta charset="utf-8"><title>Atlas</title><body><p role="status">Opening the Atlas…</p><script src="/atlas-client.js"></script></body></html>';
    document.body.append(box);
    box.append(frame);
    box.showModal();
  }
  return {
    show,
    get open() {
      return box.open;
    },
  };
}
