import { NextResponse, after } from "next/server";
import { askedOutfit, asksToDress, describeScene, DIRTY, gateChoices, inferOutfit, isComfortable, parseDirectives, settleFace, towelCameOff, WARDROBE, wear, wornSection, type WardrobeId, type Worn } from "@/lib/rin/scene";
import { deriveRinState } from "@/lib/rin/character-state";
import { applyBodyEvents, applyFactOps, CALM, decayMood, driftNeeds, markShower, showeredNow, mindSection, moodFace, parseReflection, reflectionPrompt, RIN_PERSONA, START_NEEDS, stepMood, type Fact, type Mood, type Needs, type Rating } from "@/lib/rin/mind";
import { FIREBASE_PROJECT_ID } from "@/lib/firebase-config";
import { requireFirebaseUser, RIN_PRIVATE_MESSAGE } from "@/lib/server/auth";
import { verifyRinSession } from "@/lib/server/rin-session";

export const maxDuration = 60;

/** Rin greets the user first when they come back after at least this long. */
const GREETING_AFTER_MS = 3 * 60 * 60 * 1000;
const CYDONIA = "thedrummer/cydonia-24b-v4.1";
/** Sent after the chat history: old replies pull a small model back into their rhythm unless the newest instruction says otherwise. */
const STYLE_REMINDER = `Now reply as Rin. First feel what his last message does to you, then answer that exact message with it. Write three to five paragraphs that move between *third-person narration of what Rin does, notices and keeps to herself* and her spoken words; every bit of narration goes inside *asterisks*, everything she says aloud stays outside them, and he is always "you", never "he" or "him"; go shorter only when a short line would hit harder. Do not copy the shape, opening, gestures or phrases of your earlier replies, and do not play it safe or polite. If he needs real help, be correct and useful first. Do not mention this note.`;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function awayText(lastActiveAt: number) {
  if (!lastActiveAt) return "a while";
  const hours = (Date.now() - lastActiveAt) / 3_600_000;
  if (hours >= 48) return `about ${Math.round(hours / 24)} days`;
  if (hours >= 20) return "about a day";
  return `about ${Math.max(1, Math.round(hours))} hours`;
}

function documentName(uid: string) {
  return `projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${uid}/rin/memory`;
}

type Msg = { role: "user" | "assistant"; content: string; rating?: number };
const EMPTY_MEMORY = () => ({ summary: "", trace: "", history: [] as Msg[], lastActiveAt: 0, facts: [] as Fact[], mood: CALM, story: "", needs: START_NEEDS, ratings: [] as Rating[], worn: [] as Worn[] });
const isOutfit = (value: unknown): value is WardrobeId => (WARDROBE as readonly unknown[]).includes(value);
function parseJson<T>(raw: unknown, fallback: T): T {
  try { return typeof raw === "string" && raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; }
}

