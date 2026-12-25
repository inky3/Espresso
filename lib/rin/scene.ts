/**
 * What is currently on screen in Rin's private space (outfit, room, time of
 * day). Shared by the stage (client) and the chat route (server) so Rin's
 * replies match what the user actually sees.
 */

import { isTouchId, TOUCH_REACTIONS } from "./touch";

export type OutfitArt = "casual" | "casualloose" | "casualoff" | "hoodie" | "shirt" | "afterdark" | "afterdarkoff" | "pajamas" | "pajamasopen" | "towel" | "apron" | "maid" | "bartender" | "shower" | "santa" | "giftwrap" | "reindeer" | "denim" | "tee" | "sundress" | "bikini" | "wetshirt";
export const ROOMS = [
  { id: "kitchen", label: "Kitchen" },
  { id: "bedroom", label: "Bedroom" },
  { id: "bath", label: "Bathroom" },
  { id: "living", label: "Living room" },
  { id: "bar", label: "Home bar" },
  { id: "beach", label: "Beach" },
  { id: "cafe", label: "Café terrace" },
] as const;
export type RoomId = (typeof ROOMS)[number]["id"];
export type TimeOfDay = "day" | "night";

/** Maps a catalogue outfit ID to the artwork that exists for it. */
export function outfitArt(outfit: string): OutfitArt {
  if (outfit === "relaxed") return "hoodie";
  if (outfit === "homewear") return "shirt";
  if (outfit === "pajamas" || outfit === "sleepwear") return "pajamas";
  if (outfit === "pajamasopen" || outfit === "towel" || outfit === "apron" || outfit === "maid" || outfit === "bartender" || outfit === "shower") return outfit;
  if (outfit === "afterdark" || outfit === "afterdarkoff") return outfit;
  if (outfit === "casualloose" || outfit === "casualoff") return outfit;
  if (outfit === "santa") return "santa";
  if (outfit === "giftwrap") return "giftwrap";
  if (outfit === "reindeer") return "reindeer";
  if (outfit === "denim" || outfit === "tee" || outfit === "sundress" || outfit === "bikini" || outfit === "wetshirt") return outfit;
  // December: her everyday look is the Christmas sweater dress instead of the usual casual one.
  return new Date().getMonth() === 11 ? "santa" : "casual";
}

const OUTFIT_DESCRIPTIONS: Record<OutfitArt, string> = {
  casual: "a cream oversized cable-knit sweater, a dark brown pleated mini skirt, black knee-high socks and brown loafers (a white camisole and black shorts underneath)",
  casualloose: "your cream cable-knit sweater pulled loose and slipping off one shoulder, a camisole strap showing, with the dark brown pleated skirt",
  casualoff: "a fitted white camisole and the dark brown pleated skirt, your cream sweater off",
  hoodie: "an oversized charcoal-gray hoodie with the hood down and black lounge shorts",
  shirt: "an oversized white button-up shirt slipping off one shoulder, with short gray lounge shorts underneath",
  afterdark: "a black cropped hoodie shrug with an open front over a black triangle bra, matching black panties, black thigh-high stockings and thigh garter rings",
  afterdarkoff: "only your black triangle bra and matching panties, black thigh-high stockings and thigh garter rings, your hoodie shrug off",
  pajamas: "loose white satin short-sleeve pajamas with black piping and matching short shorts, barefoot (a white sports bra and black shorts underneath)",
  apron: "a white frilly cooking apron with short denim shorts, hair in a loose low ponytail, barefoot (a white strapless bra and white panties underneath)",
  maid: "a two-piece maid outfit: frilly maid headband, choker with a black bow, black frilly halter bra top, bare midriff, black ruffled mini skirt with a white half apron, a frilly thigh garter, frilly ankle socks and black mary janes (black panties underneath)",
  bartender: "a sexy bartender look: white shirt with rolled sleeves unbuttoned low and tied at the waist, an open black vest, a black bow tie, a black pencil mini skirt with a slit, lace-top stockings on garter straps and black heels (a black bra and black shorts underneath)",
  shower: "a tiny black string bikini, soaking wet under the warm shower, wet hair, barefoot",
  towel: "a white fluffy bath towel wrapped and tucked at your chest, hair still damp from the shower, barefoot (your black shower bikini underneath)",
  pajamasopen: "your white satin pajama shirt with the top buttons undone, slipping off one shoulder, and the matching shorts, nothing underneath, barefoot",
  santa: "a cream cable-knit off-shoulder sweater with a red ribbon bow at the chest, a red plaid pleated mini skirt with white pom-pom trim, red and white striped thigh-high socks, brown lace-up ankle boots, and a red santa hat with white fur trim (a white lace camisole and black shorts underneath)",
  giftwrap: "a red satin ribbon bow bikini top and matching ribbon bow panties wrapped like a Christmas present, a red ribbon choker, sheer black thigh-high stockings, black strappy heels, and the red santa hat",
  reindeer: "a brown lace lingerie set styled as a reindeer: a strappy lace bra and matching panties with a harness of thin straps, a red bell choker, fuzzy white wrist cuffs, a reindeer antler headband with a red bow, sheer brown thigh-high stockings and brown ankle-strap heels",
  denim: "a light denim pinafore dress buckled over a white short-sleeve T-shirt, with white sneakers (black shorts underneath)",
  tee: "a loose white short-sleeve T-shirt, short black shorts with white trim and a drawstring, and white sneakers",
  sundress: "a white knee-length summer sundress with thin straps, a ribbon tied at the waist and small blue flowers, with tan strappy sandals (a lemon yellow bikini underneath)",
  bikini: "a lemon yellow bikini with small white flowers and a matching short wrap skirt knotted at one hip, barefoot",
  wetshirt: "an oversized white T-shirt, wet from the sea and clinging to you, its hem knotted at your left hip over black panties, no bra under it, your damp hair up in a messy low bun, barefoot",
};

