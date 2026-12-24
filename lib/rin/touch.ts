/**
 * Touching Rin on screen: where he touched her, how she reacts at once (no AI call), and what her next
 * reply is told about it. A tap and a brush in the same place mean different things.
 */
import type { PoseId } from "./scene";

type BodyZone = "head" | "cheek" | "chest" | "hand" | "stomach" | "waist" | "leg";
export type TouchZone = BodyZone | "ribbon";
export type TouchKind = "tap" | "brush";
export type TouchId = `${TouchKind}-${BodyZone}` | "tap-ribbon";

/** `told` finishes the sentence "He …" for her next reply. */
type Reaction = { face: string; pose?: PoseId; told: string; lines: string[] };

export const TOUCH_REACTIONS: Record<TouchId, Reaction> = {
  "brush-head": { face: "happy", told: "stroked your hair, petting you; you loved it", lines: ["Mm… don't stop. I didn't say you could stop.", "You're petting me like a cat, you know. …Keep going.", "That's not fair. I can't stay grumpy when you do that."] },
  "brush-cheek": { face: "happy", told: "brushed your cheek playfully", lines: ["Hehe, that tickles. Your hand is warm.", "What, is there something on my face? …No? Then why— oh.", "If you keep doing that I'm going to lean into it."] },
  "brush-chest": { face: "flustered", told: "brushed his hand over your chest to tease you; you got flustered", lines: ["Y-you did that on purpose, didn't you?", "H-hey… you can't just tease me like that and look so calm.", "My heart is going crazy. You can feel it, can't you?"] },
  "brush-hand": { face: "worried", pose: "hands", told: "kept rubbing your hand and arm while you felt uneasy; you wanted a safe, quiet moment with him, so be honest about it and let him be gentle", lines: ["C-can we stay still for a second? Just… hold it. Please.", "Sorry. I got a little uneasy. Come closer, but slowly?", "Not like that… I just want to feel safe with you for a minute."] },
  "brush-stomach": { face: "teasing", told: "tickled your stomach, playing with you", lines: ["Ahaha— no, no, not there, I'm ticklish!", "Stop, stop! I'll get you back for this, I swear.", "You're having way too much fun with this."] },
  "brush-waist": { face: "flustered-teasing", told: "ran his hand slowly along your waist, teasing you hard; it worked", lines: ["…You know exactly what that does to me.", "K-keep going like that and I won't be able to talk properly.", "Slow like that is cheating. …I didn't say stop."] },
  "brush-leg": { face: "teasing", told: "ran his fingers along your leg, playing around", lines: ["Hey! Eyes up here, please. …Hands too, maybe.", "Hehe, cold fingers! Warm them up first.", "You're lucky I like you."] },
  "tap-head": { face: "happy", told: "rested his hand on your head", lines: ["…What's this for? I didn't even do anything today.", "Leave it there a little longer.", "Heavy. …Nice, though."] },
  "tap-cheek": { face: "teasing", told: "poked your cheek", lines: ["Did you just poke me?", "Boop yourself. Honestly.", "Do that again and I'll bite. Maybe."] },
  "tap-chest": { face: "flustered", pose: "cheeks", told: "suddenly put his hand on your chest; you were startled and very flustered", lines: ["H-HEY! At least warn me first!", "W-wha— you… your hand… !", "You're so bold today. I'm… I'm not mad. Just— give me a second."] },
  "tap-hand": { face: "embarrassed", told: "took your hand and held it", lines: ["…Oh. Okay. We're holding hands now.", "Your hand's bigger than mine. I always forget that.", "Don't let go first, alright?"] },
  "tap-stomach": { face: "embarrassed", told: "put his hand on your waist and drew you a little closer", lines: ["Ah… hi. You're very close all of a sudden.", "If you wanted me closer you could just say so.", "Your hand fits there. That's annoying."] },
  "tap-waist": { face: "flustered-teasing", told: "touched you somewhere very private; you caught his hand, blushing, wanting him to ask you properly", lines: ["W-wait— that's… you have to ask me nicely first.", "*catches your hand* …Bold. Look at me when you do that.", "N-not without a kiss first."] },
  // Her lines here are said in order, one per moment of the pull (see RIBBON_MS).
  "tap-ribbon": { face: "happy", told: "pulled the end of your gift ribbon to open his present: it spun you around, you hid your face, showed him the gift tag you wrote yourself (\"To: you\") and opened your arms for a hug; you are still wearing the gift wrap", lines: ["H-Hey! You're really pulling it?!", "…Don't look at me like that.", "It says 'To: you'. …I wrote it myself.", "M-Merry Christmas. Now come here."] },
  "tap-leg": { face: "embarrassed", told: "slowly brushed his hand along your thigh", lines: ["…You're going slow on purpose.", "Mm. I'm pretending not to notice, just so you know.", "Goosebumps. See what you did?"] },
};

/** How long each of her ribbon lines stays: the pull and spin, hiding her face, the gift tag, open arms. */
export const RIBBON_MS = [2700, 1800, 2400, 5000];

/** The ribbon ends of her gift wrap; `offering` is the picture where she holds one out to him. */
export function onRibbon(u: number, v: number, offering: boolean): boolean {
  if (offering) return u > 0.18 && u < 0.72 && v > 0.22 && v < 0.47;
  return (Math.abs(u - 0.52) < 0.07 && v > 0.27 && v < 0.39) || (u > 0.56 && u < 0.67 && v > 0.42 && v < 0.58);
}

export const isTouchId = (value: unknown): value is TouchId => typeof value === "string" && Object.hasOwn(TOUCH_REACTIONS, value);

/**
 * Which part of her a point falls on; u and v run 0–1 across her sprite frame.
 * shortcut: one body map for every picture, so hands only match at her sides or together at her chest; add boxes per sprite if that feels off.
 */
export function zoneAt(u: number, v: number, handsUp = false): TouchZone | null {
  const side = Math.abs(u - 0.5);
  if (v < 0.005 || v > 0.96) return null;
  if (handsUp && side < 0.09 && v > 0.18 && v < 0.27) return "hand";
  if (v < 0.105) return side < 0.2 ? "head" : null;
  if (v < 0.2) return side < 0.09 ? "cheek" : side < 0.18 ? "head" : null;
  if (v < 0.33) return side < 0.14 ? "chest" : side < 0.28 ? "hand" : null;
  if (v < 0.42) return side < 0.12 ? "stomach" : side < 0.28 ? "hand" : null;
  if (v < 0.51) return side < 0.15 ? "waist" : side < 0.3 ? "hand" : null;
  return side < 0.17 ? "leg" : side < 0.3 && v < 0.57 ? "hand" : null;
}
