import { type QuestId } from "./quest-rewards.ts";
function chapter(
  title: string,
  art: string,
  story: string,
  steps: Partial<Record<QuestId, string>>,
) {
  return { title, art, story, steps, ids: Object.keys(steps) as QuestId[] };
}
export const chapters = [
  chapter(
    "A New Beginning",
    "stump",
    "A clearing, an empty pack and the promise of a home.",
    {
      gather_axe: "Gather flint, a branch and two plant fibers.",
      craft_axe: "Knap a flake, shape a head and twist cord. Assemble your axe.",
      equip_axe: "Put the finished axe in your tool belt.",
      tree: "Fell a tree and collect the timber.",
      gather_pickaxe: "Gather a branch, two stone and two plant fibers.",
      craft_pickaxe: "Shape the pickaxe head and twist cord. Assemble your pickaxe.",
      equip_pickaxe: "Equip the pickaxe before approaching a deposit.",
      rock: "Break a boulder and gather stone.",
      gather_hammer: "Collect a branch, one stone and two plant fibers.",
      craft_hammer: "Shape the hammer head and twist cord. Assemble your hammer.",
      equip_hammer: "Equip your hammer for construction.",
      clear: "Clear two trees and a rock to make room for shelter.",
      rack: "Build a tanning rack in the clearing.",
      gather_spear: "Find a branch, flint and two plant fibers.",
      craft_spear: "Knap a flake, shape a spear point and bind it to a branch.",
      equip_spear: "Fit the spear in your weapon slot.",
      hunt: "Bring down a wild boar for its hide.",
      hides: "Gather the hides needed for your tent cover.",
      leather: "Tan hides one at a time and collect the finished leather.",
      tent: "Raise the frame and stretch the leather cover over your first tent.",
    },
  ),
  chapter(
    "Putting Down Roots",
    "tent",
    "A spare bed and a shared meal turn a campsite into a village.",
    {
      bedroll: "Leave your own bedroll in place and furnish a second one.",
      fern: "Bring three food and offer Fern the spare bed.",
      job: "Give Fern her first assignment in Town.",
      weaver: "Build a weaving station near home.",
      basketCraft: "Weave three reeds and two ferns into a gathering basket.",
      basketGift: "Give Fern her basket so she can carry more.",
      forage: "Help Fern deliver wild food to town storage.",
    },
  ),
  chapter(
    "Beyond the Clearing",
    "avatar-spear",
    "Follow the hunting road and find someone to guard the settlement.",
    {
      explore: "Meet Reed along the Maplewilds trail.",
      secondHome: "Make room for another neighbor.",
      reed: "Offer Reed a bed, ten food and fifteen gold.",
      patrol: "Assign Reed as a spearman and let him complete a patrol.",
    },
  ),
  chapter(
    "The Harvest",
    "farm",
    "Pip knows how to turn a plot of land into a steady food supply.",
    {
      farm: "Craft a hand hoe at a Trestle Bench. Plan and plant four cells under Build → Fields.",
      pip: "Meet Pip at King’s Crossing with six food, a farm and an open bed.",
      produce: "Confirm a repeating field plan for Pip under Build → Fields.",
      farmer: "Assign Pip to farm work.",
      harvest: "Bring the first crop into town storage.",
    },
  ),
  chapter(
    "The Town Watch",
    "kit-bow",
    "Rescue a stranded archer and keep the watch supplied.",
    {
      rescue: "Protect Moss from the ambush in the Maplewilds.",
      equip_bow: "Equip your new bow alongside a spear.",
      volley: "Fire an arrow at a distant enemy.",
      moss: "Offer Moss a place to stay at home.",
      arrowCraft: "Craft a bundle of ten arrows.",
      arrowDelivery: "Move arrows into the town’s supply.",
      fletcher: "Give a resident the Fletcher job to replenish arrows.",
    },
  ),
  chapter(
    "The Artisan’s Path",
    "forge",
    "Learn to salvage parts, then help Ember temper a blade.",
    {
      practice: "Collect Reed’s worn training spear at the bench.",
      repair: "Use a binding to restore a worn weapon.",
      salvage: "Dismantle unwanted equipment for useful parts.",
      ember: "Invite Ember from the Maplewilds.",
      forge: "Build a forge for your smith.",
      smith: "Assign Ember to smithing.",
      visit: "Speak to Ember inside the forge.",
      ore: "Mine four ironstone from mountain or forest deposits.",
      blade: "Raise a bloomery with bronze, smelt two blooms with charcoal, hammer them into bars and bring them to Ember.",
      enhance: "Fit an improvement to a piece of equipment.",
      jeweler: "Build a jeweler’s bench to work with gems.",
      inlay: "Socket a gem in a compatible piece of gear.",
    },
  ),
  chapter(
    "Roads and Riches",
    "handcart",
    "A well-built cart can bring an entire chest back to town.",
    {
      wagonshop: "Build a wagon workshop.",
      wheel: "Make a pair of wheels at the workshop.",
      handcart: "Fit the wheels and collect the finished cart.",
      haul: "Hitch the cart, load a shared chest and install it at home.",
    },
  ),
  chapter(
    "Building an Empire",
    "tower",
    "Give your people room to grow and protection from raiders.",
    {
      storehouse: "Raise a storehouse to expand the town’s reserves.",
      house: "Build a cottage for your growing town.",
      bed: "Furnish the cottage with a bed.",
      hearth: "Give the cottage a warm hearth.",
      defense: "Hold the line through a raid and protect the settlement.",
    },
  ),
  chapter(
    "From stone to bronze",
    "furnace",
    "The river cuts through a rusty bank. Flint knows how to turn those bright flecks into an edge.",
    {
      bench: "Build a Trestle Bench for bindings and planks.",
      firstPlanks: "Split wood with a working axe at the Trestle Bench or assign a resident to make planks.",
      firstShop:
        "Choose a Hafting Bench for tools and spears or a Leatherworker’s Frame for armor.",
      firstGear:
        "Shape your first stone tool or stitch a piece of Wildwood armor.",
      copperFind:
        "Bring two pieces of copper ore from the western bank of Willowfen.",
      furnace: "Raise a stone furnace in your clearing.",
      firstCopper:
        "Fuel the furnace with wood or charcoal and smelt two copper ore.",
      copperGear: "Upgrade either gear workshop to Tier 2 and shape any copper item.",
      firstTin:
        "Upgrade the furnace. Find tin in eastern Willowfen and smelt it.",
      firstBronze:
        "Combine nine copper ingots and one tin ingot in an alloy furnace.",
      bronzeSaw: "Fit a bronze saw to a Trestle Bench for twice the planks per log.",
      bronzeGear: "Upgrade either gear workshop to Tier 3 and finish any bronze item.",
    },
  ),
  chapter(
    "Keep the fires burning",
    "kiln",
    "Fuel and skilled hands keep the workshops running while you travel.",
    {
      flint: "Invite Flint from Willowfen, then assign him in Town.",
      kiln: "Build a charcoal kiln to conserve wood.",
      firstCoal: "Carbonize four wood for two charcoal.",
    },
  ),
];
export function chapterFor(id: QuestId) {
  return chapters.find((c) => c.ids.includes(id))!;
}
