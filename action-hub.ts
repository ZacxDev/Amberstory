import {
  Hammer,
  Castle,
  Handshake,
  Shield,
  Backpack,
  Map as MapIcon,
  Users,
  ScrollText,
  Wrench,
  BookOpen,
  UserRound,
  ArrowLeftRight,
  Sun,
  Settings,
  Lamp,
  type IconNode,
} from "lucide";
import { icon } from "./icons";
import type { Action } from "./control-map";
import { keyHint } from "./controls";
import "./action-hub.css";

const entries: [Action | "calendar", string, IconNode][] = [
  ["build", "Build", Hammer],
  ["town", "Town", Castle],
  ["diplomacy", "Diplomacy", Handshake],
  ["defense", "Defense", Shield],
  ["inventory", "Character", Backpack],
  ["map", "Map", MapIcon],
  ["party", "Party", Users],
  ["journal", "Journal", ScrollText],
  ["craft", "Craft", Wrench],
  ["skills", "Skills", UserRound],
  ["roster", "Switch character", ArrowLeftRight],
  ["lights", "Lighting", Lamp],
  ["calendar", "Time and rest", Sun],
  ["guide", "Atlas", BookOpen],
  ["settings", "Settings", Settings],
];

export function actionHub() {
  return (
    '<div class="hub-grid">' +
    entries
      .map(([key, label, image]) => {
        const shortcut = key === "calendar" ? "" : keyHint(key);
        return (
          '<button data-hub="' +
          key +
          '" data-op="hubAction:' +
          key +
          '" aria-label="' +
          label +
          '">' +
          icon(image) +
          "<b>" +
          label +
          "</b>" +
          (shortcut ? "<kbd>" + shortcut + "</kbd>" : "") +
          "</button>"
        );
      })
      .join("") +
    "</div>"
  );
}
