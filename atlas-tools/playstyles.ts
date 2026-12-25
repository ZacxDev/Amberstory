import { activeRun, observe, traditional, type Policy } from "./campaign.ts";

type Profile = {
  id: string;
  title: string;
  intent: string;
  policy: Policy;
  scope: "baseline" | "alternative" | "probe";
  question: string;
};
export const profiles: Profile[] = [
  {
    id: "traditional",
    title: "Traditional",
    scope: "baseline",
    policy: traditional,
    intent:
      "Explore all regions, befriend Willowmere, challenge Briar Glen and test the defenses before and after bronze.",
    question:
      "Can a single settlement support diplomacy, industry and defense?",
  },
  {
    id: "builder",
    title: "Settlement builder",
    scope: "alternative",
    policy: { tour: false, diplomacy: "neutral", challenge: false },
    intent:
      "Skip the early regional circuit. Travel for supplies and recruitment, remain neutral and avoid voluntary raids.",
    question:
      "How much travel does a settlement still require when exploration is optional?",
  },
  {
    id: "delegator",
    title: "Delegator",
    scope: "alternative",
    policy: {
      tour: false,
      diplomacy: "neutral",
      challenge: false,
      delegate: true,
    },
    intent:
      "Take control of Fern after building the tower. Assign foraging to the founder, verify a food delivery, then return to the founder for metallurgy.",
    question: "Can the founder keep producing while another member leads?",
  },
  {
    id: "explorer",
    title: "Explorer",
    scope: "alternative",
    policy: { tour: true, diplomacy: "neutral", challenge: false, rescue:"beforeTower" },
    intent:
      "Visit every region before fortifying. Help Moss before the quarry trip. Keep both neighbors neutral and avoid voluntary raids.",
    question:
      "What does early exploration change compared with the settlement builder?",
  },
  {
    id: "trader",
    title: "Careful trader",
    scope: "alternative",
    policy: { tour: true, diplomacy: "trade", budget: true, challenge: true },
    intent:
      "Buy timber while reserving enough gold for Reed after timber sales. Test defenses without attacking neighbors.",
    question: "Can commerce replace hostile diplomacy on the way to bronze?",
  },
  {
    id: "spend-first",
    title: "Spend first",
    scope: "probe",
    policy: { tour: true, diplomacy: "trade", budget: false, challenge: true },
    intent:
      "Try both neighbors’ timber offers without reserving recruitment money. Keep the same two planned timber sales.",
    question:
      "Where does the careful trader’s route first break if the player spends freely?",
  },
];
// Proposals have a design question, never synthetic outcomes.
export const proposals = [
  {
    id: "farmer",
    title: "Farmer",
    goal: "Feed a growing town using farm deliveries for seven days.",
    needs:
      "Distinguish farm produce from foraging and count growing cycles, staffing and tool downtime.",
    systems: ["town", "survival"],
  },
  {
    id: "artisan",
    title: "Artisan",
    goal: "Fund recruitment with workshop sales instead of raw timber.",
    needs:
      "Trace saleable finished goods, production costs and buyers before measuring net income.",
    systems: ["industry", "trade"],
  },
];
type Run = ReturnType<typeof observe>;
export function evaluate(profile: Profile, run: Run) {
  const { policy } = profile;
  const [a, b] = run.relations;
  const goals = [
    {
      label: "Collect a bronze axe",
      met: run.axe && run.milestones.some((m) => m.id === "bronzeGear"),
    },
    {
      label: "Build a crate and tower",
      met: ["crate", "tower"].every((k) => run.plans.some((p) => p === k)),
    },
    policy.diplomacy === "neutral"
      ? { label: "Stay neutral", met: a === 0 && b === 0 }
      : policy.diplomacy === "rivalry"
        ? { label: "Maintain opposite relationships", met: a > 0 && b < 0 }
        : { label: "Trade without hostility", met: a > 0 && b >= 0 },
    ...(policy.delegate
      ? [
          {
            label: "Switch to Fern and verify founder delivery",
            met: !run.stop,
          },
        ]
      : []),
    ...(policy.tour
      ? [{ label: "Visit all six regions", met: run.regions.length === 6 }]
      : []),
    ...(policy.challenge
      ? [
          {
            label: "Repel raids before and after bronze",
            met: !run.stop && run.raids >= 2,
          },
        ]
      : []),
  ];
  return {
    ...profile,
    ...run,
    goals,
    status: run.stop
      ? "stalled"
      : goals.every((g) => g.met)
        ? "reached"
        : "review",
  };
}
export function playstyles(baseline?: Run, selected?: string) {
  const chosen = profiles.filter((p) => !selected || p.id === selected);
  if (!chosen.length)
    throw Error(
      "Unknown playstyle. Choose " + profiles.map((p) => p.id).join(", "),
    );
  return chosen.map((profile) => {
    if (profile.scope === "baseline" && baseline)
      return evaluate(profile, baseline);
    const { w, built, stop, milestones } = activeRun(profile.policy);
    return evaluate(profile, observe(w, built, stop, milestones));
  });
}
