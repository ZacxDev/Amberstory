import { forHosting } from "./multiplayer";
import { inviteQR } from "./invite-qr";
import {
  auth,
  cleanName,
  inviteURL,
  membership,
  memberships,
  MultiplayerClient,
  namesOnline,
  playerName,
  remember,
  request,
  roomId,
  roomURL,
  trustedLocal,
  type Config,
  type Connection,
  type Grant,
  type Info,
  type Snapshot,
} from "./multiplayer-client";
import { names, type World, type Command } from "./world";
import "./multiplayer-ui.css";

const esc = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const action = (op: string, label: string, style = "") =>
  `<button type="button" data-op="${op}" class="${style}">${label}</button>`;
const link = (room: string, title: string) =>
  `<a href="${roomURL(room)}">${esc(title)}</a>`;
const solo = '<a href="/" class="multi-return">Back to solo</a>';
const access = (
  room = "",
) => `<details class="multi-access" ${room ? "open" : ""}><summary>Recover a town</summary>
<p>Use your private code on this device. This signs out the previous device and issues a new code.</p>
<label>World ID<input id="multi-room" autocomplete="off" spellcheck="false" value="${esc(room)}"></label>
<label>Recovery code<input id="multi-recovery" type="password" autocomplete="off" spellcheck="false"></label>
${action("recover", "Recover access")}</details>`;
const alias = (value = "") =>
  `<label>Display name<input id="multi-name" placeholder="Choose a nickname" value="${esc(value)}" spellcheck="false" autocomplete="off"></label>`;
const hostKey = (required: boolean) =>
  required
    ? '<label>Host setup key<input id="multi-host-key" required autocomplete="off" type="password"></label>'
    : "";
const shareURL = (
  url: string,
) => `<div class="multi-box">${inviteQR(url)}<label>One-use invite<input id="multi-link" readonly value="${esc(url)}"></label>
${action("copy", "Copy link", "primary")}${typeof navigator.share === "function" ? action("share", "Share…") : ""}
${action("revoke", "Revoke link", "muted")}</div>`;
const allWorlds = (current?: string) => {
  const saved = memberships(localStorage).filter((g) => g.room !== current);
  return saved.length
    ? `<h3>My worlds</h3>${saved.map((g) => `<div class="multi-row"><span>${esc(g.name)} · ${names[g.id]}<small>${esc(g.room)}</small></span>${link(g.room, "Resume")}</div>`).join("")}`
    : "";
};
const settings = () => request<Config>("config");