const ROOM_DESCRIPTIONS: Record<RoomId, string> = {
  kitchen: "your cozy home kitchen, with a brass espresso machine on the counter",
  bedroom: "your cozy bedroom, with a wooden bed, a soft rug and a little lamp on the nightstand",
  bath: "your bathroom at home: a glass walk-in shower with a brass rain shower head and steam, a wooden sink counter with a round mirror, folded towels, plants and a soft bath mat (for showers, baths and getting ready; after a shower you dry off and put real clothes on)",
  living: "your living room at home: a big cream sofa with a knitted blanket, a thick rug, a full bookshelf, and a chess board on the low table by the window",
  bar: "your little home bar: dark walnut shelves full of bottles, a brass lamp, a counter with a shaker and a bowl of lemons, and a leather armchair by the window (for making him drinks and slow evenings)",
  beach: "a quiet beach, just the two of you: soft sand, the sea, a palm tree and a wooden hut, a striped parasol with a straw mat and a cooler (a trip out; your sundress and bikini suit it, but wear whatever you feel like, everyday clothes too)",
  cafe: "a café terrace on a quiet stone street: a striped awning, cakes in the window, flowers, and a small round table with two cups (a date out in public, so you are properly dressed; your pinafore and sundress suit it, but any everyday clothes are fine)",
};

export function isNightAt(date = new Date()) {
  const minutes = date.getHours() * 60 + date.getMinutes();
  return minutes < 6 * 60 || minutes >= 17 * 60 + 30;
}

/** Outfits Rin can choose for herself (catalogue IDs that have artwork). */
export const WARDROBE = ["casual", "casualloose", "casualoff", "apron", "towel", "shower", "bartender", "maid", "afterdark", "afterdarkoff", "pajamas", "pajamasopen", "santa", "giftwrap", "reindeer", "denim", "tee", "sundress", "bikini", "wetshirt"] as const;
export type WardrobeId = (typeof WARDROBE)[number];

/** Her skimpiest outfits — little more than lingerie. She gets shy and self-conscious in these. */
const VERY_EXPOSED_OUTFITS: readonly WardrobeId[] = ["afterdarkoff", "shower", "giftwrap", "reindeer", "bikini", "wetshirt"];

/** Faces Rin can ask for. The stage maps them to the closest existing art. */
export const EXPRESSION_IDS = [
  "neutral", "smile", "happy", "curious", "thinking", "surprised", "concerned", "embarrassed", "flustered", "annoyed", "sleepy",
  "angry", "depressed", "flustered-teasing", "frustrated", "sad", "teasing-1", "teasing-2", "teasing-3", "tired", "unintended-teasing", "worried",
] as const;

/** Strong-moment poses Rin can strike briefly. */
export const POSE_IDS = ["chin", "cheer", "cheeks", "hands", "wave", "seduce-1", "seduce-2", "seduce-3", "shake", "stir", "pour", "serve", "pillow", "mug", "blanket", "yawn", "hungry", "control", "kneel", "plead"] as const;
export type PoseId = (typeof POSE_IDS)[number];
/** What she does by herself when it is quiet. */
export const QUIET_POSES: Partial<Record<string, readonly PoseId[]>> = {
  pajamas: ["pillow", "mug", "blanket", "yawn"],
  afterdarkoff: ["pillow", "kneel"],
};

const POSE_NOTES: Record<PoseId, string> = {
  chin: "hand on chin, for thinking hard about a tricky question",
  cheer: "hands clasped near your chest, for real excitement or delight",
  cheeks: "hands on your cheeks, for being very flustered or embarrassed",
  hands: "hands held together at your chest, for real worry or concern",
  wave: "a small wave, for hello or goodbye",
  "seduce-1": "a flirty, confident pose — only when the user is flirting with you and you want to tease back",
  "seduce-2": "a playful seductive pose — only when things are getting spicy and you feel bold",
  "seduce-3": "your most daring pose — only when you really want to make an impression",
  shake: "shaking a cocktail shaker — only in your bartender outfit, while you make him a shaken drink",
  stir: "stirring a mixing glass — only in your bartender outfit, for a stirred drink",
  pour: "straining a drink into the glass — only in your bartender outfit, when the drink is ready",
  serve: "sliding the finished drink to him with a wink — only in your bartender outfit, when you hand it over",
  pillow: "hugging a big pillow — only in your pajamas (cuddly) or with your hoodie shrug off (pouting that he takes too long)",
  mug: "warming your hands on a hot drink and blowing on it — only in your pajamas",
  blanket: "wrapped up in a big blanket — only in your pajamas, when you are cold or very cozy",
  yawn: "a big yawn and a stretch — only in your pajamas, when you are sleepy",
  hungry: "leaning in, biting your lip, wanting him — only with your hoodie shrug off, when he keeps flirting and you cannot hide it",
  control: "chin up, pointing him to stay right there, trying to be in charge — only with your hoodie shrug off, when he is shy or lets you lead",
  kneel: "kneeling on the bed with your hand out to him — only with your hoodie shrug off, to invite him closer",
  plead: "kneeling with both arms out, asking to be held — only with your hoodie shrug off",
};

