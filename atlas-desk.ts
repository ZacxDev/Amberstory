// The author's desk in the served Atlas: saved feedback, and a study chat about
// each claim. Only the computer running the server can use it. The downloaded
// Atlas and visitors never see it.
//
// Feedback goes to the ignored file atlas-private/feedback.json. Its `marks` are
// a claim review, so claims-review.ts can apply the file as it is.
//
// The chat is optional. atlas-private/chat.json names a service of your own:
//   { "url": "http://study.internal:8000/owner", "tokenFile": "~/.config/study/token" }
// It must serve health, threads, stream, chat, stop and stt under that address,
// each behind the bearer token. The token stays in this process.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";

// One review of a claim, and the file that holds them. claims-review.ts applies it.
export type Mark = { id: string; digest: string; verdict: "approved" | "revise"; note: string };
export const reviewFormat = "amberstory-claim-review";

export type SavedMark = Mark & { at: string };
export type Note = { id: number; at: string; page: string; title: string; text: string };
export type Feedback = { format: string; version: 1; marks: SavedMark[]; notes: Note[] };
type Change =
  | { mark: Mark }
  | { clear: string }
  | { note: { page: string; title: string; text: string } }
  | { remove: number };

const bad = (why: string) => Object.assign(Error(why), { status: 400 });
const text = (v: unknown, max: number, name: string, min = 0) => {
  if (typeof v !== "string" || v.length > max || v.trim().length < min) throw bad(`${name} is missing or too long`);
  return v;
};

export function applyChange(old: Feedback, change: Change, now = new Date()): Feedback {
  const at = now.toISOString(), next = { ...old, marks: [...old.marks], notes: [...old.notes] };
  if ("mark" in change) {
    const m = change.mark, id = text(m?.id, 80, "id", 1);
    if (m.verdict !== "approved" && m.verdict !== "revise") throw bad("unknown verdict");
    const mark = { id, digest: text(m.digest, 64, "digest", 1), verdict: m.verdict, note: text(m.note, 1000, "note"), at };
    next.marks = [...next.marks.filter((k) => k.id !== id), mark].sort((a, b) => (a.id < b.id ? -1 : 1));
  } else if ("clear" in change) next.marks = next.marks.filter((k) => k.id !== change.clear);
  else if ("note" in change) {
    const n = change.note;
    next.notes.push({
      id: Math.max(0, ...next.notes.map((k) => k.id)) + 1, at,
      page: text(n?.page, 300, "page"), title: text(n.title, 200, "title"), text: text(n.text, 5000, "text", 1).trim(),
    });
  } else if ("remove" in change) next.notes = next.notes.filter((k) => k.id !== change.remove);
  else throw bad("unknown change");
  return next;
}

// Read from disk every time, so an edit made by hand or by a script is kept. A
// damaged file is an error: it is never replaced by an empty one.
export function readFeedback(file: string): Feedback {
  if (!existsSync(file)) return { format: reviewFormat, version: 1, marks: [], notes: [] };
  const saved = JSON.parse(readFileSync(file, "utf8"));
  if (saved?.format !== reviewFormat || saved.version !== 1 || !Array.isArray(saved.marks) || !Array.isArray(saved.notes))
    throw Error("atlas-private/feedback.json is not a feedback file. Move it away to start a new one.");
  return saved;
}
function writeFeedback(file: string, data: Feedback) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file + ".tmp", JSON.stringify(data, null, 2) + "\n");
  renameSync(file + ".tmp", file);
}