async function readMemory(uid: string, token: string) {
  try {
    const response = await fetch(`https://firestore.googleapis.com/v1/${documentName(uid)}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return EMPTY_MEMORY();
    const data = await response.json();
    let history: Msg[] = [];
    try {
      const raw = data.fields?.history?.stringValue;
      const parsed = typeof raw === "string" ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) history = parsed.filter((item) => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string").slice(-40);
    } catch { history = []; }
    return {
      summary: typeof data.fields?.summary?.stringValue === "string" ? data.fields.summary.stringValue : "",
      trace: typeof data.fields?.trace?.stringValue === "string" ? data.fields.trace.stringValue : "",
      history,
      lastActiveAt: Number(data.fields?.lastActiveAt?.integerValue) || 0,
      facts: parseJson<Fact[]>(data.fields?.facts?.stringValue, []).filter((f) => f && typeof f.id === "string" && typeof f.text === "string"),
      mood: { ...CALM, ...parseJson<Partial<Mood>>(data.fields?.mood?.stringValue, {}) } as Mood,
      story: typeof data.fields?.story?.stringValue === "string" ? data.fields.story.stringValue : "",
      needs: { ...START_NEEDS, ...parseJson<Partial<Needs>>(data.fields?.needs?.stringValue, {}) } as Needs,
      ratings: parseJson<Rating[]>(data.fields?.ratings?.stringValue, []).filter((r) => r && typeof r.text === "string" && Number.isInteger(r.stars)),
      worn: parseJson<Worn[]>(data.fields?.worn?.stringValue, []).filter((w) => w && isOutfit(w.outfit) && Number.isFinite(w.at)),
    };
  } catch {
    return EMPTY_MEMORY();
  }
}

async function persistMemory(uid: string, token: string, summary: string, trace: string, history: Msg[], mind?: { facts: Fact[]; mood: Mood; story: string }, body?: { needs?: Needs; ratings?: Rating[] }) {
  try {
    const fields = ["summary", "trace", "history", "lastActiveAt", ...(mind ? ["facts", "mood", "story"] : []), ...(body?.needs ? ["needs"] : []), ...(body?.ratings ? ["ratings"] : [])];
    const updateMask = fields.map((f) => `updateMask.fieldPaths=${f}`).join("&");
    const response = await fetch(`https://firestore.googleapis.com/v1/${documentName(uid)}?${updateMask}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: {
          summary: { stringValue: summary.slice(-6000) },
          trace: { stringValue: trace.slice(-10000) },
          history: { stringValue: JSON.stringify(history.slice(-40)) },
          lastActiveAt: { integerValue: String(Date.now()) },
          ...(mind ? {
            facts: { stringValue: JSON.stringify(mind.facts) },
            mood: { stringValue: JSON.stringify(mind.mood) },
            story: { stringValue: mind.story.slice(0, 1500) },
          } : {}),
          ...(body?.needs ? { needs: { stringValue: JSON.stringify(body.needs) } } : {}),
          ...(body?.ratings ? { ratings: { stringValue: JSON.stringify(body.ratings.slice(-30)) } } : {}),
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) console.error("[RIN MEMORY WRITE]", response.status, await response.text());
  } catch (error) {
    console.error("[RIN MEMORY WRITE FAILED]", error);
  }
}

/** Saves only what she wears, so picking an outfit never touches the conversation being written at the same time. */
async function saveWorn(uid: string, token: string, worn: Worn[]) {
  try {
    const response = await fetch(`https://firestore.googleapis.com/v1/${documentName(uid)}?updateMask.fieldPaths=worn`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { worn: { stringValue: JSON.stringify(worn) } } }),
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) console.error("[RIN WORN WRITE]", response.status);
    return response.ok;
  } catch (error) {
    console.error("[RIN WORN WRITE FAILED]", error);
    return false;
  }
}

const TEASING_FACES = ["teasing-1", "teasing-2", "teasing-3", "flustered-teasing"];

/** Background pass: asks the model how the story, mood and memory change after this exchange. Returns undefined on failure. */
async function reflect(input: { story: string; facts: Fact[]; mood: Mood; recent: Msg[] }) {
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        models: ["deepseek/deepseek-v4.1-flash-1017", "qwen/qwen3.8-27b"], // memory/mood bookkeeping stays on DeepSeek whatever RIN_MODEL is
        messages: [{ role: "user", content: reflectionPrompt(input) }],
        temperature: 0.2,
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) { console.error("[RIN REFLECT]", response.status); return undefined; }
    const data = parseReflection(String((await response.json()).choices?.[0]?.message?.content ?? ""));
    if (!data) { console.error("[RIN REFLECT] unreadable"); return undefined; }
    return {
      story: data.story ?? input.story,
      mood: stepMood(input.mood, data.mood ?? null),
      facts: applyFactOps(input.facts, data.memory),
      body: data.body,
    };
  } catch (error) {
    console.error("[RIN REFLECT FAILED]", error);
    return undefined;
  }
}

export async function GET(req: Request) {
  const verified = await requireFirebaseUser(req, { deniedMessage: RIN_PRIVATE_MESSAGE });
  if (verified.error) return verified.error;
  if (!verifyRinSession(req, verified.user.uid)) return NextResponse.json({ error: "Your Rin session has expired. Unlock Rin again." }, { status: 401 });
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const memory = await readMemory(verified.user.uid, token);
  return NextResponse.json({ messages: memory.history, lastActiveAt: memory.lastActiveAt, idleExpression: moodFace(decayMood(memory.mood)), needs: driftNeeds(memory.needs), wearing: memory.worn.at(-1) ?? null });
}