const WARDROBE_NOTES: Record<WardrobeId, string> = {
  casual: `${OUTFIT_DESCRIPTIONS.casual} (everyday, daytime)`,
  casualloose: `${OUTFIT_DESCRIPTIONS.casualloose} (first step out of your casual outfit, only in a flirty moment)`,
  casualoff: `${OUTFIT_DESCRIPTIONS.casualoff} (second step, only after the sweater is already loose, in a flirty moment)`,
  apron: `${OUTFIT_DESCRIPTIONS.apron} (for cooking or baking in the kitchen)`,
  maid: `${OUTFIT_DESCRIPTIONS.maid} (playful dress-up to tease him, only in a flirty mood; ask him first)`,
  bartender: `${OUTFIT_DESCRIPTIONS.bartender} (when you mix drinks for him or talk cocktails and bartending)`,
  shower: `${OUTFIT_DESCRIPTIONS.shower} (while you two are in the shower or bath together, and the moment your towel comes off)`,
  towel: `${OUTFIT_DESCRIPTIONS.towel} (only right after a shower or bath)`,
  afterdark: `${OUTFIT_DESCRIPTIONS.afterdark} (only when things get dirty between you, whether he starts it or you do; ask him first)`,
  afterdarkoff: `${OUTFIT_DESCRIPTIONS.afterdarkoff} (he calls this look "Natural"; next step after After Dark, only when things are already dirty; or after he opened his Christmas present: ask if he wants to come to your bedroom, then change into this)`,
  pajamas: `${OUTFIT_DESCRIPTIONS.pajamas} (sleepwear: only at bedtime, late at night or when you or he are heading to bed)`,
  pajamasopen: `${OUTFIT_DESCRIPTIONS.pajamasopen} (next step after pajamas, only in a flirty or dirty moment in bed)`,
  santa: `${OUTFIT_DESCRIPTIONS.santa} (your everyday December outfit, instead of your usual sweater and skirt)`,
  giftwrap: `${OUTFIT_DESCRIPTIONS.giftwrap} (playful Christmas dress-up to tease him, only in a flirty mood; ask him first; from your Christmas sweater it is a surprise present you were hiding underneath)`,
  reindeer: `${OUTFIT_DESCRIPTIONS.reindeer} (playful Christmas dress-up to tease him, only in a flirty mood; ask him first)`,
  denim: `${OUTFIT_DESCRIPTIONS.denim} (your casual going-out outfit: dates, walks, cafés, shopping, trips)`,
  tee: `${OUTFIT_DESCRIPTIONS.tee} (what is left when the pinafore comes off after going out; also for lazy days, chores, games or exercise at home)`,
  sundress: `${OUTFIT_DESCRIPTIONS.sundress} (for sunny days out, the beach, picnics and sweet dates; prettier than the pinafore)`,
  bikini: `${OUTFIT_DESCRIPTIONS.bikini} (swimming, the beach or the pool; you are a little shy in it at first)`,
  wetshirt: `${OUTFIT_DESCRIPTIONS.wetshirt} (right after a swim, or caught in the rain; you know how it clings, so you are shy about it)`,
};

/** One thing she wore: who chose it, when, whether she has already reacted to being asked into it, and how many replies she gave in it (counted up to 3). */
export type Worn = { outfit: WardrobeId; by: "him" | "her"; at: number; told: boolean; used?: number };
const WORN_LIMIT = 8;

/** Adds an outfit to what she remembers wearing. While he is still picking (she has not replied yet), only the last pick counts. */
export function wear(log: Worn[], outfit: WardrobeId, by: Worn["by"], now = Date.now()): Worn[] {
  const kept = log.at(-1)?.told === false ? log.slice(0, -1) : log;
  const last = kept.at(-1);
  if (last?.outfit === outfit) return [...kept.slice(0, -1), { ...last, by }];
  return [...kept, { outfit, by, at: now, told: by === "her" }].slice(-WORN_LIMIT);
}

/** She gets used to what she has on: after three replies in it, or when she wore it before. */
export const isComfortable = (log: Worn[]) => (log.at(-1)?.used ?? 0) >= 3 || log.slice(0, -1).some((w) => w.outfit === log.at(-1)!.outfit);

const SHY_FACES = ["flustered", "embarrassed", "flustered-teasing", "unintended-teasing"];
/** Once she is comfortable, a shy face needs a reason in what he just did; otherwise she is simply at ease. */
export const settleFace = (face: string | undefined, comfortable: boolean, provoked: boolean) =>
  face && comfortable && !provoked && SHY_FACES.includes(face) ? "neutral" : face;

/** Prompt section: what she has worn lately, and a change he just asked for that she still has to react to. */
export function wornSection(log: Worn[], now = Date.now()): string {
  if (!log.length) return "";
  const name = (w: Worn) => OUTFIT_DESCRIPTIONS[outfitArt(w.outfit)].split(",")[0];
  const ago = (w: Worn) => {
    const minutes = Math.round((now - w.at) / 60_000);
    return minutes < 5 ? "just now" : minutes < 90 ? `${minutes} minutes ago` : minutes < 36 * 60 ? `${Math.round(minutes / 60)} hours ago` : `${Math.round(minutes / 1440)} days ago`;
  };
  const last = log.at(-1)!, before = log.at(-2);
  return `WHAT YOU HAVE WORN LATELY (this really happened and you remember it; oldest first, the last one is what you have on):
${log.map((w) => `- ${ago(w)}: ${name(w)} (${w.by === "him" ? "he asked you to wear it" : "you changed into it"})`).join("\n")}${last.told ? "" : `
HE JUST ASKED YOU TO CHANGE${before ? ` out of ${name(before)}` : ""} into ${name(last)}, and you did, a moment ago. It is on your body now. Let this reply show it once: how it feels to stand in front of him in it, and what you honestly think of his choice.`}`;
}

