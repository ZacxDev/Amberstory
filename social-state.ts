// Plain, versioned save data. The absence of a directed pair is the default
// relationship. A thousand strangers therefore cost no pair records.
export type EventKind =
  | "harm"
  | "kill"
  | "rescue"
  | "help"
  | "gift"
  | "trade"
  | "raid"
  | "pact"
  | "defend"
  | "build"
  | "neglect"
  | "promise"
  | "betray"
  | "repair"
  | "chat"
  | "work"
  | "protect";
export type Incident = {
  id: number;
  kind: EventKind;
  actor: string;
  target: string;
  t: number;
  zone: string;
  x: number;
  y: number;
  room: number;
  actorName: string;
  targetName: string;
};
export type Memory = {
  id: number;
  via: string;
  t: number;
  source: "direct" | "witness" | "report" | "rumor" | "corroborated";
  confidence: number;
  root: string;
  second?: string;
};
export type Scores = {
  affection: number;
  trust: number;
  respect: number;
  fear: number;
};
export type Opinion = Scores & { label: string };
export type Tie = Scores & {
  updated: number;
  last: Partial<Record<EventKind, number>>;
};
export type SocialState = {
  version: 1;
  next: number;
  events: Incident[];
  memories: Record<string, Memory[]>;
  ties: Record<string, Tie>;
  promises: { actor: string; target: string; due: number }[];
  forgotten: Record<string, number[]>;
  // Scoped read models. Never written to the authoritative save.
  perceived?: Record<string, Opinion>;
  local?: Record<number, Opinion & { known: number }>;
};
export function newSocial(): SocialState {
  return {
    version: 1,
    next: 1,
    events: [],
    memories: {},
    ties: {},
    promises: [],
    forgotten: {},
  };
}