/** He rates one of her replies (1-5 stars; she learns his taste from it), or changes what she wears. */
export async function PATCH(req: Request) {
  const verified = await requireFirebaseUser(req, { deniedMessage: RIN_PRIVATE_MESSAGE });
  if (verified.error) return verified.error;
  if (!verifyRinSession(req, verified.user.uid)) return NextResponse.json({ error: "Your Rin session has expired. Unlock Rin again." }, { status: 401 });
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const body = await req.json().catch(() => null);
  if (isOutfit(body?.outfit)) {
    const { worn } = await readMemory(verified.user.uid, token);
    const saved = await saveWorn(verified.user.uid, token, wear(worn, body.outfit, body.by === "her" ? "her" : "him"));
    return NextResponse.json({ ok: saved }, { status: saved ? 200 : 502 });
  }
  const stars = Number(body?.stars), content = typeof body?.content === "string" ? body.content : "";
  if (!Number.isInteger(stars) || stars < 1 || stars > 5 || !content || content.length > 8000) return NextResponse.json({ error: "Invalid rating." }, { status: 400 });
  const memory = await readMemory(verified.user.uid, token);
  const history = memory.history.map((m) => (m.role === "assistant" && m.content === content ? { ...m, rating: stars } : m));
  const ratings = [...memory.ratings.filter((r) => r.text !== content.slice(0, 400)), { stars, text: content.slice(0, 400), at: Date.now() }];
  await persistMemory(verified.user.uid, token, memory.summary, memory.trace, history, undefined, { ratings });
  return NextResponse.json({ ok: true });
}

/** Start fresh: clears the conversation and its story, keeps long-term facts; mood back to calm. */
export async function DELETE(req: Request) {
  const verified = await requireFirebaseUser(req, { deniedMessage: RIN_PRIVATE_MESSAGE });
  if (verified.error) return verified.error;
  if (!verifyRinSession(req, verified.user.uid)) return NextResponse.json({ error: "Your Rin session has expired. Unlock Rin again." }, { status: 401 });
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const memory = await readMemory(verified.user.uid, token);
  await persistMemory(verified.user.uid, token, memory.summary, "", [], { facts: memory.facts, mood: CALM, story: "" });
  return NextResponse.json({ ok: true });
}