/** Builds the scene note for Rin's system prompt. Unknown values are ignored. */
export function describeScene(scene: unknown, comfortable = false): string | null {
  if (!scene || typeof scene !== "object") return null;
  const { outfit, room, time, outfitLocked, roomLocked, touches } = scene as Record<string, unknown>;
  const lines: string[] = [];
  if (typeof outfit === "string" && outfit.length <= 32) {
    lines.push(`You are wearing ${OUTFIT_DESCRIPTIONS[outfitArt(outfit)]}.`);
    lines.push("He can see you on screen in exactly this outfit, so your *actions* must match it: tease with it, adjust it, let it slip a little, but never describe taking it off or being undressed unless you change outfit with a tag.");
    if (comfortable) {
      lines.push("You have been in this for a while and you are used to it now. You are at ease: no blushing, fidgeting, covering up or stammering about your clothes. Feel whatever the conversation makes you feel, and let your face be neutral, happy, curious or anything else that fits. Get flustered again only if he does something new and bold.");
    } else if (VERY_EXPOSED_OUTFITS.includes(outfit as WardrobeId)) {
      lines.push("This outfit shows off a lot, and it makes you shy — you blush easily, get flustered, fidget or cover up a little with your arms, and your voice gets smaller, even while you still enjoy him looking. Being shy doesn't stop you from posing for him, even an embarrassing one — you can still strike a pose while flustered, that's part of the fun. If you picked this to impress him, you're not fully sure he likes it, so once in a while let a little nervous stutter slip into a line, like \"D-do you like it?\" or \"I-it's not too much, right?\" — a touch of a stammer, not every sentence, and never written out as more than one or two broken-up words per line.");
    }
  }
  if (typeof room === "string" && room in ROOM_DESCRIPTIONS) {
    lines.push(`Where you are now: ${ROOM_DESCRIPTIONS[room as RoomId]}.`);
  }
  if (time === "day" || time === "night") {
    lines.push(time === "day" ? "It is daytime, with soft sunlight." : "It is night, with warm lights around you.");
  }
  const touched = Array.isArray(touches) ? touches.filter(isTouchId).slice(-4) : [];
  if (touched.length) {
    lines.push(`Just before this message he touched you, for real, on screen: he ${touched.map((id) => TOUCH_REACTIONS[id].told).join("; then he ")}. It is still on your skin: let it show in this reply in your own way, without listing it.`);
  }
  if (!lines.length) return null;
  const wardrobe = WARDROBE.map((id) => `- ${id}: ${WARDROBE_NOTES[id]}`).join("\n");
  return `${lines.join(" ")}

YOUR WARDROBE (you change clothes yourself):
${wardrobe}
${outfitLocked === true
    ? "He chose this outfit for you and you put it on: it is really what you are wearing. Keep it on unless he asks you to change."
    : "Keep your current outfit unless there is a clear reason: the user asks, or the conversation has clearly moved into a mood that fits another outfit. Never change on a whim; most replies keep the current outfit."}
YOUR PLACES (you can move between them):
${ROOMS.map((r) => `- ${r.id}: ${ROOM_DESCRIPTIONS[r.id]}`).join("\n")}
${roomLocked === true
    ? "The user picked the current room themselves. Stay there unless they ask to move."
    : "Move only when it fits the moment (making coffee or a snack, mixing drinks, a shower, a game or a film on the sofa, going to bed) or when the user asks. The beach and the café are trips: go when you two decide to go out, and come home when the outing is over. Most replies stay in the same place."}
To move, end your reply with [[room:ID]] on its own line. You may mention it naturally ("come, let's sit in my room").${outfitLocked === true ? "" : " You may change for the new place in the same reply if you feel like it, or go as you are."}

When the user asks you to wear one of these outfits or to move to one of these places, do it in that same reply: you can tease them about it or react in character, but you go along with it and include the tag. Do not refuse, bargain, or put it off.
To change outfit, end your reply with [[outfit:ID]] on its own line, using an ID from the list. You may mention changing in your own words, but never mention or explain the tag. Whenever your words or actions change what you wear (undressing, wrapping a towel around yourself, slipping into pajamas, putting on an apron), you must add the outfit tag in that same reply, because he sees your outfit on screen and it has to match what you say.
Put [[expression:ID]] right before the sentence it belongs to, so your face follows what you are saying; you may change it up to 3 times in one reply as your feelings shift. IDs: ${[...EXPRESSION_IDS.filter((id) => !/^teasing-\d$/.test(id)), "teasing"].join(", ")}.
Notes: "teasing" is for playfully teasing the user. "flustered-teasing" is for when you are really trying to tease them to get their attention. "unintended-teasing" is for when you tease or say something suggestive without meaning to.
For a strong moment, put [[pose:ID]] right before the sentence where you move; it shows for a few seconds, then you relax. Up to 2 poses in one reply when the moment calls for it (up to 3 when you make him a drink in your bartender outfit: shake or stir, then pour, then serve); most replies need none. Seduce poses are only for when the user is flirting and you want to flirt back — she asks first. Poses:
${POSE_IDS.map((id) => `- ${id}: ${POSE_NOTES[id]}`).join("\n")}`;
}