export type ChatService = { url: string; tokenFile: string };
export function chatService(file: string): ChatService | undefined {
  if (!existsSync(file)) return;
  try {
    const { url, tokenFile } = JSON.parse(readFileSync(file, "utf8"));
    if (!/^https?:\/\/[^\s?#]+$/.test(url) || typeof tokenFile !== "string") throw Error();
    return { url: url.replace(/\/$/, ""), tokenFile: tokenFile.replace(/^~(?=\/)/, homedir()) };
  } catch {
    console.error("atlas-private/chat.json needs an http address and a tokenFile. The Atlas has no chat until then.");
  }
}

const routes: Record<string, { method: string; max: number }> = {
  health: { method: "GET", max: 0 }, threads: { method: "GET", max: 0 }, stream: { method: "GET", max: 0 },
  chat: { method: "POST", max: 64 << 10 }, stop: { method: "POST", max: 4 << 10 }, stt: { method: "POST", max: 17 << 20 },
};
async function body(req: IncomingMessage, max: number) {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of req) {
    if ((size += part.length) > max) throw Object.assign(Error("too large"), { status: 413 });
    parts.push(part);
  }
  return Buffer.concat(parts);
}

export function desk(root: string) {
  const file = join(root, "atlas-private", "feedback.json");
  const chat = chatService(join(root, "atlas-private", "chat.json"));
  const send = (res: ServerResponse, status: number, data: object) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  async function pass(req: IncomingMessage, res: ServerResponse, name: string, search: string) {
    const route = routes[name];
    if (!chat || !Object.hasOwn(routes, name)) return send(res, 404, { error: "The Atlas has no study chat." });
    if (req.method !== route.method) return send(res, 405, { error: route.method + " only" });
    const data = route.max ? await body(req, route.max) : undefined;
    // Stop the far side when the page goes away.
    const gone = new AbortController();
    res.on("close", () => gone.abort());
    let far: Response;
    try {
      far = await fetch(chat.url + "/" + name + search, {
        method: route.method, body: data, signal: gone.signal, redirect: "error",
        headers: {
          Authorization: "Bearer " + readFileSync(chat.tokenFile, "utf8").trim(), "X-RH-Chat": "1",
          ...(data ? { "Content-Type": String(req.headers["content-type"] ?? "application/json") } : {}),
        },
      });
    } catch (error) {
      if (gone.signal.aborted) return;
      console.error("Study chat · " + String((error as Error).cause ?? error));
      return send(res, 502, { error: "The study service cannot be reached." });
    }
    const type = far.headers.get("content-type") ?? "";
    if (!/^(application\/json|text\/event-stream)/.test(type)) {
      void far.body?.cancel();
      return send(res, 502, { error: "The study service gave an unexpected answer (" + far.status + ")." });
    }
    res.writeHead(far.status, { "Content-Type": type });
    if (!far.body) return void res.end();
    Readable.fromWeb(far.body as Parameters<typeof Readable.fromWeb>[0]).on("error", () => res.destroy()).pipe(res);
  }
  return {
    chat: !!chat,
    async handle(req: IncomingMessage, res: ServerResponse, own: boolean) {
      const { pathname, search } = new URL(req.url ?? "", "http://atlas");
      const at = /^\/atlas\/(feedback|chat\/(\w+))$/.exec(pathname);
      if (!at) return false;
      // Another site can send a plain request here, but not one with this header.
      if (!own || req.headers["x-atlas"] !== "1") {
        send(res, 403, { error: "Only the game’s author can use this, from the served Atlas." });
        return true;
      }
      try {
        if (at[2]) await pass(req, res, at[2], search);
        else if (req.method === "GET") send(res, 200, readFeedback(file));
        else if (req.method === "POST") {
          let change: Change;
          const raw = await body(req, 32 << 10);
          try {
            change = JSON.parse(raw.toString("utf8"));
            if (!change || typeof change !== "object") throw Error();
          } catch {
            throw bad("not a change");
          }
          // No await between reading and writing, so two tabs cannot lose a change.
          const next = applyChange(readFeedback(file), change);
          writeFeedback(file, next);
          send(res, 200, next);
        } else send(res, 405, { error: "GET or POST only" });
      } catch (error) {
        const { status = 500, message } = error as Error & { status?: number };
        if (status === 500) console.error("Atlas feedback · " + message);
        if (!res.headersSent) send(res, status, { error: message });
        else res.destroy();
      }
      return true;
    },
  };
}