export function multiplayer(
  query: URLSearchParams,
  read: () => World,
  paint: (data: Snapshot) => void,
  stop: () => void,
) {
  const room = query.get("room") ?? "";
  const onlinePage =
    query.has("room") || query.has("join") || query.has("host");
  const grant = membership(localStorage, room);
  const dialog = document.createElement("dialog");
  dialog.id = "multiplayer";
  dialog.setAttribute("aria-labelledby", "multi-title");
  const get = (selector: string) =>
    dialog.querySelector<HTMLInputElement>(selector)!;
  const value = (selector: string) => get(selector)?.value.trim() ?? "";
  let connection: Connection = "connecting",
    latency: number | undefined;
  let conn: MultiplayerClient | undefined;
  let roster: Info | undefined;
  let activeInvite = "",
    banner = "",
    lastPresence = "";
  let busy = false,
    screen = "",
    generation = 0,
    onlineCount = 0;
  let transfer: { name: string; state?: World } | undefined;
  let channel: (() => void) | undefined;
  const connected = () => connection === "online";
  const dismissible = () => !onlinePage || connected();
  function close() {
    generation++;
    channel?.();
    channel = undefined;
    dialog.close();
    dialog.remove();
    dialog.replaceChildren();
    screen = "";
  }
  function draw(view: string, title: string, body: string) {
    screen = view;
    dialog.toggleAttribute("data-entry", onlinePage && !connected());
    if (!dialog.open) {
      stop();
      document.body.append(dialog);
    }
    dialog.innerHTML = `<div class="multi-head"><img alt="" src="/art/settlement-village.webp"><div><small>Amberstory</small><h2 id="multi-title">${esc(title)}</h2></div>${dismissible() ? action("dismiss", "Close", "muted") : solo}</div>
      <div class="multi-body">${body}</div><div role="status" class="multi-status"></div>`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    if (banner) status(banner);
  }
  function status(text: string) {
    const output = get(".multi-status");
    if (output) output.textContent = text;
  }
  function inputName() {
    const name = cleanName(value("#multi-name"));
    if (!playerName.test(name)) {
      get("#multi-name")?.focus();
      throw Error(
        "Choose a nickname of 1–24 characters starting with a letter or number.",
      );
    }
    return name;
  }
  function save(g: Grant, name: string) {
    try {
      remember(localStorage, g, name);
    } catch {
      draw(
        "full",
        "Save your access",
        `<p>This browser could not save your seat. Write down the following private details before leaving.</p>
      <label>World ID<input readonly value="${esc(g.room)}"></label><label>Private recovery code<input readonly value="${esc(g.recovery)}"></label>`,
      );
      return;
    }
    location.replace(roomURL(g.room));
  }
  async function create(name: string, state?: World) {
    const g = await request<Grant>("create", {
      name,
      state,
      hostKey: value("#multi-host-key"),
    });
    save(g, name);
  }
  // Credentials stay out of both URLs. Establish each transfer between the
  // specific child window and its opener, using exact origins in both directions.
  let canPublish = false;
  type Published = { grant: Grant; name: string };
  const pendingKey = () => "maple.publish.1." + destination;
  function handoff(
    origin: string,
    data: { name: string; state?: World; grant?: Grant },
    popup: Window | null,
  ) {
    if (!popup)
      throw Error(
        "Popup blocked. Allow popups and use the open button to retry.",
      );
    channel?.();
    const ready = (event: MessageEvent) => {
      if (event.source !== popup || event.origin !== origin) return;
      if (event.data === "maple-received") {
        channel?.();
        if (data.grant) {
          localStorage.removeItem(pendingKey());
          get("#multi-pending")?.replaceChildren();
        }
        status(
          data.grant
            ? "Hosted world opened. Use Multiplayer in that tab to invite friends."
            : "Confirm hosting in the new tab. Your local game stays here.",
        );
      } else if (event.data === "maple-ready") {
        popup.postMessage({ kind: "maple-host", ...data }, origin);
      }
    };
    const timer = setTimeout(() => {
      channel?.();
      status("Transfer timed out. Close the new tab and try again.");
    }, 60000);
    channel = () => {
      window.removeEventListener("message", ready);
      clearTimeout(timer);
    };
    window.addEventListener("message", ready);
    popup.location.href =
      origin + "/?host=transfer&from=" + encodeURIComponent(location.origin);
    status("Opening the hosting window…");
  }
  function pending() {
    const raw = localStorage.getItem(pendingKey());
    if (!raw) return;
    try {
      const value = JSON.parse(raw) as Published;
      if (value?.grant?.id === 0 && roomId.test(value.grant.room)) return value;
    } catch {
      /* Do not discard a previous pending transfer. */
    }
    throw Error(
      "Could not read your pending transfer. Check saved worlds on the host.",
    );
  }
  const resumeButton = () =>
    action("open-host", "Open newly hosted world", "primary");
  async function publish(name: string, state?: World) {
    if (
      !trustedLocal(location.origin) ||
      new URL(destination).protocol !== "https:"
    )
      throw Error("Open your local game on port 5174 to transfer a campaign.");
    if (canPublish && pending())
      throw Error("Open the previous hosted world before starting another.");
    if (!canPublish)
      return handoff(
        destination,
        { name, state: state && structuredClone(state) },
        window.open("about:blank", "_blank"),
      );
    if (
      !confirm(
        (state
          ? "Send a copy of your current campaign"
          : "Host a fresh world") +
          " on " +
          destination +
          "? Your solo save stays separate.",
      )
    )
      return;
    const popup = window.open("about:blank", "_blank");
    let g: Grant;
    try {
      g = await request<Grant>("publish", { name, state });
    } catch (e) {
      popup?.close();
      throw e;
    }
    const message = { grant: g, name };
    try {
      localStorage.setItem(pendingKey(), JSON.stringify(message));
      get("#multi-pending").innerHTML = resumeButton();
    } catch {
      popup?.close();
      draw(
        "full",
        "Save your access",
        `<p>Open ${esc(destination)} to recover your town. Record these private details before leaving.</p>
        <label>World ID<input readonly value="${esc(g.room)}"></label><label>Private recovery code<input readonly value="${esc(g.recovery)}"></label>`,
      );
      return;
    }
    handoff(destination, message, popup);
  }
  async function receive() {
    const from = query.get("from") ?? "";
    if (!window.opener || !trustedLocal(from))
      throw Error("Start a transfer from your local game.");
    const { requiresHostKey } = await settings();
    const receive = async (event: MessageEvent) => {
      if (
        event.origin !== from ||
        event.source !== window.opener ||
        event.data?.kind !== "maple-host"
      )
        return;
      channel?.();
      const opener = window.opener;
      window.opener = null;
      if (event.data.grant) {
        const g = event.data.grant as Grant;
        try {
          const info = await request<Info>("info", auth(g));
          if (g.id !== 0 || info.room !== g.room || !roomId.test(g.room))
            throw Error("Invalid hosting session.");
          remember(localStorage, g, info.members[0].name);
          opener.postMessage("maple-received", from);
          location.replace(roomURL(g.room));
        } catch {
          status(
            "Could not save this session. Return to the local window to retry.",
          );
        }
        return;
      }
      opener.postMessage("maple-received", from);
      transfer = event.data;
      draw(
        "confirm",
        "Confirm hosting",
        `<p>${transfer?.state ? "Upload a copy of your current local campaign" : "Create a fresh world"} on <b>${esc(location.host)}</b>? Friends you invite will run separate towns. Solo progress stays separate.</p>
        ${alias(transfer?.name)}${hostKey(requiresHostKey)}
        ${action("confirm-host", "Confirm and host", "primary")}`,
      );
    };
    const timer = setTimeout(() => {
      channel?.();
      status("No transfer received. Reopen Multiplayer from your local game.");
    }, 60000);
    channel = () => {
      window.removeEventListener("message", receive);
      clearTimeout(timer);
    };
    window.addEventListener("message", receive);
    window.opener.postMessage("maple-ready", from);
  }
  let destination = "";
  async function lobby() {
    const rev = ++generation;
    draw("loading", "Multiplayer", "<p>Checking world service…</p>");
    const cfg = await settings();
    if (rev !== generation) return;
    destination = cfg.publicOrigin ? new URL(cfg.publicOrigin).origin : "";
    if (destination === location.origin) destination = "";
    if (
      destination &&
      (!trustedLocal(location.origin) || !destination.startsWith("https://"))
    )
      throw Error(
        "This transfer requires the local game and a secure hosting address.",
      );
    canPublish = !!destination && !!cfg.canPublish;
    const canCopy = read().players[0].customized;
    draw(
      "lobby",
      "Multiplayer",
      `
      <p>Host a world for up to three players and one AI rival. Each friend runs their own town. Everyone can return later.</p>
      ${destination ? `<p>Hosting opens on <b>${esc(destination)}</b>. Your solo game stays here.</p>` : ""}
      <div id="multi-pending">${canPublish && pending() ? resumeButton() : ""}</div>
      ${alias()}${hostKey(!destination && cfg.requiresHostKey)}
      <div class="multi-actions">${canCopy ? action("create", "Host a copy of this game", "primary") : ""}${action("fresh-host", "Host a fresh world", canCopy ? "" : "primary")}</div>
      ${read().players[2]?.bot ? "<small>Briar Glen becomes a seat for a friend. Its AI town and relationships stay in solo play.</small>" : ""}
      <small>Your solo save and playtest checkpoints stay separate.</small>
      ${destination ? `<a href="${esc(destination)}/?host=worlds" target="_blank" rel="noopener">Open my hosted worlds</a>` : ""}
      ${allWorlds()}${access()}`,
    );
  }
  async function preview() {
    const code = query.get("join")!;
    const info = await request<Info>("preview", { code });
    const saved = membership(localStorage, info.room);
    draw(
      "join",
      info.name,
      `<p>Day ${info.day} · ${info.members.length} of 3 players · Player raids ${info.pvp ? "on" : "off"}</p>
      ${
        saved
          ? `<p>You already belong to this world.</p>${link(info.room, "Resume my town")}`
          : `<p>Start your own town in this shared world. Joining uses the invite. Your other games stay separate.</p>${alias()}${action("join", "Join world", "primary")}`
      }
      ${access()}`,
    );
  }
  function members() {
    if (!roster) return;
    const list = get("#multi-roster");
    if (!list) return;
    list.innerHTML = roster.members
      .map(
        (
          m,
        ) => `<div class="multi-row"><span><b>${esc(m.name)}</b>${m.id === grant?.id ? " · You" : ""}${m.id === 0 ? " · Host" : ""}
    <small>${names[m.id]} · ${roster!.online.includes(m.id) ? "Online" : "Offline"}</small></span>
    ${grant?.id === 0 && m.id !== 0 ? action("remove:" + m.id, "Remove", "muted") : ""}</div>`,
      )
      .join("");
  }
  function dashboard(info: Info) {
    roster = info;
    const host = grant!.id === 0;
    draw(
      "room",
      info.name,
      `
      <div class="multi-row"><span>Day ${info.day} · Player raids ${info.pvp ? "on" : "off"}</span><small id="multi-ping">${ping()}</small></div>
      <div id="multi-roster"></div>
      ${
        host
          ? `<h3>Invite a friend</h3><small>Share only the invite link. Each link works once.</small>
      <div id="multi-invites">${
        activeInvite && info.inviteActive
          ? shareURL(activeInvite)
          : info.members.length >= 3
            ? "All towns reserved."
            : info.inviteActive
              ? action("invite", "Replace invite link") +
                action("revoke", "Revoke link", "muted")
              : action("invite", "Create invite link", "primary")
      }</div>`
          : ""
      }
      <details><summary>Private access</summary>
      <p>Keep both details somewhere private to recover this town on another device. Anyone with them can take over your town.</p>
      <label>World ID<input id="multi-id" readonly value="${esc(room)}"></label>
      ${action("reveal-code", "Reveal recovery code", "muted")}
      <div id="multi-secret"></div></details>
      ${
        host
          ? `<details><summary>World settings</summary>
      <small>Player raids let people attack each other’s towns. AI raids are separate.</small>
      ${action("pvp", info.pvp ? "Disable player raids" : "Enable player raids")}${action("backups", "View backups", "muted")}
      <div id="multi-backups"></div></details>`
          : ""
      }
      ${allWorlds(room)}
      <div class="multi-row">${solo}</div>`,
    );
    members();
  }
  function ping() {
    return latency === undefined ? "Connected" : latency + " ms";
  }
  async function manage() {
    const rev = ++generation;
    const info = await request<Info>("info", auth(grant!));
    if (rev === generation && connected()) dashboard(info);
  }
  async function handle(op: string, arg?: string) {
    if (op === "dismiss") {
      close();
      return;
    }
    if (op === "try") {
      conn?.connect();
      return;
    }
    if (op === "recover") {
      const world = value("#multi-room"),
        recovery = value("#multi-recovery");
      if (!roomId.test(world) || !recovery)
        throw Error("Enter the world ID and private recovery code.");
      const g = await request<Grant>("recover", { room: world, recovery });
      save(g, membership(localStorage, world)?.name ?? "Recovered town");
      return;
    }
    if (op === "join") {
      const name = inputName();
      const g = await request<Grant>("join", { code: query.get("join"), name });
      save(g, name);
      return;
    }
    if (op === "open-host" && canPublish) {
      const data = pending();
      if (data)
        handoff(destination, data, window.open("about:blank", "_blank"));
      return;
    }
    if (op === "create" || op === "fresh-host") {
      const name = inputName();
      const state = op === "create" ? forHosting(read()) : undefined;
      if (destination) await publish(name, state);
      else await create(name, state);
      return;
    }
    if (op === "confirm-host") return create(inputName(), transfer?.state);
    if (!grant || !roster) return;
    const authorized = auth(grant);
    switch (op) {
      case "invite": {
        if (
          roster.inviteActive &&
          !confirm(
            "Replace the current invitation? The previous link will stop working.",
          )
        )
          return;
        const { code } = await request<{ code: string }>("invite", authorized);
        activeInvite = inviteURL(code, location.origin);
        roster.inviteActive = true;
        get("#multi-invites").innerHTML = shareURL(activeInvite);
        get("#multi-link").focus();
        get("#multi-link").select();
        return;
      }
      case "share":
        await navigator.share({ title: "Amberstory", url: activeInvite });
        return;
      case "copy": {
        try {
          await navigator.clipboard.writeText(activeInvite);
          status("Invite link copied.");
        } catch {
          get("#multi-link").select();
          status("Select Copy to share this invite link.");
        }
        return;
      }
      case "reveal-code": {
        const target = get("#multi-secret");
        const open = !target.childElementCount;
        target.innerHTML = open
          ? `<label>Private recovery code<input id="multi-private" readonly value="${esc(grant.recovery)}"></label>`
          : "";
        get('[data-op="reveal-code"]').textContent = open
          ? "Hide recovery code"
          : "Reveal recovery code";
        return;
      }
      case "revoke":
        await request("revoke", authorized);
        activeInvite = "";
        banner = "Invite revoked.";
        break;
      case "remove": {
        const member = roster.members.find((m) => m.id === Number(arg));
        if (
          !member ||
          !confirm(
            "Remove " +
              member.name +
              " permanently? Their town stays reserved and their recovery code stops working.",
          )
        )
          return;
        await request("remove", { ...authorized, id: member.id });
        banner = "Access removed.";
        break;
      }
      case "pvp":
        if (
          !roster.pvp &&
          !confirm("Allow players in this world to raid each other’s towns?")
        )
          return;
        await request("pvp", { ...authorized, enabled: !roster.pvp });
        banner = "Raid settings saved.";
        break;
      case "backups": {
        const { backups } = await request<{
          backups: { id: number; at: number }[];
        }>("backups", authorized);
        get("#multi-backups").innerHTML =
          backups
            .map(
              (b) =>
                `<div class="multi-row"><span>${new Date(b.at).toLocaleString()}</span>${action("restore:" + b.id, "Restore")}</div>`,
            )
            .join("") || "<p>No compatible backups yet.</p>";
        return;
      }
      case "restore":
        if (
          !confirm(
            "Restore this backup for everyone? Any newer progress will be rolled back.",
          )
        )
          return;
        await request("restore", { ...authorized, id: Number(arg) });
        location.reload();
        return;
      default:
        return;
    }
    await manage();
  }

  async function perform(fn: () => Promise<void>) {
    if (busy) return;
    busy = true;
    banner = "";
    status("");
    dialog.setAttribute("aria-busy", "true");
    try {
      await fn();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Try again.";
      if (screen === "loading" || !dialog.open)
        draw("error", "World unavailable", allWorlds() + access(room));
      status(message);
    } finally {
      dialog.removeAttribute("aria-busy");
      busy = false;
    }
  }
  dialog.addEventListener("click", (e) => {
    e.stopPropagation();
    const op = (e.target as Element).closest("button")?.dataset.op;
    if (op) {
      const [key, id] = op.split(":");
      void perform(() => handle(key, id));
    }
  });
  dialog.oncancel = (e) => {
    e.preventDefault();
    if (!busy && dismissible()) close();
  };
  function change(state: Connection, message: string) {
    connection = state;
    latency = undefined;
    if (connected()) {
      if (screen === "network") close();
    } else {
      stop();
      draw(
        "network",
        state === "denied" ? "Access required" : "Connecting",
        `<p>${esc(message)}</p>${action("try", "Retry now")}${state === "denied" ? access(room) : ""}${allWorlds(room)}`,
      );
    }
  }
  function apply(snapshot: Snapshot) {
    if (snapshot.online && snapshot.members) {
      const signature = JSON.stringify([snapshot.members, snapshot.online]);
      if (signature !== lastPresence) {
        lastPresence = signature;
        onlineCount = snapshot.online.length;
        namesOnline.clear();
        for (const m of snapshot.members) namesOnline.set(m.id, m.name);
        const mine = grant && namesOnline.get(grant.id);
        if (grant && mine && mine !== grant.name) {
          grant.name = mine;
          remember(localStorage, grant, mine);
        }
        if (roster) {
          if (roster.members.length < snapshot.members.length) {
            roster.inviteActive = false;
            activeInvite = "";
            if (screen === "room" && get("#multi-invites"))
              get("#multi-invites").innerHTML =
                snapshot.members.length >= 3
                  ? "All towns reserved."
                  : action("invite", "Create invite link", "primary");
          }
          roster.members = snapshot.members;
          roster.online = snapshot.online;
          members();
        }
      }
    }
    paint(snapshot);
  }
  return {
    get open() {
      return dialog.open;
    },
    get connected() {
      return connected();
    },
    get count() {
      return onlineCount;
    },
    send: (c: Command) => conn?.send(c),
    show() {
      void perform(async () => {
        if (!grant) return lobby();
        draw("loading", "Multiplayer", "<p>Loading your world…</p>");
        await manage();
      });
    },
    start() {
      if (!onlinePage) return;
      if (query.has("join") || query.has("host")) {
        draw("loading", "Multiplayer", "<p>Opening world…</p>");
        void perform(
          query.has("join")
            ? preview
            : query.get("host") === "transfer"
              ? receive
              : async () => {
                  draw("worlds", "My worlds", allWorlds() + access());
                },
        );
      } else if (!grant) {
        draw(
          "recover",
          "Access required",
          "<p>Ask the host for a personal invite link. If this is your town, use your recovery code.</p>" +
            access(room) +
            allWorlds(room),
        );
      } else {
        conn = new MultiplayerClient(grant, apply, change, (ms) => {
          latency = ms;
          const output = get("#multi-ping");
          if (output) output.textContent = ping();
        });
        conn.connect();
        window.addEventListener("pagehide", () => conn?.disconnect());
        window.addEventListener("pageshow", (e) => {
          if (e.persisted) conn?.connect();
        });
        window.addEventListener("online", () => {
          if (connection === "waiting") conn?.connect();
        });
      }
    },
  };
}