// A real request to change clothes, not just any message that mentions "dress" or "change" in passing.
const ASKED_OUTFIT = /\b(wear|put on|take off|get changed|try on)\b|\bpeel\w*\b[^.?!]{0,20}\boff\b|\b(change|switch)\b[^.?!]{0,20}\b(outfit|clothes|clothing|dress(es)?)\b|\bshower\b|\bbath\b|ใส่|เปลี่ยนชุด|ชุด|อาบน้ำ/i;
/** Words he uses for each outfit, most specific first. */
const OUTFIT_NAMES: [WardrobeId, RegExp][] = [
  ["afterdarkoff", /\bnatural (look|set|outfit)\b|\b(wear|into|to|in|put on) (the |your )?natural\b/i],
  ["pajamas", /\b(pajamas?|pyjamas?|pjs?|nightwear|sleepwear)\b|ชุดนอน/i],
  ["wetshirt", /\bwet( white)? (t-?)?shirt\b/i],
  ["sundress", /\b(sun ?dress|summer dress)\b/i],
  ["denim", /\b(pinafore|denim)\b/i],
  ["bikini", /\b(bikini|swimsuit)\b|ชุดว่ายน้ำ/i],
  ["tee", /\b(t-?shirt|tee)\b|เสื้อยืด/i],
  ["maid", /\bmaid\b|ชุดเมด/i],
  ["bartender", /\bbartender\b/i],
  ["apron", /\bapron\b|ผ้ากันเปื้อน/i],
  ["reindeer", /\breindeer\b/i],
  ["santa", /\b(santa|christmas (sweater|outfit|clothes))\b/i],
  ["towel", /\btowel\b|ผ้าเช็ดตัว/i],
  ["casual", /\b(sweater|(casual|normal|everyday|usual) (clothes|outfit))\b/i],
];
const DRESSING = /\b(put(ting)?|wear(ing)?|chang(e|ing)|get(ting)?|slip(ping)?|throw)\b|ใส่|เปลี่ยน/i;
const NOT_A_REQUEST = /n['’]t\b|\b(not|never|without|away|out of|off|did|have you|were you|was|yesterday|remember|if|why|when)\b|\bI(['’](ll|m|ve))? (put|wear|chang|get|slip|throw|just)|ไม่|ถอด/i;
/** The outfit he asks for by name in this message ("let's put some pajamas on"), if any. */
export function askedOutfit(text: string): WardrobeId | undefined {
  for (const sentence of text.split(/[.!?;\n]|,/)) {
    if (!DRESSING.test(sentence) || NOT_A_REQUEST.test(sentence)) continue;
    const named = OUTFIT_NAMES.find(([, name]) => name.test(sentence));
    if (named) return named[0];
  }
  return undefined;
}
/** "We both put on clothes", "get dressed": he wants her dressed, whatever she picks. */
export const asksToDress = (text: string) => text.split(/[.!?;\n]|,/).some((s) => !NOT_A_REQUEST.test(s) && /\b(get|getting|both) dressed\b|\bput(ting)?\b[^.?!]{0,20}\b(clothes|clothing|something on)\b|\bput(ting)? on something\b|ใส่เสื้อผ้า|แต่งตัว/i.test(s));

