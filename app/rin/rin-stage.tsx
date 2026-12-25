'use client';

/* eslint-disable @next/next/no-img-element -- layered, pre-optimised sprites need plain <img> stacking */

import { useEffect, useRef, useState } from "react";
import { onRibbon, RIBBON_MS, zoneAt, type TouchKind, type TouchZone } from "@/lib/rin/touch";
import { isNightAt, outfitArt, type OutfitArt, type PoseId, type RoomId } from "@/lib/rin/scene";

/**
 * Azur Lane-style character stage: a still room (day/night crossfade, softly
 * blurred) with Rin as a separate cut-out sprite on top. Only Rin moves:
 * gentle breathing while idle, a subtle shift when she speaks, a light motion
 * for each feeling, and a full pose image for strong moments.
 */

export type TimeMode = "auto" | "day" | "night";

type FaceArt = "neutral" | "happy" | "happy-2" | "thinking" | "thinking-2" | "angry" | "depressed" | "embarrassed" | "flustered" | "flustered-teasing" | "frustrated" | "sad" | "sleepy" | "teasing-1" | "teasing-2" | "teasing-3" | "tired" | "unintended-teasing" | "worried" | "teasing";

/** Faces that exist for each outfit. Add a face here once its /rin/sprite/<outfit>-<face>.webp exists. */
const AVAILABLE_FACES: Record<OutfitArt, FaceArt[]> = {
  casual: ["neutral", "happy", "happy-2", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  casualloose: ["neutral", "teasing-1", "embarrassed", "flustered-teasing"],
  casualoff: ["neutral", "teasing-1", "embarrassed", "flustered-teasing"],
  hoodie: ["neutral", "happy", "thinking", "angry", "depressed", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing"],
  shirt: ["neutral", "happy", "thinking", "angry", "depressed", "frustrated", "sad", "sleepy", "teasing", "teasing-2", "teasing-3", "tired", "flustered-teasing", "unintended-teasing"],
  afterdark: ["neutral", "happy", "happy-2", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  afterdarkoff: ["neutral", "happy", "thinking", "embarrassed", "flustered", "flustered-teasing", "frustrated", "teasing-1", "teasing-2", "teasing-3"],
  pajamasopen: ["neutral", "teasing-1", "embarrassed", "flustered-teasing"],
  shower: ["neutral", "teasing-1", "embarrassed", "flustered-teasing"],
  apron: ["neutral", "happy", "happy-2", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  maid: ["neutral", "happy", "happy-2", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  bartender: ["neutral", "happy", "happy-2", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  towel: ["neutral", "happy", "happy-2", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  pajamas: ["neutral", "happy", "happy-2", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  santa: ["neutral", "happy", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  giftwrap: ["neutral", "happy", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  reindeer: ["neutral", "happy", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  denim: ["neutral", "happy", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  tee: ["neutral", "happy", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  sundress: ["neutral", "happy", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  bikini: ["neutral", "happy", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
  wetshirt: ["neutral", "happy", "thinking", "angry", "depressed", "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried"],
};

/** Strong-moment poses that exist for each outfit: /rin/sprite/<outfit>-pose-<pose>.webp */
const AVAILABLE_POSES: Record<OutfitArt, PoseId[]> = {
  casual: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  casualloose: ["seduce-1"],
  casualoff: ["seduce-1"],
  hoodie: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  shirt: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  afterdark: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  afterdarkoff: ["seduce-1", "seduce-2", "seduce-3", "pillow", "hungry", "control", "kneel", "plead"],
  pajamas: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3", "pillow", "mug", "blanket", "yawn"],
  pajamasopen: ["seduce-1"],
  shower: ["seduce-1"],
  apron: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  maid: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  bartender: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3", "shake", "stir", "pour", "serve"],
  towel: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  santa: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  giftwrap: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  reindeer: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  denim: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  tee: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  sundress: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  bikini: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3"],
  wetshirt: ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2"],
};

/** Changing clothes: sprites played when she takes this outfit off, and when she puts it on. */
const costume = (o: OutfitArt) => ({
  off: [1, 2, 3, 4].map((n) => `${o}-pose-off-${n}`),
  on: [...[1, 2, 3, 4].map((n) => `${o}-pose-on-${n}`), `${o}-pose-change-on-2`],
});
const STRAPS = ["step-1", "strap-1", "step-3", "step-4", "step-5", "strap-2"].map((f) => `denim-pose-${f}`);
const SKIRT = ["skirt-1", "skirt-2", "skirt-3", "skirt-4"].map((f) => `tee-pose-${f}`);
const SHIRT = ["shirt-1", "shirt-2", "shirt-3", "shirt-4"].map((f) => `tee-pose-${f}`);
const SHIRT_ON = ["wear-1", "wear-2", "wear-3", "wear-4", "shirt-on-1", "shirt-on-2"].map((f) => `tee-pose-${f}`);
const DENIM_ON = ["wear-1", "wear-2", "wear-3", "wear-4", "on-1", "on-2"].map((f) => `denim-pose-${f}`);
const CHANGE_FRAMES: Partial<Record<OutfitArt, { off: string[]; on: string[] }>> = {
  casual: {
    off: ["undo-1", "undo-2", "undo-3", "undo-4", "undo-5", "undo-6", "undo-7", "undo-8"].map((f) => `casual-pose-${f}`),
    on: ["wear-1", "wear-2", "wear-3", "wear-4", "wear-5", "wear-6", "wear-7", "done"].map((f) => `casual-pose-${f}`),
  },
  apron: {
    off: ["undo-1", "undo-2", "undo-3", "undo-4"].map((f) => `apron-pose-${f}`),
    on: ["wear-1", "wear-2", "wear-3", "done"].map((f) => `apron-pose-${f}`),
  },
  bartender: {
    off: ["undo-1", "undo-2", "undo-3", "undo-4", "undo-5", "undo-6", "undo-7", "undo-8"].map((f) => `bartender-pose-${f}`),
    on: ["wear-1", "wear-2", "wear-3", "wear-4", "wear-5", "wear-6", "wear-7", "done"].map((f) => `bartender-pose-${f}`),
  },
  maid: {
    off: ["undo-1", "undo-2", "undo-3", "undo-4"].map((f) => `maid-pose-${f}`),
    on: ["wear-1", "wear-2", "wear-3", "done"].map((f) => `maid-pose-${f}`),
  },
  towel: {
    off: ["undo-1", "undo-2", "undo-3", "undo-4"].map((f) => `towel-pose-${f}`),
    on: ["wear-1", "wear-2", "wear-3", "done"].map((f) => `towel-pose-${f}`),
  },
  pajamas: {
    off: ["undo-1", "undo-2", "undo-3", "undo-4", "undo-5", "undo-6", "undo-7", "undo-8"].map((f) => `pajamas-pose-${f}`),
    on: ["wear-1", "wear-2", "wear-3", "wear-4", "wear-5", "wear-6", "wear-7", "wear-8", "wear-9", "done"].map((f) => `pajamas-pose-${f}`),
  },
  afterdark: {
    off: ["undo-1", "undo-2", "undo-3", "undo-4"].map((f) => `afterdark-pose-${f}`),
    on: ["wear-1", "wear-2", "wear-3", "done"].map((f) => `afterdark-pose-${f}`),
  },
  // The hoodie is already off, so only the stockings are left.
  afterdarkoff: { off: ["afterdark-pose-undo-3", "afterdark-pose-undo-4"], on: ["afterdark-pose-wear-1", "afterdark-pose-wear-2", "afterdark-pose-wear-3"] },
  santa: {
    off: ["hat-off", "sweater-1", "sweater-2", "sweater-3", "skirt-1", "skirt-2", "skirt-3", "skirt-4"].map((f) => `santa-pose-${f}`),
    on: ["wear-skirt-1", "wear-skirt-2", "wear-skirt-3", "wear-skirt-4", "wear-sweater-1", "wear-sweater-2", "wear-sweater-3", "wear-sweater-4", "hat-on-1", "hat-on-2"].map((f) => `santa-pose-${f}`),
  },
  giftwrap: costume("giftwrap"),
  reindeer: costume("reindeer"),
  sundress: {
    off: ["dress-1", "dress-2", "dress-3", "dress-4", "dress-5", "dress-6"].map((f) => `sundress-pose-${f}`),
    on: ["wear-1", "wear-2", "wear-3", "wear-4", "wear-5", "wear-6", "dress-on-1", "dress-on-2"].map((f) => `sundress-pose-${f}`),
  },
  // She wears the bikini under the next outfit, so only the wrap skirt comes off.
  bikini: { off: ["bikini-pose-wrap-1", "bikini-pose-wrap-2"], on: ["bikini-pose-tie-1", "bikini-pose-tie-2", "bikini-pose-tie-3", "bikini-pose-tie-4"] },
  // She turns her back before the shirt goes up.
  wetshirt: {
    off: ["off-1", "off-2", "off-3", "off-4", "off-5", "off-6"].map((f) => `wetshirt-pose-${f}`),
    on: ["wear-1", "wear-2", "wear-3", "wear-4", "wear-5", "wear-6", "done"].map((f) => `wetshirt-pose-${f}`),
  },
  tee: { off: SHIRT, on: SHIRT_ON },
  // To or from any other outfit the pinafore and the shirt both change, so only the key moments play.
  denim: {
    off: [STRAPS[1], STRAPS[3], STRAPS[5], SKIRT[0], SHIRT[1], SHIRT[3]],
    on: [SHIRT_ON[1], SHIRT_ON[2], ...DENIM_ON],
  },
};

/** The sprites to play for a change. The pinafore goes over the T-shirt, so between those two only the pinafore moves. */
const PULL = ["pull-1", "pull-2", "pull-3", "pull-4", "pull-5", "pull-done"].map((f) => `giftwrap-pose-${f}`);
const PULL_MS = [700, 900, 1100, ...RIBBON_MS.slice(1)];
/** She holds the end of her ribbon out to him. */
const OFFER = "santa-pose-gift-done";
export function changeFrames(from: OutfitArt, to: OutfitArt): string[] {
  // Same outfit: he pulled the ribbon she offered.
  if (from === "giftwrap" && to === "giftwrap") return PULL;
  if (from === "denim" && to === "tee") return [...STRAPS, ...SKIRT];
  // The bikini is already on under the sundress.
  if (from === "sundress" && to === "bikini") return [...CHANGE_FRAMES.sundress!.off, ...CHANGE_FRAMES.bikini!.on.slice(1)];
  if (from === "tee" && to === "denim") return DENIM_ON;
  // His present was under the sweater all along.
  if (from === "santa" && to === "giftwrap") return ["gift-1", "gift-2", "gift-3", "gift-done"].map((f) => `santa-pose-${f}`);
  // Only the hoodie comes off or goes back on.
  if (from === "afterdark" && to === "afterdarkoff") return CHANGE_FRAMES.afterdark!.off.slice(0, 2);
  if (from === "afterdarkoff" && to === "afterdark") return CHANGE_FRAMES.afterdark!.on.slice(-1);
  return [...(CHANGE_FRAMES[from]?.off ?? []), ...(CHANGE_FRAMES[to]?.on ?? [])];
}
/** She takes her time. Outfits with only two frames, and the last look when she is done, hold longer. */
const frameMs = (key: string) => PULL_MS[PULL.indexOf(key)] ?? (key.includes("-pose-change-") || (key.endsWith("-on-2") && !/^(giftwrap|reindeer)-/.test(key)) || key.endsWith("-done") || key.endsWith("-off-6") ? 1000 : 650);

/** Every face and pose of one outfit; only the outfit she wears is loaded. */
const outfitSprites = (outfit: OutfitArt) => [
  ...AVAILABLE_FACES[outfit].map((face) => `${outfit}-${face}`),
  ...AVAILABLE_POSES[outfit].map((pose) => `${outfit}-pose-${pose}`),
  ...(outfit === "giftwrap" ? [OFFER, ...PULL] : []),
];
/** Pictures that were uploaded as .png instead of .webp. */
const pngSprites = new Set<string>();
const spriteUrl = (key: string) => `/rin/sprite/${key}.${pngSprites.has(key) ? "png" : "webp"}`;
/** Resolves to whether the sprite can be shown; a slow picture counts as there, and never blocks the change for long. */
function loadSprite(key: string, priority: "high" | "low" = "high"): Promise<boolean> {
  const works = (type: "webp" | "png") => {
    const image = new Image();
    image.fetchPriority = priority;
    image.src = `/rin/sprite/${key}.${type}`;
    return new Promise<boolean>((done) => { image.onload = () => done(true); image.onerror = () => done(false); });
  };
  const found = works("webp").then(async (webp) => {
    if (webp) return true;
    const png = await works("png");
    if (png) pngSprites.add(key);
    return png;
  });
  return Promise.race([found, new Promise<boolean>((done) => setTimeout(() => done(true), 8000))]);
}
/** Downloads and unpacks the sprite, so it can be drawn at once. Only for the one about to be shown: a whole outfit is too much for a phone. */
async function readySprite(key: string) {
  await loadSprite(key);
  const image = new Image();
  image.src = spriteUrl(key);
  await image.decode().catch(() => {});
}
/** A room whose picture is not uploaded yet shows the bedroom instead of a black screen. */
function showBedroom(image: HTMLImageElement, time: "day" | "night") {
  if (!image.src.includes("/bedroom-")) image.src = `/rin/rooms/bedroom-${time}.webp`;
}
const loadRoom = (key: string) => {
  const image = new Image();
  image.src = `/rin/rooms/${key}.webp`;
  return image.decode().catch(() => {});
};
/** The picture to show and the one fading out under it: a new one replaces the old only once it is loaded, so there is never a gap. */
function useShown(key: string, load: (key: string) => Promise<unknown>) {
  const [look, setLook] = useState<{ now: string; was: string | null }>({ now: key, was: null });
  useEffect(() => {
    let stopped = false;
    load(key).then(() => { if (!stopped) setLook((l) => (l.now === key ? l : { now: key, was: l.now })); });
    return () => { stopped = true; };
  }, [key, load]);
  // Always in the same order, so the fade is not restarted by moving the pictures around.
  return { now: look.now, all: [look.now, look.was].filter((k): k is string => Boolean(k)).sort() };
}
/** Horizontal focus per room, so the open floor sits behind Rin. */
const ROOM_FOCUS: Record<RoomId, string> = { kitchen: "44% 50%", bedroom: "47% 50%", bath: "50% 50%", living: "50% 50%", bar: "50% 50%", beach: "50% 50%", cafe: "60% 50%" };

/** Outfits that have artwork. Everything else falls back to the closest one. */
export const SUPPORTED_OUTFITS = [
  { id: "casual", label: "Casual" },
  { id: "casualloose", label: "Casual · sweater loose" },
  { id: "casualoff", label: "Casual · camisole" },
  { id: "apron", label: "Apron" },
  { id: "towel", label: "Towel" },
  { id: "shower", label: "Shower (bikini)" },
  { id: "bartender", label: "Bartender" },
  { id: "maid", label: "Maid" },
  { id: "afterdark", label: "After Dark" },
  { id: "afterdarkoff", label: "Natural" },
  { id: "pajamas", label: "Pajamas" },
  { id: "pajamasopen", label: "Pajamas · unbuttoned" },
  { id: "denim", label: "Going out (denim pinafore)" },
  { id: "tee", label: "T-shirt & shorts" },
  { id: "sundress", label: "Summer (sundress)" },
  { id: "bikini", label: "Beach (lemon bikini)" },
  { id: "wetshirt", label: "Wet shirt" },
  { id: "santa", label: "Christmas (cozy knit)" },
  { id: "giftwrap", label: "Christmas (gift wrap)" },
  { id: "reindeer", label: "Christmas (reindeer)" },
] as const;

/** Expressions that have artwork (casual outfit). */
export const SUPPORTED_EXPRESSIONS = [
  { id: "neutral", label: "Neutral" },
  { id: "happy", label: "Happy" },
  { id: "thinking", label: "Thinking" },
  { id: "angry", label: "Angry" },
  { id: "depressed", label: "Depressed" },
  { id: "embarrassed", label: "Embarrassed" },
  { id: "flustered-teasing", label: "Flustered teasing" },
  { id: "frustrated", label: "Frustrated" },
  { id: "sad", label: "Sad" },
  { id: "sleepy", label: "Sleepy" },
  { id: "teasing-1", label: "Teasing 1" },
  { id: "teasing-2", label: "Teasing 2" },
  { id: "teasing-3", label: "Teasing 3" },
  { id: "tired", label: "Tired" },
  { id: "unintended-teasing", label: "Unintended teasing" },
  { id: "worried", label: "Worried" },
] as const;

/** Poses, offered in the same menu as faces. Picking one holds it until changed. */
export const SUPPORTED_POSES = [
  { id: "chin", label: "Thinking hard" },
  { id: "cheer", label: "Excited" },
  { id: "cheeks", label: "Flustered" },
  { id: "hands", label: "Worried" },
  { id: "wave", label: "Waving" },
  { id: "seduce-1", label: "Seduce 1" },
  { id: "seduce-2", label: "Seduce 2" },
  { id: "seduce-3", label: "Seduce 3" },
  { id: "shake", label: "Shake (bartender)" },
  { id: "stir", label: "Stir (bartender)" },
  { id: "pour", label: "Pour (bartender)" },
  { id: "serve", label: "Serve (bartender)" },
  { id: "pillow", label: "Pillow hug (pajamas, Natural)" },
  { id: "mug", label: "Warm mug (pajamas)" },
  { id: "blanket", label: "Blanket (pajamas)" },
  { id: "yawn", label: "Yawn (pajamas)" },
  { id: "hungry", label: "Hungry (Natural)" },
  { id: "control", label: "In control (Natural)" },
  { id: "kneel", label: "Come here (Natural)" },
  { id: "plead", label: "Please (Natural)" },
] as const;

function expressionArt(expression: string): FaceArt {
  if (["smile", "curious", "surprised"].includes(expression)) return "happy";
  if (expression === "concerned") return "worried";
  if (expression === "annoyed") return "frustrated";
  if (expression === "teasing") return "teasing-1";
  const ALL_FACES: string[] = [
    "neutral", "happy", "happy-2", "thinking", "thinking-2", "angry", "depressed",
    "embarrassed", "flustered", "flustered-teasing", "frustrated", "sad", "sleepy",
    "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried",
  ];
  return ALL_FACES.includes(expression) ? expression as FaceArt : "neutral";
}

/** Each pose belongs to a feeling; without pose art, that feeling's light motion is used, stronger. */
const POSE_FEELING: Record<PoseId, string> = {
  chin: "thinking",
  cheer: "happy",
  cheeks: "embarrassed",
  hands: "concerned",
  wave: "smile",
  "seduce-1": "flustered-teasing",
  "seduce-2": "flustered-teasing",
  "seduce-3": "flustered-teasing",
  shake: "happy",
  stir: "thinking",
  pour: "thinking",
  serve: "smile",
  pillow: "happy",
  mug: "smile",
  blanket: "sleepy",
  yawn: "sleepy",
  hungry: "flustered-teasing",
  control: "flustered-teasing",
  kneel: "flustered-teasing",
  plead: "flustered-teasing",
};

/** Light, code-only motion per feeling (works for every outfit, no extra art). */
const LIGHT_MOTION: Record<string, { transform: string; hop?: number }> = {
  thinking: { transform: "rotate(-1.8deg)" },
  curious: { transform: "rotate(2deg)" },
  concerned: { transform: "translateY(-0.6%) scale(1.015)" },
  embarrassed: { transform: "rotate(1.4deg) translateY(0.7%)" },
  happy: { transform: "none", hop: 0.5 },
  surprised: { transform: "translateY(-0.4%)", hop: 0.9 },
  annoyed: { transform: "rotate(-1deg)" },
  sleepy: { transform: "rotate(1.2deg) translateY(0.9%)" },
  "flustered-teasing": { transform: "rotate(1.4deg) translateY(0.7%)" },
  flustered: { transform: "rotate(1.4deg) translateY(0.7%)" },
};

/** Picks the sprite to show, and whether the wanted face is missing for this outfit. */
export function spriteFor(outfit: string, expression: string, pose?: PoseId | null) {
  const o = outfitArt(outfit);
  if (pose && AVAILABLE_POSES[o].includes(pose)) {
    return { key: `${o}-pose-${pose}`, missingThinking: false, poseArt: true };
  }
  const feeling = pose ? POSE_FEELING[pose] : expression;
  const wanted = expressionArt(feeling);
  const outfitFallbacks: Partial<Record<FaceArt, FaceArt>> = o === "casualloose" || o === "casualoff" || o === "afterdarkoff" || o === "pajamasopen" || o === "shower"
    ? { "teasing-2": "teasing-1", "teasing-3": "teasing-1", teasing: "teasing-1", "unintended-teasing": "flustered-teasing", happy: "teasing-1", "happy-2": "teasing-1" }
    : o === "shirt"
      ? { "teasing-1": "teasing", worried: "sad", embarrassed: "flustered-teasing" }
      : o === "hoodie"
        ? { worried: "sad", embarrassed: "flustered-teasing" }
        : {};
  // Follow the fallback chain (e.g. flustered → embarrassed → flustered-teasing) until a face exists.
  const fallbacks: Partial<Record<FaceArt, FaceArt>> = { flustered: "embarrassed", "happy-2": "happy", "thinking-2": "thinking", ...outfitFallbacks };
  const candidates: FaceArt[] = [];
  for (let f: FaceArt | undefined = wanted; f && candidates.length < 4; f = fallbacks[f]) candidates.push(f);
  candidates.push("neutral");
  const face = candidates.find((candidate) => AVAILABLE_FACES[o].includes(candidate)) ?? "neutral";
  return { key: `${o}-${face}`, missingThinking: wanted === "thinking" && face !== "thinking", poseArt: false };
}

/** Doubles a light-motion transform for strong moments that have no pose art yet. */
function amplify(transform: string) {
  return transform.replace(/(-?\d*\.?\d+)(deg|%)/g, (_, n: string, unit: string) => `${(parseFloat(n) * 1.8).toFixed(2)}${unit}`);
}

const isNightNow = () => isNightAt();

export default function RinStage({
  room = "kitchen",
  outfit,
  expression,
  pose = null,
  hopSignal,
  timeMode,
  speaking = false,
  listening = false,
  onTouch,
}: {
  room?: RoomId;
  outfit: string;
  expression: string;
  /** A strong moment (hand on chin, wave, …). Shown briefly; the page clears it. */
  pose?: PoseId | null;
  /** Increment `id` to make Rin hop; `strength` 0–1 scales the jump. */
  hopSignal: { id: number; strength: number };
  timeMode: TimeMode;
  /** True while Rin is delivering a text reply; only the character layer moves. */
  speaking?: boolean;
  /** True while the user is typing: a slight, attentive head tilt. */
  listening?: boolean;
  /** He tapped her, or brushed his finger over her. */
  /** Returns false when she cannot react right now. */
  onTouch?: (zone: TouchZone, kind: TouchKind) => boolean;
}) {
  const hopRef = useRef<HTMLDivElement>(null);
  const [autoNight, setAutoNight] = useState(() => isNightNow());
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setAutoNight(isNightNow()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const hop = (strength: number) => {
    if (reducedMotion || !hopRef.current) return;
    const h = -14 * Math.max(0.3, Math.min(1, strength));
    hopRef.current.animate(
      [
        { transform: "translateY(0) scale(1, 1)" },
        { transform: "translateY(0) scale(1.012, 0.988)", offset: 0.12 },
        { transform: `translateY(${h}px) scale(0.994, 1.008)`, offset: 0.45 },
        { transform: "translateY(0) scale(1.01, 0.99)", offset: 0.8 },
        { transform: "translateY(0) scale(1, 1)" },
      ],
      { duration: 460, easing: "cubic-bezier(.3,.7,.4,1)" },
    );
  };
  const hopRefFn = useRef(hop);
  useEffect(() => {
    hopRefFn.current = hop;
  });

  useEffect(() => {
    if (hopSignal.id) hopRefFn.current(hopSignal.strength);
  }, [hopSignal]);

  const feeling = pose ? POSE_FEELING[pose] : expression;
  const motion = LIGHT_MOTION[feeling];

  // Reserve jumps for excitement and surprise.
  useEffect(() => {
    if (motion?.hop && (!pose || pose === "cheer")) hopRefFn.current(motion.hop);
  }, [feeling, pose, motion?.hop]);

  const sprite = spriteFor(outfit, expression, pose);
  // When the outfit changes she stays as she was until the pictures are loaded, then the old outfit's
  // taking-off frames play, then the new one's putting-on frames.
  const art = outfitArt(outfit);
  const [shown, setShown] = useState(art);
  const [change, setChange] = useState<{ from: OutfitArt; to: OutfitArt; hold: string; target: string } | null>(null);
  const [frame, setFrame] = useState<string | null>(null);
  const [offering, setOffering] = useState(false);
  const nowRef = useRef("");
  if (shown !== art) {
    setShown(art);
    setOffering(false);
    setFrame(null);
    setChange({ from: shown, to: art, hold: frame ?? spriteFor(shown, expression, pose).key, target: sprite.key });
  }
  useEffect(() => {
    if (!change) return;
    const { from, to, target } = change;
    // The sweater-loose and open-pajama stages have no changing frames: the clothes just slip.
    const slips = [from, to].some((o) => o === "casualloose" || o === "pajamasopen");
    const frames = reducedMotion || slips ? [] : changeFrames(from, to);
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const wait = (ms: number) => new Promise<void>((done) => { timer = setTimeout(done, ms); });
    // All start loading now, but each plays as soon as it is there. One that does not exist is skipped.
    const loads = frames.map((key) => loadSprite(key));
    const reveal = loadSprite(target);
    (async () => {
      for (const [i, key] of frames.entries()) {
        const there = await loads[i];
        if (stopped) return;
        if (!there) continue;
        setFrame(key);
        // Her time in this picture starts when it is really on screen, not when it is downloaded.
        for (let waited = 0; nowRef.current !== key && waited < 5000 && !stopped; waited += 30) await wait(30);
        await wait(frameMs(key));
        if (stopped) return;
      }
      await reveal;
      if (stopped) return;
      setChange(null);
      setFrame(null);
      setOffering(to === "giftwrap" && from !== to);
    })();
    return () => { stopped = true; clearTimeout(timer); };
  }, [change, reducedMotion]);

  useEffect(() => {
    if (!offering) return;
    const timer = setTimeout(() => setOffering(false), 20_000);
    return () => clearTimeout(timer);
  }, [offering]);

  const night = timeMode === "night" || (timeMode === "auto" && autoNight);
  const changeFrame = change ? frame ?? change.hold : offering ? OFFER : null;
  const active = changeFrame ?? sprite.key;
  const look = useShown(active, readySprite);
  useEffect(() => { nowRef.current = look.now; }, [look.now]);
  const place = useShown(`${room}-${night ? "night" : "day"}`, loadRoom);
  // Once she is dressed, the rest of this outfit loads quietly, one by one.
  useEffect(() => {
    if (change) return;
    let stopped = false;
    const timer = setTimeout(async () => {
      for (const key of outfitSprites(art)) {
        if (stopped) return;
        await loadSprite(key, "low");
      }
    }, 1500);
    return () => { stopped = true; clearTimeout(timer); };
  }, [art, change]);

  const strokeRef = useRef<{ x: number; y: number; at: number; length: number; zones: TouchZone[]; brushedAt: number } | null>(null);
  const zoneUnder = (event: React.PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    return zoneAt((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height, pose === "hands" || pose === "cheer");
  };
  const startStroke = (event: React.PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (art === "giftwrap" && !change && event.isPrimary && onRibbon((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height, offering)) {
      if (onTouch?.("ribbon", "tap")) {
        setOffering(false);
        setChange({ from: art, to: art, hold: active, target: sprite.key });
      }
      return;
    }
    const zone = zoneUnder(event);
    // Not while she is changing: the body map does not fit those pictures.
    if (!zone || change || !event.isPrimary) return;
    strokeRef.current = { x: event.clientX, y: event.clientY, at: performance.now(), length: 0, zones: [zone], brushedAt: 0 };
  };
  const moveStroke = (event: React.PointerEvent) => {
    const stroke = strokeRef.current;
    if (!stroke || change) return;
    stroke.length += Math.hypot(event.clientX - stroke.x, event.clientY - stroke.y);
    stroke.x = event.clientX;
    stroke.y = event.clientY;
    const zone = zoneUnder(event);
    if (zone) stroke.zones.push(zone);
    if (stroke.length < 90 || (stroke.brushedAt && performance.now() - stroke.brushedAt < 3500)) return;
    // The part he spent most of this stroke on.
    const most = stroke.zones.reduce((best, z) => (stroke.zones.filter((o) => o === z).length > stroke.zones.filter((o) => o === best).length ? z : best));
    onTouch?.(most, "brush");
    Object.assign(stroke, { length: 0, zones: [most], brushedAt: performance.now() });
  };
  const endStroke = () => {
    const stroke = strokeRef.current;
    strokeRef.current = null;
    if (stroke && !stroke.brushedAt && stroke.length < 14 && performance.now() - stroke.at < 600) onTouch?.(stroke.zones[0], "tap");
  };
  const missingThinking = !changeFrame && sprite.missingThinking;
  const poseArt = Boolean(changeFrame) || sprite.poseArt;
  const lightTransform = reducedMotion || poseArt ? "none"
    : motion ? (pose ? amplify(motion.transform) : motion.transform)
    : listening ? "rotate(1deg) translateY(0.3%)" : "none";

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#140c08]" data-room={room} data-time={night ? "night" : "day"} data-sprite={look.now} data-pose={pose ?? ""}>
      {/* Room: never moves. Slight blur + dim so Rin reads as the subject. */}
      <div className="absolute inset-0 isolate">
        {place.all.map((key) => {
          const [id, time] = key.split("-") as [RoomId, "day" | "night"];
          return (
          <img
            key={key}
            src={`/rin/rooms/${key}.webp`}
            // The ref catches a picture that failed before the page was ready to notice.
            ref={(image) => { if (image?.complete && !image.naturalWidth) showBedroom(image, time); }}
            onError={(event) => showBedroom(event.currentTarget, time)}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="absolute inset-0 h-full w-full scale-[1.04] select-none object-cover transition-opacity duration-[1200ms] ease-in-out"
            style={{
              opacity: key === place.now ? 1 : 0,
              zIndex: key === place.now ? 0 : 1,
              objectPosition: ROOM_FOCUS[id],
              filter: `blur(2.5px) brightness(${time === "night" ? 0.82 : 0.9})`,
            }}
          />
          );
        })}
      </div>

      {/* Rin */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[-5%] top-[4%] flex justify-center">
        <div
          ref={hopRef}
          className="pointer-events-auto relative h-full origin-bottom touch-none"
          style={{ aspectRatio: "633 / 1024" }}
          onContextMenu={(event) => event.preventDefault()}
          onPointerDown={startStroke}
          onPointerMove={moveStroke}
          onPointerUp={endStroke}
          onPointerCancel={() => { strokeRef.current = null; }}
        >
          <div className="absolute inset-0 origin-bottom transition-transform duration-500 ease-out" style={{ transform: lightTransform }}>
            <div className={`absolute inset-0 origin-bottom ${speaking && !poseArt && !motion?.hop && !/concerned|worried|sad|depressed|tired|sleepy/.test(feeling) ? "rin-speaking" : ""}`}>
              <div className="rin-breathe absolute inset-0 isolate origin-bottom">
              {look.all.map((key) => (
                <img
                  key={key}
                  src={spriteUrl(key)}
                  decoding="sync"
                  alt={key === look.now ? "Rin, with long dark hair, a white streak in her bangs and round gold glasses" : ""}
                  aria-hidden={key === look.now ? undefined : true}
                  draggable={false}
                  className="absolute inset-0 h-full w-full select-none object-contain object-bottom transition-[opacity,filter] duration-200 ease-out"
                  style={{
                    opacity: key === look.now ? 1 : 0,
                    zIndex: key === look.now ? 0 : 1,
                    filter: night
                      ? "brightness(0.8) sepia(0.32) saturate(1.12) hue-rotate(-6deg) drop-shadow(0 18px 30px rgba(0,0,0,0.35))"
                      : "brightness(1) sepia(0.08) saturate(1.04) drop-shadow(0 18px 30px rgba(0,0,0,0.22))",
                    maskImage: "linear-gradient(to top, transparent 0%, black 9%)",
                    WebkitMaskImage: "linear-gradient(to top, transparent 0%, black 9%)",
                  }}
                />
              ))}
              </div>
            </div>
          </div>
          {/* Fallback "thinking" cue for outfits that have no thinking face yet. */}
          <div
            aria-hidden="true"
            className="absolute right-[6%] top-[3%] flex items-center gap-1 rounded-full border border-white/15 bg-[#120d0a]/75 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-sm transition-all duration-300"
            style={{ opacity: missingThinking ? 1 : 0, transform: missingThinking ? "translateY(0) scale(1)" : "translateY(6px) scale(0.9)" }}
          >
            {[0, 1, 2].map((dot) => (
              <span key={dot} className="rin-think-dot h-1.5 w-1.5 rounded-full bg-[#e9dcc6]" style={{ animationDelay: `${dot * 160}ms` }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
