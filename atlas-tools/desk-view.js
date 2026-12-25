"use strict";
// The author's side panel: a chat about one claim, and feedback about any page.
// Only the game server's own copy has it (atlas-desk.ts). Elsewhere this returns
// null and the Atlas behaves as a plain file.
globalThis.amberDesk = ({ e, link, claim, here, changed }) => {
  const served = globalThis.atlasDesk;
  if (!served) return null;
  const $ = (s) => pane.querySelector(s);
  const state = {
    open: "", id: "", health: null, turns: [], live: null, problem: "", feedback: { marks: [], notes: [] },
    failed: "", saved: false, recorder: null,
  };
  const send = async (path, body, type) => {
    const res = await fetch("/atlas/" + path, {
      method: body === undefined ? "GET" : "POST", body,
      headers: { "X-Atlas": "1", ...(type ? { "Content-Type": type } : {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Error(data.error || "The game server answered " + res.status + ".");
    return data;
  };
  const post = (path, data) => send(path, JSON.stringify(data), "application/json");

  /* ---------- text from the model ---------- */
  // Everything is escaped first. Only http links, emphasis, code and lists come back.
  const url = (raw) => {
    try {
      const to = new URL(raw.replaceAll("&amp;", "&"));
      return /^https?:$/.test(to.protocol) ? to.href : "";
    } catch {
      return "";
    }
  };
  function inline(safe) {
    const kept = [], keep = (html) => "\u0000" + (kept.push(html) - 1) + "\u0000";
    const bold = (s) => s.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, "$1<em>$2</em>");
    const out = safe
      .replaceAll("\u0000", "")
      .replace(/`([^`\n]+)`/g, (_, code) => keep("<code>" + code + "</code>"))
      .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (all, name, to) =>
        url(to) ? keep('<a href="' + e(url(to)) + '" target="_blank" rel="noopener noreferrer">' + bold(name) + "</a>") : all);
    let html = bold(out);
    // A link's text can hold kept code, so unwrap until nothing is left.
    for (let i = 0; i < 3; i++) html = html.replace(/\u0000(\d+)\u0000/g, (_, n) => kept[n] ?? "");
    return html;
  }
  function markdown(text) {
    let html = "", list = "", para = [];
    const close = () => {
      if (para.length) html += "<p>" + para.join("<br>") + "</p>";
      if (list) html += "</" + list + ">";
      para = [];
      list = "";
    };
    text.split(/^```[^\n]*\n?/m).forEach((part, i) => {
      if (i % 2) {
        close();
        html += "<pre>" + e(part) + "</pre>";
        return;
      }
      for (const line of part.split("\n")) {
        const item = /^\s*(?:([-*+])|\d+[.)])\s+(.*)$/.exec(line), head = /^#{1,5}\s+(.*)$/.exec(line);
        if (item) {
          const kind = item[1] ? "ul" : "ol";
          if (list !== kind) {
            close();
            html += "<" + (list = kind) + ">";
          }
          html += "<li>" + inline(e(item[2])) + "</li>";
        } else if (head) {
          close();
          html += "<h4>" + inline(e(head[1])) + "</h4>";
        } else if (!line.trim()) close();
        else {
          if (list) close();
          para.push(inline(e(line)));
        }
      }
      close();
    });
    return html;
  }

  /* ---------- the panel ---------- */
  const pane = document.createElement("aside");
  pane.id = "desk";
  pane.hidden = true;
  pane.setAttribute("aria-label", "Discussion and feedback");
  document.body.append(pane);
  const mic = (target) =>
    state.health?.dictation && globalThis.MediaRecorder && navigator.mediaDevices
      ? '<button type="button" data-desk="dictate" data-into="' + e(target) + '">🎙 Dictate</button>'
      : "";
  const starters = ["Does this claim hold up?", "Is the suggested change worth making?", "What would a simple fix in the game look like?"];
  const sources = (list) =>
    list?.length
      ? "<details><summary>Sources · " + list.length + "</summary><ul>" + list.map((s) => (url(s) ? '<li><a href="' + e(url(s)) + '" target="_blank" rel="noopener noreferrer">' + e(s) + "</a></li>" : "")).join("") + "</ul></details>"
      : "";
  const bubble = (t, i) =>
    '<div class="said"><b>You</b><p>' + e(t.question) + "</p></div>" +
    '<div class="answer">' + (t.answer ? markdown(t.answer) : "") + (t.error ? '<p class="claim-note">' + e(t.error) + "</p>" : "") +
    sources(t.sources) +
    (t.answer && i !== undefined ? '<button type="button" class="small" data-desk="keep" data-turn="' + i + '">Add to my feedback</button>' : "") + "</div>";
  const liveBubble = () =>
    state.live
      ? '<div class="said"><b>You</b><p>' + e(state.live.question) + '</p></div><div class="answer">' + markdown(state.live.answer) +
        '<p class="working" role="status">' + e(state.live.activity) + "</p></div>"
      : "";
  const down = () =>
    state.problem || (!state.health ? "Connecting…" : state.health.chat ? "" : "The study chat is not available" + (state.health.chatDisabled ? ": " + state.health.chatDisabled : " right now."));

  function drawLog() {
    const log = $(".log");
    if (!log) return;
    const low = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    log.innerHTML = state.turns.map(bubble).join("") + liveBubble() ||
      "<p>Ask anything about this claim. The tutor sees the claim, its sources and the lessons behind it, and looks for more evidence.</p>" +
      starters.map((s) => '<button type="button" class="small" data-desk="starter">' + e(s) + "</button>").join(" ");
    if (low || state.live?.fresh) log.scrollTop = log.scrollHeight;
    if (state.live) state.live.fresh = false;
    const status = $(".desk-status");
    status.textContent = down();
    $('[data-desk="stop"]').hidden = !state.live;
    $('button[type="submit"]').disabled = !!state.live || !!down();
  }
  let frame = 0;
  const drawSoon = () => (frame ||= requestAnimationFrame(() => {
    frame = 0;
    drawLog();
  }));
  function draw() {
    pane.hidden = !state.open;
    document.body.classList.toggle("desk-open", !!state.open);
    const head = (title, sub) =>
      '<header><div><small>' + sub + "</small><h3>" + e(title) + '</h3></div><button type="button" data-desk="close" aria-label="Close">✕</button></header>';
    if (state.open === "chat") {
      const c = claim(state.id), old = $("textarea")?.dataset.for === state.id ? $("textarea").value : "";
      const full = globalThis.atlasDiscuss?.replace("{id}", encodeURIComponent(state.id));
      pane.innerHTML = head(c.title, "Discussing a claim" + (full ? ' · <a href="' + e(full) + '" target="_blank" rel="noopener noreferrer">full page ↗</a>' : "")) +
        '<div class="log" tabindex="0" aria-label="Conversation"></div><p class="desk-status" role="status"></p>' +
        '<form data-form="chat"><textarea id="desk-question" rows="3" maxlength="4000" aria-label="Your question" placeholder="Ask about this claim…" data-for="' + e(state.id) + '"></textarea><div class="row">' +
        '<button type="submit" class="primary">Send</button><button type="button" data-desk="stop" hidden>Stop</button>' + mic("#desk-question") + '<small class="mic" role="status"></small></div></form>';
      $("textarea").value = old;
      drawLog();
    } else if (state.open === "feedback") {
      const old = $("#desk-note")?.value ?? "", page = here(), marks = state.feedback.marks;
      const notes = [...state.feedback.notes].reverse();
      pane.innerHTML = head("Feedback", "Saved on this computer") +
        '<div class="log">' +
        '<form data-form="note"><label for="desk-note">About <b>' + e(page.title) + "</b></label>" +
        '<textarea id="desk-note" rows="4" maxlength="5000" placeholder="What should be different here?"></textarea><div class="row">' +
        '<button type="submit" class="primary">Save feedback</button>' + mic("#desk-note") + '<small class="mic" role="status"></small></div></form>' +
        '<p class="desk-status" role="status"></p>' +
        "<h4>Saved · " + (notes.length + marks.length) + "</h4>" +
        (notes.length + marks.length ? "" : "<p>Nothing yet. Notes you save here and marks on claims are listed together, ready for Claude to read.</p>") +
        notes.map((n) => '<div class="saved">' + link(n.page, e(n.title || n.page)) + "<p>" + e(n.text) + '</p><button type="button" class="small" data-desk="remove" data-note="' + n.id + '">Delete</button></div>').join("") +
        marks.map((m) => '<div class="saved">' + link("sources/claim/" + m.id, e(claim(m.id)?.title ?? m.id)) + "<p>" + (m.verdict === "approved" ? "Approved" : m.note ? e(m.note) : "Marked for changes, with no note yet") + "</p></div>").join("") +
        "</div>";
      $("textarea").value = old;
    } else pane.innerHTML = "";
    const badge = document.querySelector("#desk-open small");
    if (badge) badge.textContent = state.feedback.notes.length + state.feedback.marks.length || "";
  }
  const say = (text) => {
    const at = $(".desk-status");
    if (at) at.textContent = text;
  };

  /* ---------- chat ---------- */
  let stream = null, retry = 0;
  const slug = () => "claim--" + state.id;
  const q = () => "?slug=" + encodeURIComponent(slug());
  async function thread() {
    const id = state.id;
    try {
      const data = await send("chat/threads" + q());
      if (id !== state.id) return;
      state.turns = data.turns ?? [];
      state.problem = "";
      if (data.pending) state.live ??= { id: data.pending.id, question: data.pending.question, answer: "", activity: "Working…", fresh: true };
    } catch (error) {
      if (id === state.id) state.problem = error.message;
    }
    drawLog();
  }
  function heard(ev) {
    const live = state.live;
    if (ev.type === "hello") {
      // The server replays a running answer from its start.
      if (ev.running) {
        state.live = { question: "", ...live, id: ev.turn, answer: "", activity: "Working…" };
        if (!live) void thread();
      } else if (live?.id) {
        state.live = null;
        void thread();
      }
    } else if (ev.type === "status") {
      if (live) live.id ??= ev.turn;
      else {
        // Asked from another window.
        state.live = { id: ev.turn, question: "", answer: "", activity: "Working…" };
        void thread().then(() => {
          if (state.live && !state.live.question) void send("chat/threads" + q()).then((d) => {
            if (state.live && d.pending) state.live.question = d.pending.question;
            drawSoon();
          }, () => {});
        });
      }
    } else if (!live || (ev.turn && live.id && ev.turn !== live.id)) return;
    else if (ev.type === "delta") {
      live.answer += ev.text ?? "";
      live.activity = "Writing…";
    } else if (ev.type === "tool") {
      if (ev.phase === "started" || ev.phase === "running") live.activity = ev.label || "Looking things up…";
    } else if (ev.type === "done") {
      const failed = !["succeeded", "ended"].includes(ev.outcome);
      state.live = null;
      const kept = { question: live.question, answer: live.answer, error: failed ? ev.message || (ev.outcome === "interrupted" ? "Stopped." : "The answer stopped early.") : "" };
      state.turns.push(kept);
      void thread().then(() => {
        // Keep what was shown when the stored thread does not have it.
        if (!state.turns.some((t) => t.question === kept.question)) state.turns.push(kept);
        drawSoon();
      });
    }
    drawSoon();
  }
  async function listen() {
    stream?.abort();
    const mine = (stream = new AbortController());
    clearTimeout(retry);
    try {
      const res = await fetch("/atlas/chat/stream" + q(), { headers: { "X-Atlas": "1" }, signal: mine.signal });
      if (!res.ok) throw Error((await res.json().catch(() => ({}))).error || "The chat stopped answering.");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let rest = ""; ; ) {
        const { done, value } = await reader.read();
        if (done) break;
        const parts = (rest + value).split("\n\n");
        rest = parts.pop();
        for (const part of parts)
          for (const line of part.split("\n")) if (line.startsWith("data: ") && stream === mine) heard(JSON.parse(line.slice(6)));
      }
    } catch (error) {
      if (mine.signal.aborted) return;
      state.problem = error.message;
      drawSoon();
    }
    if (stream === mine && state.open === "chat") retry = setTimeout(() => void connect(), 4000);
  }
  async function connect() {
    try {
      state.health = await send("chat/health");
      state.problem = "";
    } catch (error) {
      state.health ??= {};
      state.problem = error.message;
    }
    if (state.open !== "chat") return;
    // The Dictate button depends on the answer.
    if (state.health.dictation && !$('[data-desk="dictate"]')) draw();
    else drawLog();
    if (state.health.chat) {
      await thread();
      void listen();
    } else retry = setTimeout(() => void connect(), 8000);
  }
  function discuss(id) {
    if (state.id !== id) Object.assign(state, { id, turns: [], live: null, problem: "" });
    state.open = "chat";
    draw();
    $("textarea").focus({ preventScroll: true });
    void connect();
  }
  function leave() {
    stream?.abort();
    stream = null;
    clearTimeout(retry);
    state.recorder?.stop();
  }
  async function ask(question) {
    const c = claim(state.id), id = state.id;
    const live = (state.live = { question, answer: "", activity: "Sending…", fresh: true });
    drawLog();
    try {
      const { turn } = await post("chat/chat", {
        slug: slug(), question,
        // The tutor knows the claim, but not what the Atlas suggests about it.
        highlight: state.turns.length || !c.advice ? "" : c.advice.short + " Suggestion in the Atlas: " + c.advice.advice,
      });
      live.id ??= turn;
      if (state.live === live && live.activity === "Sending…") live.activity = "Thinking…";
    } catch (error) {
      if (state.id === id) {
        if (state.live === live) state.live = null;
        drawLog();
        say("Not sent. " + error.message);
        const box = $("#desk-question");
        if (box && !box.value) box.value = question;
      }
      return;
    }
    drawSoon();
  }

  /* ---------- dictation ---------- */
  async function dictate(button) {
    if (state.recorder) return state.recorder.stop();
    const into = button.dataset.into, tell = (text) => {
      const at = document.querySelector('[data-desk="dictate"][data-into="' + CSS.escape(into) + '"]')?.parentElement.querySelector(".mic");
      if (at) at.textContent = text;
    };
    const label = (text) => {
      for (const b of document.querySelectorAll('[data-desk="dictate"]')) b.textContent = b.dataset.into === into ? text : "🎙 Dictate";
    };
    let sound;
    try {
      sound = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return tell("The browser did not allow the microphone.");
    }
    const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
    const rec = (state.recorder = new MediaRecorder(sound, type ? { mimeType: type } : undefined)), parts = [];
    const limit = setTimeout(() => rec.stop(), 5 * 60_000);
    rec.ondataavailable = (evt) => evt.data.size && parts.push(evt.data);
    rec.onstop = async () => {
      clearTimeout(limit);
      for (const track of sound.getTracks()) track.stop();
      state.recorder = null;
      label("🎙 Dictate");
      const audio = new Blob(parts, { type: rec.mimeType });
      if (!audio.size) return tell("Nothing was recorded.");
      tell("Writing it down…");
      const form = new FormData();
      form.append("audio", audio, "dictation." + (audio.type.split(/[/;]/)[1] || "webm"));
      try {
        const words = String((await send("chat/stt", form)).text ?? "").trim();
        // The page may have been redrawn, so find the box again.
        const box = document.querySelector(into);
        if (!words) return tell("No speech was recognized.");
        if (!box) return tell("");
        const at = document.activeElement === box ? box.selectionStart : box.value.length;
        const before = box.value.slice(0, at);
        box.value = (before + (before && !/\s$/.test(before) ? " " : "") + words + box.value.slice(at)).slice(0, box.maxLength > 0 ? box.maxLength : undefined);
        box.dispatchEvent(new Event("input", { bubbles: true }));
        box.focus();
        tell("");
      } catch (error) {
        tell("Dictation failed. " + error.message);
      }
    };
    rec.start();
    label("■ Stop");
    tell("Listening…");
  }

  /* ---------- saving ---------- */
  // One change at a time and in order. A failed one is tried again until it lands.
  const waiting = new Map();
  let busy = false;
  async function flush() {
    if (busy) return;
    busy = true;
    while (waiting.size) {
      const [key, change] = waiting.entries().next().value;
      try {
        state.feedback = await post("feedback", change);
        // It may have been replaced by newer text while it was on its way.
        if (waiting.get(key) === change) waiting.delete(key);
        state.failed = "";
      } catch (error) {
        state.failed = error.message;
        changed();
        await new Promise((ok) => setTimeout(ok, 5000));
      }
    }
    busy = false;
    state.saved = true;
    changed();
    if (state.open === "feedback" && document.activeElement?.id !== "desk-note") draw();
    else draw.badge?.();
  }
  let typing = 0;
  function mark(id, value) {
    waiting.set(id, value ? { mark: value } : { clear: id });
    clearTimeout(typing);
    typing = setTimeout(() => void flush(), 400);
  }
  addEventListener("beforeunload", (evt) => {
    if (waiting.size) {
      clearTimeout(typing);
      void flush();
      evt.preventDefault();
    }
  });
  draw.badge = () => {
    const at = document.querySelector("#desk-open small");
    if (at) at.textContent = state.feedback.notes.length + state.feedback.marks.length || "";
  };

  /* ---------- wiring ---------- */
  // The part worth keeping: what the tutor suggests, or else the whole answer.
  const gist = (answer) => {
    const cut = answer.search(/suggested resolution/i);
    return (cut < 0 ? answer : answer.slice(cut).replace(/^suggested resolution[\s:*_#.-]*/i, "")).replace(/\*\*|^#+\s*/gm, "").trim();
  };
  const show = (what) => {
    leave();
    state.open = what;
    draw();
    if (what === "feedback") {
      $("textarea").focus({ preventScroll: true });
      if (!state.health && served.chat)
        void send("chat/health").then((h) => ((state.health = h), state.open === "feedback" && draw()), () => {});
    }
  };
  document.addEventListener("click", (evt) => {
    const hit = evt.target.closest("[data-desk]");
    if (!hit) return;
    const what = hit.dataset.desk;
    if (what === "discuss") {
      leave();
      discuss(hit.dataset.claim);
    } else if (what === "feedback") show(state.open === "feedback" ? "" : "feedback");
    else if (what === "close") show("");
    else if (what === "dictate") void dictate(hit);
    else if (what === "starter") void ask(hit.textContent);
    else if (what === "stop") {
      hit.disabled = true;
      void post("chat/stop", { slug: slug() }).catch((error) => say(error.message)).finally(() => (hit.disabled = false));
    } else if (what === "keep") {
      ui.keep(state.id, gist(state.turns[hit.dataset.turn].answer));
      hit.textContent = "Added to your note";
      hit.disabled = true;
    } else if (what === "remove") {
      waiting.set("remove:" + hit.dataset.note, { remove: Number(hit.dataset.note) });
      void flush();
    }
  });
  pane.addEventListener("submit", (evt) => {
    evt.preventDefault();
    const box = evt.target.querySelector("textarea"), text = box.value.trim();
    if (!text) return;
    if (evt.target.dataset.form === "chat") {
      if (state.live || down()) return;
      box.value = "";
      void ask(text);
    } else {
      const page = here();
      box.value = "";
      box.blur();
      waiting.set("note:" + Date.now(), { note: { page: page.address, title: page.title, text } });
      void flush();
    }
  });
  pane.addEventListener("keydown", (evt) => {
    evt.stopPropagation(); // The page's own arrow keys must not move while typing here.
    if (evt.key === "Escape") show("");
    else if (evt.key === "Enter" && !evt.shiftKey && !evt.isComposing && evt.target.id === "desk-question") {
      evt.preventDefault();
      evt.target.form.requestSubmit();
    }
  });
  const ui = {
    chat: !!served.chat,
    keep: () => {},
    mark, mic,
    get failed() { return state.failed; },
    get pending() { return waiting.size > 0; },
    get dictation() { return !!state.health?.dictation; },
    moved: () => state.open === "feedback" && document.activeElement?.id !== "desk-note" && draw(),
    // What is saved so far, for the marks on the claims.
    load: async () => {
      if (served.chat) void send("chat/health").then((h) => ((state.health = h), changed()), () => {});
      state.feedback = await send("feedback");
      draw.badge();
      return state.feedback.marks;
    },
  };
  return ui;
};