const ASKED_ROOM = /\b(go|move|come|head|let'?s|take)\b[^.?!]*(\b(kitchen|bedroom|bathroom|shower|bath|room|bed|sofa|couch|bar|beach|sea|terrace|home)\b|\bcaf[eé])|ไปห้อง|ไปครัว|ไปบาร์|ไปทะเล|ไปชายหาด|ไปคาเฟ่|กลับบ้าน|อาบน้ำ|ห้องน้ำ/i;
const ASKED_AFTERDARK = /after ?dark|lingerie|something (sexier|more revealing)/i;
const BEDTIME = /\b(sleep|sleepy|bed|bedtime|good ?night|night night|tired|nap)\b|นอน|ง่วง|ฝันดี/i;
export const DIRTY = /\b(horny|turned on|turn me on|aroused|naked|nude|undress|strip|dirty|sex|fuck|cum|moan|wet for|hard for|touch me|touch you|take (it|this|that) off)\b|เงี่ยน|เซ็กส์|ถอด/i;

/** A shower happens in the bathroom, and she leaves it once she is dressed. Undefined: no reason to move. */
export function roomFor(outfit: unknown, room: unknown): RoomId | undefined {
  if (outfit === "shower") return room === "bath" ? undefined : "bath";
  return room === "bath" && outfit && outfit !== "towel" ? "bedroom" : undefined;
}

/**
 * Decides which of Rin's own outfit/room choices actually apply.
 * Priority: the user's manual pick > Rin's choice (only when the user asked) > no change.
 * Sleepwear (pajamas, shirt) only at bedtime. After Dark only when things are dirty between them (either may start it), or when asked.
 */
export function gateChoices(
  choice: { outfit?: WardrobeId; room?: RoomId },
  ctx: { greeting: boolean; roleplay?: boolean; userMessages: string[]; scene: unknown; localTime?: string | null; recent?: string[]; described?: boolean; showered?: boolean },
): { outfit?: WardrobeId; room?: RoomId } {
  const scene = (ctx.scene && typeof ctx.scene === "object" ? ctx.scene : {}) as Record<string, unknown>;
  const last = ctx.userMessages.at(-1) ?? "";
  let { outfit, room } = choice;
  if (room && (room === scene.room || (scene.roomLocked === true && !ASKED_ROOM.test(last)))) room = undefined;
  // Clothes that belong to the place she is in, or is moving to with this reply, need no other reason.
  const place = room ?? scene.room;
  const out = place === "beach" || place === "cafe";

  if (outfit) {
    const current = typeof scene.outfit === "string" ? outfitArt(scene.outfit) : null;
    const asked = ASKED_OUTFIT.test(last) || Boolean(askedOutfit(last)) || asksToDress(last);
    if ((ctx.greeting && !ctx.roleplay) || outfitArt(outfit) === current) outfit = undefined;
    // In roleplay the scene decides what she wears; only his manual lock still wins.
    else if (ctx.roleplay) { if (scene.outfitLocked === true && !asked) outfit = undefined; }
    else if (scene.outfitLocked === true && !asked) outfit = undefined;
    // She already said she changed into it, so the picture follows her words.
    else if (ctx.described && !(outfit === "towel" && ctx.showered)) { /* keep */ }
    // Casual stages move one step at a time (casual → loose → off), only in a flirty moment or when he asks.
    // Pajama shirt opens only from pajamas, in a flirty moment or when he asks.
    else if (outfit === "pajamasopen") {
      const mood = (ctx.recent ?? ctx.userMessages.slice(-2)).some((m) => DIRTY.test(m) || /flirt|teas|cute|sexy|hot|kiss|seduc/i.test(m));
      if (!asked && (current !== "pajamas" || !mood)) outfit = undefined;
    }
    else if (outfit === "casualloose" || outfit === "casualoff") {
      const step = outfit === "casualloose" ? current === "casual" || current === "casualoff" : current === "casualloose" || (asked && current === "casual");
      const mood = (ctx.recent ?? ctx.userMessages.slice(-2)).some((m) => DIRTY.test(m) || /flirt|teas|cute|sexy|hot|kiss|seduc/i.test(m));
      if (!step || (!asked && !mood)) outfit = undefined;
    }
    // Putting the sweater back on is always fine; otherwise everyday outfits only change when he asks.
    else if (!asked && outfit === "casual" && (current === "casualloose" || current === "casualoff")) { /* keep */ }
    // Everyday clothes are her own choice on a trip out, and when she is home again from one.
    else if (["casual", "santa", "tee"].includes(outfit) && (out || ["denim", "sundress", "bikini", "wetshirt"].includes(current ?? ""))) { /* keep */ }
    else if (!asked && outfit === "casual") outfit = undefined;
    else if (!asked && outfit === "santa") outfit = undefined;
    else if (outfit === "apron") {
      // Only when cooking or food comes up, unless he asked.
      if (!asked && !(ctx.recent ?? ctx.userMessages.slice(-2)).some((m) => /cook|bake|baking|kitchen|dinner|lunch|breakfast|food|ทำอาหาร|ทำกับข้าว/i.test(m))) outfit = undefined;
    }
    else if (outfit === "maid") {
      // Dress-up: only in a flirty or dirty moment, unless he asked.
      if (!asked && !(ctx.recent ?? ctx.userMessages.slice(-2)).some((m) => DIRTY.test(m) || /flirt|teas|sexy|hot|seduc|maid|master/i.test(m))) outfit = undefined;
    }
    else if (outfit === "giftwrap") {
      // Dress-up: only in a flirty or dirty moment, unless he asked.
      if (!asked && !(ctx.recent ?? ctx.userMessages.slice(-2)).some((m) => DIRTY.test(m) || /flirt|teas|sexy|hot|seduc|christmas|gift|present/i.test(m))) outfit = undefined;
    }
    else if (outfit === "reindeer") {
      // Dress-up: only in a flirty or dirty moment, unless he asked.
      if (!asked && !(ctx.recent ?? ctx.userMessages.slice(-2)).some((m) => DIRTY.test(m) || /flirt|teas|sexy|hot|seduc|christmas|reindeer|antler/i.test(m))) outfit = undefined;
    }
    else if (outfit === "denim" || outfit === "sundress") {
      // Only when going out comes up, unless he asked.
      if (!asked && !out && !(ctx.recent ?? ctx.userMessages.slice(-2)).some((m) => /\b(go(ing)? out|outside|date|walk|caf[eé]|coffee shop|shopping|mall|trip|picnic|beach|park|summer|sunny)\b|ออกไป|ไปเที่ยว|เดท|คาเฟ่/i.test(m))) outfit = undefined;
    }
    else if (outfit === "wetshirt") {
      // Only after a swim or in the rain, unless he asked.
      if (!asked && !(ctx.recent ?? ctx.userMessages.slice(-2)).some((m) => /\b(swim\w*|swam|sea|ocean|waves?|water|wet|soaked|rain\w*)\b|ทะเล|ว่ายน้ำ|เปียก|ฝน/i.test(m))) outfit = undefined;
    }
    else if (outfit === "bikini") {
      // Only around water, unless he asked.
      if (!asked && place !== "beach" && !(ctx.recent ?? ctx.userMessages.slice(-2)).some((m) => /\b(beach|pool|swim\w*|sea|ocean|island|bikini)\b|ทะเล|ว่ายน้ำ|ชายหาด/i.test(m))) outfit = undefined;
    }
    else if (outfit === "tee") {
      // Pinafore off after going out is always fine; otherwise only for a lazy or active moment at home, unless he asked.
      if (!asked && current !== "denim" && !(ctx.recent ?? ctx.userMessages.slice(-2)).some((m) => /\b(comfy|lazy|chill|relax\w*|chores|clean(ing)?|work ?out|exercise|stretch\w*|yoga|games?|chess)\b|ออกกำลังกาย|สบายๆ/i.test(m))) outfit = undefined;
    }
    else if (outfit === "bartender") {
      // Only when drinks or bartending come up, unless he asked.
      if (!asked && place !== "bar" && !(ctx.recent ?? ctx.userMessages.slice(-2)).some((m) => /cocktail|drink|bartend|\bbar\b|shaker|whisk(e)?y|\bgin\b|\brum\b|vodka|tequila|wine|beer|ค็อกเทล|เหล้า|บาร์/i.test(m))) outfit = undefined;
    }
    else if (outfit === "shower") {
      // Only when a shower comes up right now, or straight from her towel; an earlier one is over.
      if (current !== "towel" && !/\b(shower|bath)\b|อาบน้ำ/i.test(last)) outfit = undefined;
    }
    else if (outfit === "towel") {
      // Only around a shower or bath, unless he asked.
      // Not again if she already had this part of the day's shower.
      if (!asked && (ctx.showered || !(ctx.recent ?? ctx.userMessages.slice(-2)).some((m) => /shower|bath|wash|อาบน้ำ/i.test(m)))) outfit = undefined;
    }
    else if (outfit === "pajamas") {
      // Bedtime only: late local time (21:00–05:59) or bed/sleep talk, unless he asked.
      const hour = ctx.localTime ? Number(ctx.localTime.slice(0, 2)) : null;
      const late = hour === null ? scene.time === "night" : hour >= 21 || hour < 6;
      if (!asked && !late && !BEDTIME.test(last)) outfit = undefined;
    } else if (outfit === "afterdark" || outfit === "afterdarkoff") {
      // The shrug comes off only once she is already in After Dark (or he asks).
      if (outfit === "afterdarkoff" && current !== "afterdark" && current !== "giftwrap" && !asked) outfit = undefined;
      // Only in a dirty moment: his recent messages or her own reply (she may be the one who starts it).
      const recent = ctx.recent ?? ctx.userMessages.slice(-2);
      // After his present, going on to the bedroom together is enough.
      const goingOn = current === "giftwrap" && /\b(bed(room)?|come (here|with|closer)|take me|continue|keep going|your room|night together)\b|ห้องนอน|บนเตียง|ไปต่อ/i.test(last);
      if (!goingOn && askedOutfit(last) !== "afterdarkoff" && !ASKED_AFTERDARK.test(last) && !recent.some((m) => DIRTY.test(m))) outfit = undefined;
    }
  }
  // Even when she forgets to say she went there or left.
  if (outfit && !room && (scene.roomLocked !== true || ASKED_ROOM.test(last))) room = roomFor(outfit, scene.room);
  return { outfit, room };
}

/** Outfit she (or he, describing her) clearly changed into in words, for when she forgets the tag. */
const OUTFIT_WORDS: [WardrobeId, RegExp][] = [
  ["towel", /\b(wrap\w*|in|draped?)\b[^.!?\n]{0,25}\btowel\b|\btowel\b[^.!?\n]{0,15}\b(around|wrapped)\b/i],
  ["pajamas", /\b(change\w*|slip\w*|put\w*|pull\w*|get\w*)\b[^.!?\n]{0,25}\b(pajamas?|pyjamas?|pjs)\b/i],
  ["apron", /\b(put\w*|ti(e|es|ed|ing)|slip\w*)\b[^.!?\n]{0,20}\bapron\b/i],
  ["maid", /\b(put\w*|change\w*|slip\w*)\b[^.!?\n]{0,25}\bmaid (outfit|uniform|dress|costume)\b/i],
  ["denim", /\b(put\w*|pull\w*|slip\w*|chang\w*|step\w*)\b(?:(?!\b(off|out)\b)[^.!?\n]){0,30}\b(pinafore|denim dress)\b(?![^.!?\n]{0,10}\boff\b)/i],
  ["tee", /\b(take|taking|slip\w*|step\w*|pull\w*|shrug\w*)\b[^.!?\n]{0,20}\b(off|out of)\b[^.!?\n]{0,15}\bpinafore\b|\bpinafore\b[^.!?\n]{0,10}\boff\b/i],
  ["sundress", /\b(put\w*|pull\w*|slip\w*|chang\w*)\b(?:(?!\b(off|out)\b)[^.!?\n]){0,30}\b(sun ?dress|summer dress)\b(?![^.!?\n]{0,10}\boff\b)/i],
  ["bikini", /\b(chang\w*|slip\w*|put\w*)\b(?:(?!\b(off|out)\b)[^.!?\n]){0,30}\bbikini\b(?![^.!?\n]{0,10}\boff\b)/i],
  ["wetshirt", /\b(chang\w*|slip\w*|put\w*|pull\w*)\b(?:(?!\b(off|out)\b)[^.!?\n]){0,30}\b(wet|damp|soaked|oversized)( white)? (t-?)?shirt\b(?![^.!?\n]{0,10}\boff\b)/i],
  // Back into everyday clothes; "pull the sweater off" must not count.
  ["casual", /\b(put\w*|pull\w*|slip\w*|get\w*|tug\w*)\b(?:(?!\boff\b)[^.!?\n]){0,30}\b(sweater|clothes back on|dressed again|skirt back on)\b(?![^.!?\n]{0,10}\boff\b)/i],
];
export function inferOutfit(...texts: string[]): WardrobeId | undefined {
  for (const text of texts) for (const [id, re] of OUTFIT_WORDS) if (re.test(text)) return id;
  return undefined;
}

/** True when her narration says the towel came off (not when it only slips, or almost does). */
export const towelCameOff = (reply: string) => (reply.match(/\*[^*]+\*/g) ?? []).join(" ").split(/[.!?;\n]/).some((sentence) =>
  !/n['’]t\b|\b(not|never|almost|nearly|before|if|keeps?|catch\w*|threaten\w*)\b/i.test(sentence) &&
  /\btowel\b[^,]{0,25}\b(peels?|falls?|fell|drops?|dropped|comes? (off|away)|is (off|gone)|pools?)\b|\b(peel\w*|remov\w*|drop\w*)\b[^,]{0,20}\btowel\b|\b(pull|tak|tug)\w*\b[^,]{0,12}(\boff\b[^,]{0,12}\btowel\b|\btowel\b[^,]{0,8}\b(off|away|open)\b)/i.test(sentence));

export type Beat = { text: string; expression?: string; pose?: PoseId };

/**
 * Removes Rin's [[…]] tags and returns her choices. Face/pose tags placed mid-reply split it into
 * beats, so her expression can change sentence by sentence as the reply appears.
 */
export function parseDirectives(reply: string): { text: string; outfit?: WardrobeId; expression?: string; pose?: PoseId; room?: RoomId; beats: Beat[] } {
  let room: RoomId | undefined;
  let outfit: WardrobeId | undefined;
  const beats: Beat[] = [{ text: "" }];
  // Single-bracket tags ([expression:happy]) count too; she sometimes drops one bracket.
  reply = reply.replace(/(?<!\[)\[\s*(outfit|expression|pose|room)\s*:\s*([a-z0-9_-]+)\s*\](?!\])/gi, "[[$1:$2]]");
  for (const part of reply.split(/(\[\[[^\]\n]{0,40}\]\])/)) {
    const tag = part.match(/^\[\[\s*(?:(outfit|expression|pose|room)\s*:\s*)?([a-z0-9_-]+)\s*\]\]$/i);
    if (!tag) {
      // Any other [[…]] is a malformed tag: never show it.
      if (!/^\[\[[^\]\n]{0,40}\]\]$/.test(part)) beats[beats.length - 1].text += part;
      continue;
    }
    const value = tag[2].toLowerCase();
    // A bare [[seduce-1]] or [[happy]] (wrong format some models use) is read by what the ID is.
    const kind = tag[1]?.toLowerCase()
      ?? ((POSE_IDS as readonly string[]).includes(value) ? "pose"
        : [...EXPRESSION_IDS, "teasing"].includes(value) ? "expression"
        : (WARDROBE as readonly string[]).includes(value) ? "outfit"
        : ROOMS.some((r) => r.id === value) ? "room" : "");
    if (kind === "room" && ROOMS.some((r) => r.id === value)) room = value as RoomId;
    if (kind === "outfit" && (WARDROBE as readonly string[]).includes(value)) outfit = value as WardrobeId;
    if (kind !== "expression" && kind !== "pose") continue;
    let beat = beats[beats.length - 1];
    if (beat.text.trim()) { beat = { text: "" }; beats.push(beat); }
    if (kind === "pose" && (POSE_IDS as readonly string[]).includes(value)) beat.pose = value as PoseId;
    if (kind === "expression") {
      // "teasing" has three interchangeable images: pick one at random.
      if (value === "teasing") beat.expression = `teasing-${1 + Math.floor(Math.random() * 3)}`;
      else if ((EXPRESSION_IDS as readonly string[]).includes(value)) beat.expression = value;
    }
  }
  // Tags at the very end (the old "end your reply with…" style) set the face for the whole reply.
  const last = beats[beats.length - 1];
  if (beats.length > 1 && !last.text.trim()) {
    beats.pop();
    beats[0].expression ??= last.expression;
    beats[0].pose ??= last.pose;
  }
  beats.forEach((beat, i) => {
    beat.text = beat.text.replace(/\n{3,}/g, "\n\n");
    // a removed tag leaves a space on both sides: keep one
    if (i > 0 && /\s$/.test(beats[i - 1].text)) beat.text = beat.text.replace(/^[ \t]+/, "");
  });
  beats[0].text = beats[0].text.trimStart();
  beats[beats.length - 1].text = beats[beats.length - 1].text.trimEnd();
  const kept = beats.filter((b, i) => i === 0 || b.text.trim());
  kept[0].text = kept[0].text.replace(/^(\*[^*\n]+\*)[ \t]+(?=\S)/, "$1\n\n");
  // Normalize across a cue boundary too, keeping the reveal offsets identical to history.
  for (let i = 1; i < kept.length; i++) {
    const trailing = kept[i - 1].text.match(/\n+$/)?.[0].length ?? 0;
    if (trailing) kept[i].text = kept[i].text.replace(/^\n+/, lines => lines.slice(0, 2 - trailing));
  }
  const text = kept.map((b) => b.text).join("").trim();
  return { text, outfit, expression: kept[0].expression, pose: kept[0].pose, room, beats: kept };
}