export async function POST(req: Request) {
  const verified = await requireFirebaseUser(req, { deniedMessage: RIN_PRIVATE_MESSAGE });
  if (verified.error) return verified.error;
  if (!verifyRinSession(req, verified.user.uid)) {
    return NextResponse.json({ error: "Your Rin session has expired. Unlock Rin again." }, { status: 401 });
  }

  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  try {
    const body = await req.json();
    const greeting = body?.greeting === true;
    const messages = greeting ? [] : body?.messages;
    if (!greeting && (!Array.isArray(messages) || messages.length < 1 || messages.length > 30 ||
        messages.some((message: any) => !message || !["user", "assistant"].includes(message.role) ||
          typeof message.content !== "string" || message.content.length > 8000) ||
        JSON.stringify(messages).length > 100000)) {
      return NextResponse.json({ error: "Invalid conversation. Please shorten your message and try again." }, { status: 400 });
    }
    if (!process.env.OPENROUTER_API_KEY) {
      return NextResponse.json({ error: "The AI provider is not configured." }, { status: 503 });
    }

    const memory = await readMemory(verified.user.uid, token);
    // What he sees is the truth: if it is not what she last remembers putting on, she changed in between.
    const shown = body?.scene?.outfit, locked = body?.scene?.outfitLocked === true;
    const worn = isOutfit(shown) && memory.worn.at(-1)?.outfit !== shown ? wear(memory.worn, shown, locked ? "him" : "her") : memory.worn;
    const comfortable = isComfortable(worn);
    const scene = describeScene(body?.scene, comfortable);
    const roleplay = typeof body?.roleplay === "string" ? body.roleplay.trim().slice(0, 1500) : "";

    // Rin speaks first only when the user has been away long enough (or has never talked to her).
    if (greeting && !roleplay && memory.history.length && memory.lastActiveAt && Date.now() - memory.lastActiveAt < GREETING_AFTER_MS) {
      return NextResponse.json({ skipped: true });
    }
    const localTime = typeof body?.localTime === "string" && /^\d{2}:\d{2}$/.test(body.localTime) ? body.localTime : null;
    const weekday = WEEKDAYS.includes(body?.weekday) ? body.weekday : null;
    const localDate = typeof body?.localDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.localDate) ? body.localDate : null;
    const hour = localTime ? Number(localTime.slice(0, 2)) : null;
    // She gets up early: if he opens the space after 7 in the morning, she has already showered.
    const earlyShower = greeting && !roleplay && hour !== null && hour >= 7 && hour < 12 && Date.now() - memory.lastActiveAt > 5 * 3_600_000 && !showeredNow(memory.needs, localDate, hour);
    const greetingNote = roleplay
      ? "He has just set up the roleplay scene described below. You speak first: open the scene in character with a short *action* that sets the moment and your first line. Two to four sentences. Do not mention this note."
      : memory.history.length
      ? `The user has just come back to your private space after ${awayText(memory.lastActiveAt)} away${localTime ? `; it is ${localTime}${weekday ? ` on ${weekday}` : ""} for them` : ""}. ${earlyShower ? "You woke up before him and already showered this morning. " : ""}You speak first: write a short, natural message welcoming them back that fits the time of day (for example good morning, or a late-night hello). One to three sentences. You may lightly pick up something from your last conversation if it fits. Ask at most one question. Do not mention timestamps or this note.`
      : `This is the very first time the user opens your private space${localTime ? `; it is ${localTime} for them` : ""}. You speak first: introduce yourself warmly as Rin in one to three sentences, fitting the time of day, and invite them to talk. Do not mention this note.`;
    const conversation = greeting
      ? [...memory.history.slice(-20).map(({ role, content }) => ({ role, content })), { role: "system" as const, content: greetingNote }]
      : (messages as Msg[]).slice(-20).map(({ role, content }) => ({ role, content }));
    const mood = decayMood(memory.mood);
    // Time moves her body on; talking to him eases how much she missed him.
    const drifted = earlyShower ? markShower(driftNeeds(memory.needs), localDate, hour) : driftNeeds(memory.needs);
    const needs = greeting ? drifted : { ...drifted, missing: Math.max(0, drifted.missing - 30) };
    const system = `${RIN_PERSONA}

You and the user are close, and this is your shared private space: when he compliments you, flirts, or comments on how you look or what you are wearing, enjoy it and answer in character. Do not deflect, lecture or change the subject. Do not call yourself Espresso.
You are also genuinely capable: help with thinking, planning, creative work, technical questions and everyday things, in your own voice.
Use the language he is currently using. Never claim to remember something that is not below or in this conversation.

${mindSection({ story: memory.story, facts: memory.facts, mood, needs: roleplay ? undefined : needs, hour, date: localDate, ratings: memory.ratings })}${memory.summary ? `
OLDER NOTES: ${memory.summary}` : ""}${!memory.story && memory.trace ? `
EARLIER CONVERSATION NOTES:
${memory.trace.slice(-3000)}` : ""}${roleplay ? `
ROLEPLAY MODE (he set this up; stay in it until he ends it):
Scenario: ${roleplay}
Play your part in this scenario. You are Rin with your own looks unless the scenario gives you another role or name. Here the HOW YOU TALK limit on length does not apply: write long, immersive replies like a good roleplay partner, usually four to seven paragraphs. Mix *italic narration* of what you do, feel and notice (the room, light, sounds, smells, his body language, small physical details) with your spoken lines. React to everything he does, show your inner thoughts in your actions, and keep the story moving: add events, complications and choices, and end on a moment that invites his next move rather than a question. Never write his actions, words or feelings for him. Stay in the scene: do not break character or call it roleplay unless he writes in (OOC) or ends it. If the scene calls for a different outfit, use an outfit tag. Things that happen in the scene are imaginary, not facts about him.` : ""}${scene ? `
CURRENT SCENE (exactly what the user sees on screen right now; treat it as true):
${scene}
Your narration must match it (the clothes you move in, the room around you), but do not describe the whole outfit in every reply.` : ""}
${wornSection(worn)}`;

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        // OpenRouter tries these in order, so a wrong or unavailable first ID falls back to the old model.
        // Two minds he can switch between in the menu: a large model that writes richer people, and the small uncensored one.
        models: body?.mind === "cydonia" ? [CYDONIA] : [process.env.RIN_MODEL || "deepseek/deepseek-v4.1-flash-1017", CYDONIA],
        reasoning: { enabled: false }, // she answers from feeling; hidden thinking only makes him wait
        frequency_penalty: 0.4, // smaller roleplay models repeat whole phrases; this nudges them to vary
        presence_penalty: 0.3,
        messages: [{ role: "system", content: system }, ...conversation, ...(greeting || roleplay ? [] : [{ role: "system", content: STYLE_REMINDER }])],
        temperature: 0.95,
        min_p: 0.05, // drops nonsense words, so the higher temperature stays coherent
      }),
      signal: AbortSignal.timeout(55000),
    });

    if (!response.ok) {
      const detail = await response.text();
      console.error("[RIN OPENROUTER ERROR]", response.status, detail);
      return NextResponse.json({ error: response.status === 429 ? "Rin is a little busy. Try again shortly." : "Rin couldn't reach the AI provider. Please try again." }, { status: response.status === 429 ? 429 : 502 });
    }

    const result = await response.json();
    console.log("[RIN MODEL]", result.model);
    const rawReply = result.choices?.[0]?.message?.content;
    console.log("[RIN MODEL]", result.model ?? "unknown", result.provider ?? "");
    // The chat shows plain text and *actions* only, so **bold** markers are dropped before parsing.
    const cleanReply = (typeof rawReply === "string" ? rawReply : "").replace(/\*\*([^*\n]+)\*\*/g, "$1");
    const parsed = parseDirectives(cleanReply.trim());
    const reply = parsed.text;
    if (!reply) {
      return NextResponse.json({ error: "Rin returned an empty response. Please try again." }, { status: 502 });
    }

    const lastUser = [...messages].reverse().find((message: any) => message.role === "user")?.content || "";
    const userMessages = greeting ? [] : (messages as { role: string; content: string }[]).filter((m) => m.role === "user").map((m) => m.content);
    // What he asks for by name wins over whatever she tagged; "get dressed" after a shower never means the shower again.
    const undressed = (id: unknown) => id === "shower" || id === "towel";
    const named = greeting ? undefined : askedOutfit(lastUser);
    if (named) parsed.outfit = named;
    else if (!greeting && undressed(shown) && asksToDress(lastUser) && (!parsed.outfit || undressed(parsed.outfit))) parsed.outfit = hour !== null && (hour >= 21 || hour < 6) ? "pajamas" : "casual";
    // She sometimes describes changing clothes but forgets the tag; her words (or his, describing her) still count.
    const described = !parsed.outfit && !greeting ? (shown === "towel" && towelCameOff(reply) ? "shower" : inferOutfit(reply, lastUser)) : undefined;
    if (described) parsed.outfit = described;
    const gateCtx = { greeting, roleplay: Boolean(roleplay), userMessages, scene: body?.scene, localTime, described: Boolean(described), showered: showeredNow(needs, localDate, hour), recent: greeting ? [] : [...(messages as { content: string }[]).slice(-10).map((m) => m.content), reply] };
    const { outfit, room } = gateChoices(parsed, gateCtx);
    // What she'd actually be wearing right now if he hadn't locked her outfit -- shown as a hint, never applied while locked.
    // Only recomputed when something actually proposes a change this turn; otherwise she's still wearing
    // whatever the client last confirmed as the real baseline (echoed back so "Auto" never goes stale).
    const sceneObj = (body?.scene && typeof body.scene === "object" ? body.scene : {}) as Record<string, unknown>;
    let suggestedOutfit: WardrobeId | undefined = parsed.outfit ? gateChoices(parsed, { ...gateCtx, scene: { ...sceneObj, outfitLocked: false } }).outfit : undefined;
    if (!suggestedOutfit) {
      const knownAuto = typeof sceneObj.autoOutfit === "string" ? sceneObj.autoOutfit : undefined;
      if (knownAuto && (WARDROBE as readonly string[]).includes(knownAuto)) suggestedOutfit = knownAuto as WardrobeId;
    }
    // One state per reply: Rin's own face/pose first, else a reaction to what the user said.
    const reaction = greeting ? null : deriveRinState(lastUser, reply);
    // Face priority: Rin's own choice > a clear reaction to his message > her current mood (never a blank reset).
    // If she didn't tag a face, read her own words: a flirty or dirty reply gets a teasing face and maybe a seduce pose.
    const seductive = !greeting && (DIRTY.test(reply) || /seduc|kiss|naughty|bit(e|ing) (my|your) lip|closer to you/i.test(reply));
    const provoked = !greeting && (Boolean(body?.scene?.touches?.length) || DIRTY.test(lastUser) || /\b(flirt|kiss|sexy|hot|cute|beautiful|gorgeous|pretty|blush|shy|peel|hug|touch|strok)|สวย|น่ารัก|จูบ|กอด/i.test(lastUser));
    const settle = (face?: string) => settleFace(face, comfortable && !outfit, provoked);
    const expression = settle(parsed.expression
      ?? (seductive ? TEASING_FACES[Math.floor(Math.random() * TEASING_FACES.length)] : reaction && reaction.expression !== "neutral" ? reaction.expression : moodFace(mood)));
    const pose = parsed.pose;
    const reactionPose = pose ? undefined : seductive ? `seduce-${1 + Math.floor(Math.random() * 3)}` : reaction?.reactionPose ?? undefined;
    const exchange = greeting ? `Rin (spoke first): ${reply.slice(0, 500)}` : `You: ${lastUser.slice(0, 350)}\nRin: ${reply.slice(0, 500)}`;
    const trace = [memory.trace, exchange].filter(Boolean).join("\n\n").slice(-10000);
    const lastUserMessage = [...messages].reverse().find((message: any) => message.role === "user");
    const history = [...memory.history, ...(lastUserMessage ? [{ role: "user" as const, content: lastUserMessage.content }] : []), { role: "assistant" as const, content: reply }].slice(-40);
    // After the reply is sent: update the story, mood and long-term memory in the background.
    after(async () => {
      const reflected = greeting ? undefined : await reflect({ story: memory.story, facts: memory.facts, mood, recent: history.slice(-6) });
      // In roleplay only the story moves on; nothing imaginary becomes a fact about him or changes her real mood.
      const mind = reflected && roleplay ? { ...reflected, facts: memory.facts, mood } : reflected;
      const events = Array.isArray(reflected?.body) ? reflected.body : [];
      const bathed = applyBodyEvents(needs, events);
      const nextNeeds = roleplay ? needs : outfit === "towel" || outfit === "shower" || events.includes("showered") ? markShower(bathed, localDate, hour) : bathed;
      await persistMemory(verified.user.uid, token, memory.summary, trace, history, mind, { needs: nextNeeds });
      // She has reacted to his pick by now; a change she made in this reply is remembered too.
      const now = (outfit ? wear(worn.map((w) => ({ ...w, told: true })), outfit, locked ? "him" : "her") : worn).map((w, i, log) => ({ ...w, told: true, ...(!greeting && !outfit && i === log.length - 1 ? { used: Math.min(3, (w.used ?? 0) + 1) } : {}) }));
      // Skipped if he picked something else while she was writing: his newer pick stays.
      const before = JSON.stringify(memory.worn);
      if (JSON.stringify(now) !== before && JSON.stringify((await readMemory(verified.user.uid, token)).worn) === before) await saveWorn(verified.user.uid, token, now);
    });

    return NextResponse.json({ text: reply, needs, ...(outfit ? { outfit } : {}), ...(suggestedOutfit ? { suggestedOutfit } : {}), ...(expression ? { expression } : {}), ...(pose ? { pose } : {}), ...(reactionPose ? { reactionPose } : {}), ...(room ? { room } : {}), ...(parsed.beats.length > 1 ? { beats: parsed.beats.map((b) => ({ ...b, expression: settle(b.expression) })) } : {}) });
  } catch (error) {
    console.error("[RIN CHAT ERROR]", error);
    return NextResponse.json({ error: "Rin's reply couldn't be completed. Please try again." }, { status: 500 });
  }
}
