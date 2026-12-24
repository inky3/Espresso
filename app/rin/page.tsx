'use client';
import OwnerGate from "../owner-gate";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { onAuthStateChanged, signInAnonymously, User } from "firebase/auth";
import { auth } from "@/lib/firebase";
import RinStage, { SUPPORTED_EXPRESSIONS, SUPPORTED_OUTFITS, SUPPORTED_POSES, type TimeMode } from "./rin-stage";
import { RIBBON_MS, TOUCH_REACTIONS, type TouchId, type TouchKind, type TouchZone } from "@/lib/rin/touch";
import { QUIET_POSES, isNightAt, outfitArt, POSE_IDS, roomFor, ROOMS, type PoseId, type RoomId } from "@/lib/rin/scene";
import { sleepiness, type Needs } from "@/lib/rin/mind";

/** *Narration* keeps its asterisks and is dim italic; her spoken words are bright gold. */
function renderMessage(content: string, hers = true) {
  // While a reply is still being typed out, narration that is not closed yet already counts as narration.
  return content.split(/(\*[^*\n]+(?:\*|$))/g).map((part, index) =>
    part.length > 1 && part.startsWith("*")
      ? <span key={index} className="italic text-zinc-400">{part}</span>
      : hers ? <span key={index} className="font-medium text-[#f7dc98]">{part}</span> : part,
  );
}

/** His local date, YYYY-MM-DD; her shower ticks reset when it changes. */
const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const SCENE_KEY = "rin-scene";
/** The scene (room, outfit, face) as it was left, so a refresh picks up where things were. */
function savedScene(): { room?: RoomId; outfit?: string; expression?: string; manualOutfit?: string; roomLocked?: boolean } {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SCENE_KEY) || "{}");
    return {
      room: ROOMS.some((r) => r.id === saved.room) ? saved.room : undefined,
      outfit: SUPPORTED_OUTFITS.some((o) => o.id === saved.outfit) ? saved.outfit : undefined,
      expression: typeof saved.expression === "string" ? saved.expression : undefined,
      manualOutfit: SUPPORTED_OUTFITS.some((o) => o.id === saved.manualOutfit) ? saved.manualOutfit : undefined,
      roomLocked: saved.roomLocked === true,
    };
  } catch {
    return {};
  }
}

function RinPage() {
  const [user, setUser] = useState<User | null>(null);
  const [pin, setPin] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [locking, setLocking] = useState(false);
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; content: string; rating?: number }[]>([]);
  const [needs, setNeeds] = useState<Needs | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [chatError, setChatError] = useState("");
  const [characterExpression, setCharacterExpression] = useState(() => savedScene().expression ?? "neutral");
  const [manualExpression, setManualExpression] = useState("");
  const [manualPose, setManualPose] = useState<PoseId | null>(null);
  const [characterOutfit, setCharacterOutfit] = useState(() => savedScene().outfit ?? "casual");
  const [manualOutfit, setManualOutfit] = useState(() => savedScene().manualOutfit ?? "");
  // What she'd actually be wearing right now, context-wise -- shown as a hint even while locked.
  const [suggestedOutfit, setSuggestedOutfit] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  // What she says at once when he touches her.
  const [touchLine, setTouchLine] = useState("");
  const [timeMode, setTimeMode] = useState<TimeMode>("auto");
  // Which AI model speaks as Rin.
  const [mind, setMind] = useState(() => { try { return window.localStorage.getItem("rin-mind") || ""; } catch { return ""; } });
  const pickMind = (value: string) => {
    setMind(value);
    try { window.localStorage.setItem("rin-mind", value); } catch { /* not remembered */ }
  };
  const [room, setRoom] = useState<RoomId>(() => savedScene().room ?? "kitchen");
  const [roomLocked, setRoomLocked] = useState(() => savedScene().roomLocked ?? false);

  useEffect(() => {
    try {
      window.localStorage.setItem(SCENE_KEY, JSON.stringify({ room, outfit: characterOutfit, expression: characterExpression, manualOutfit, roomLocked }));
    } catch { /* storage unavailable: the scene just won't be remembered */ }
  }, [room, characterOutfit, characterExpression, manualOutfit, roomLocked]);
  // Latest manual picks, read when a reply arrives (the user may have changed them while Rin was thinking).
  // Roleplay: a scene he sets up; sent with every message until he ends it.
  const [roleplay, setRoleplay] = useState(() => { try { return window.localStorage.getItem("rin-roleplay") || ""; } catch { return ""; } });
  const [sceneDraft, setSceneDraft] = useState<string | null>(null);
  const roleplayRef = useRef(roleplay);
  useEffect(() => {
    roleplayRef.current = roleplay;
    try { if (roleplay) window.localStorage.setItem("rin-roleplay", roleplay); else window.localStorage.removeItem("rin-roleplay"); } catch { /* not remembered */ }
  }, [roleplay]);
  const manualRef = useRef({ expression: "", pose: null as PoseId | null, outfit: "" });
  useEffect(() => {
    manualRef.current = { expression: manualExpression, pose: manualPose, outfit: manualOutfit };
  }, [manualExpression, manualPose, manualOutfit]);
  const [hopSignal, setHopSignal] = useState({ id: 0, strength: 1 });
  const [pose, setPose] = useState<PoseId | null>(null);
  const poseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const conversationEndRef = useRef<HTMLDivElement>(null);
  const hopTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const speakingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hop = (strength = 1) => setHopSignal((current) => ({ id: current.id + 1, strength }));
  const clearHops = () => {
    hopTimersRef.current.forEach(clearTimeout);
    hopTimersRef.current = [];
  };
  // Azur Lane-style: one hop as she starts speaking, then a smaller one on up to two later sentences.
  const speak = (text: string) => {
    clearHops();
    if (speakingTimerRef.current) clearTimeout(speakingTimerRef.current);
    setSpeaking(true);
    // Text-only speech animation: keep Rin moving while the reply is being read.
    const speakingDuration = Math.min(12_000, Math.max(1_800, text.length * 42));
    speakingTimerRef.current = setTimeout(() => setSpeaking(false), speakingDuration);
    hop(1);
    const sentences = text.split(/(?<=[.!?。！？])\s+/).filter(Boolean);
    let elapsed = 0;
    sentences.slice(0, 3).forEach((sentence, index) => {
      elapsed += Math.min(2400, Math.max(700, sentence.length * 45));
      if (index < 2 && index < sentences.length - 1) {
        hopTimersRef.current.push(setTimeout(() => hop(0.55), elapsed));
      }
    });
  };

  useEffect(() => {
    conversationEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending, chatOpen, touchLine]);

  useEffect(() => () => {
    hopTimersRef.current.forEach(clearTimeout);
    if (speakingTimerRef.current) clearTimeout(speakingTimerRef.current);
    if (poseTimerRef.current) clearTimeout(poseTimerRef.current);
    if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
  }, []);

  // A strong pose is a moment: show it briefly, then relax back to the normal stance.
  const strikePose = (next: PoseId, holdMs = 4500) => {
    if (poseTimerRef.current) clearTimeout(poseTimerRef.current);
    setPose(next);
    poseTimerRef.current = setTimeout(() => setPose(null), holdMs);
  };

  // Typing effect: the reply appears word by word; each beat (sentence group) can bring its own face or pose.
  const revealTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const revealingRef = useRef<{ index: number; text: string } | null>(null);
  const finishReveal = () => {
    revealTimersRef.current.forEach(clearTimeout);
    revealTimersRef.current = [];
    const pending = revealingRef.current;
    revealingRef.current = null;
    if (pending) setMessages((current) => current.map((m, i) => (i === pending.index ? { ...m, content: pending.text } : m)));
  };
  const deliver = (data: { text: string; outfit?: unknown; expression?: unknown; pose?: unknown; reactionPose?: unknown; room?: unknown; beats?: unknown; needs?: unknown }) => {
    finishReveal();
    if (data.needs && typeof data.needs === "object") setNeeds(data.needs as Needs);
    applyRinChoices(data);
    speak(data.text);
    const beats = (Array.isArray(data.beats) && data.beats.length ? data.beats : [{ text: data.text }]) as { text: string; expression?: string; pose?: string }[];
    let index = -1;
    setMessages((current) => { index = current.length; return [...current, { role: "assistant", content: "" }]; });
    revealingRef.current = { text: data.text, get index() { return index; } };
    const words = beats.reduce((n, b) => n + b.text.split(/\s+/).filter(Boolean).length, 0);
    const perWord = Math.min(70, Math.max(25, 5000 / Math.max(1, words)));
    let shown = "";
    let delay = 0;
    const at = (ms: number, fn: () => void) => revealTimersRef.current.push(setTimeout(fn, ms));
    beats.forEach((beat, i) => {
      if (i > 0) {
        delay += 300;
        at(delay, () => {
          const manual = manualRef.current;
          if (beat.expression && !manual.expression) setCharacterExpression(beat.expression);
          if (beat.pose && (POSE_IDS as readonly string[]).includes(beat.pose) && !manual.pose) strikePose(beat.pose as PoseId);
          hop(0.45);
        });
      }
      for (const piece of beat.text.split(/(\s+)/)) {
        shown += piece;
        if (!piece.trim()) continue;
        delay += perWord + (/[.!?。！？]$/.test(piece) ? 180 : 0);
        const snapshot = shown;
        at(delay, () => {
          setMessages((current) => current.map((m, j) => (j === index ? { ...m, content: snapshot.trimStart() } : m)));
        });
      }
    });
    at(delay + 50, finishReveal);
  };

  // Touching her: she reacts at once, and her next reply knows about it.
  const touchesRef = useRef<TouchId[]>([]);
  const touchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const calmFaceRef = useRef<string | null>(null);
  // Back to the face she had before, unless he picked another one meanwhile.
  const endTouch = () => {
    if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
    const calm = calmFaceRef.current;
    calmFaceRef.current = null;
    setTouchLine("");
    if (calm && !manualRef.current.expression) setCharacterExpression(calm);
  };
  const onTouch = (zone: TouchZone, kind: TouchKind) => {
    // Her words come first: no reactions over a reply that is on its way or being typed out.
    if (sending || (revealingRef.current && zone !== "ribbon")) return false;
    // The ribbon is offered while her reply is still being typed out: pulling it finishes the reply.
    if (revealingRef.current) finishReveal();
    const id = `${kind}-${zone}` as TouchId;
    const { face, pose: touchPose, lines } = TOUCH_REACTIONS[id];
    if (touchesRef.current.at(-1) !== id) touchesRef.current = [...touchesRef.current, id].slice(-4);
    setTouchLine((current) => { const fresh = lines.filter((line) => line !== current); return fresh[Math.floor(Math.random() * fresh.length)]; });
    if (!manualExpression) {
      calmFaceRef.current ??= characterExpression;
      setCharacterExpression(face === "teasing" ? `teasing-${1 + Math.floor(Math.random() * 3)}` : face);
    }
    if (touchPose) strikePose(touchPose);
    else setPose(null);
    hop(kind === "tap" ? 0.5 : 0.3);
    if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
    if (zone === "ribbon") {
      const say = (step: number) => {
        setTouchLine(lines[step]);
        touchTimerRef.current = setTimeout(() => (step + 1 < lines.length ? say(step + 1) : endTouch()), RIBBON_MS[step]);
      };
      say(0);
    } else touchTimerRef.current = setTimeout(endTouch, 5000);
    return true;
  };
  // A shy face passes: after half a quiet minute she is at ease again.
  useEffect(() => {
    if (sending || manualExpression || !/fluster|embarrass|unintended/.test(characterExpression)) return;
    const timer = setTimeout(() => setCharacterExpression("neutral"), 30_000);
    return () => clearTimeout(timer);
  }, [characterExpression, manualExpression, messages, sending]);

  // Left alone in her pajamas (or waiting for him in her After Dark set) she does something else every quiet 40 seconds.
  const cozyRef = useRef<PoseId | null>(null);
  useEffect(() => {
    const quiet = QUIET_POSES[characterOutfit];
    if (!quiet || pose || sending || speaking || draft || touchLine || manualPose || manualExpression) return;
    const timer = setTimeout(() => {
      const others = quiet.filter((p) => p !== cozyRef.current);
      cozyRef.current = others[Math.floor(Math.random() * others.length)];
      strikePose(cozyRef.current, 12_000);
    }, 40_000);
    return () => clearTimeout(timer);
  }, [characterOutfit, pose, sending, speaking, draft, touchLine, manualPose, manualExpression, messages]);

  const greetedRef = useRef(false);

  const currentScene = () => ({
    outfit: characterOutfit,
    room,
    roomLocked,
    time: timeMode === "auto" ? (isNightAt() ? "night" : "day") : timeMode,
    outfitLocked: Boolean(manualOutfit),
    // What she's really supposed to be wearing, regardless of what's displayed: while unlocked this is just
    // the displayed outfit; while locked it's the last confirmed baseline, so "Auto" always has somewhere real to snap to.
    autoOutfit: manualOutfit ? (suggestedOutfit || "casual") : characterOutfit,
  });

  // Applies what Rin chose for herself (outfit, face, pose). Returns the chosen face, if any.
  const repliesSincePoseRef = useRef(3);
  const applyRinChoices = (data: { outfit?: unknown; suggestedOutfit?: unknown; expression?: unknown; pose?: unknown; reactionPose?: unknown; room?: unknown }) => {
    const chosenOutfit = typeof data.outfit === "string" ? data.outfit : null;
    const chosenExpression = typeof data.expression === "string" ? data.expression : null;
    const manual = manualRef.current;
    if (typeof data.suggestedOutfit === "string") setSuggestedOutfit(data.suggestedOutfit);
    // The server only sends an outfit while one is locked if the user asked Rin to change; that ask becomes the new lock.
    if (chosenOutfit) {
      setCharacterOutfit(chosenOutfit);
      if (manual.outfit) setManualOutfit(chosenOutfit);
    }
    if (chosenExpression && !manual.expression) setCharacterExpression(chosenExpression);
    // Rin's own pose always plays; automatic reaction poses at most once every 3 replies, so she doesn't fidget.
    repliesSincePoseRef.current += 1;
    // Seduce reactions to her own flirty reply aren't rate-limited.
    const reaction = typeof data.reactionPose === "string" ? data.reactionPose : null;
    const wantedPose = typeof data.pose === "string" ? data.pose : reaction && (repliesSincePoseRef.current >= 3 || reaction.startsWith("seduce")) ? reaction : null;
    if (wantedPose && (POSE_IDS as readonly string[]).includes(wantedPose) && !manual.pose) {
      // Hold the pose while her reply is being typed out, not just a few seconds.
      const text = typeof (data as { text?: unknown }).text === "string" ? (data as { text: string }).text : "";
      strikePose(wantedPose as PoseId, Math.min(12_000, Math.max(4500, text.length * 50)));
      repliesSincePoseRef.current = 0;
    }
    if (typeof data.room === "string" && ROOMS.some((r) => r.id === data.room)) setRoom(data.room as RoomId);
    return chosenExpression;
  };

  // Changing her clothes is something that happens to her: it is saved in her memory, not only on this screen.
  const changeOutfit = async (value: string) => {
    // Auto puts her back in what she would wear by herself, or her everyday clothes.
    const outfit = value || suggestedOutfit || "casual";
    setManualOutfit(value);
    setCharacterOutfit(outfit);
    if (!roomLocked) setRoom((current) => roomFor(outfit, current) ?? current);
    hop(0.7);
    if (!user) return;
    const token = await user.getIdToken();
    const response = await fetch("/api/rin/chat", { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ outfit, by: value ? "him" : "her" }) }).catch(() => null);
    // Not lost if this fails: her next reply sees the outfit on screen and remembers it then.
    if (!response?.ok) console.warn("Rin's outfit could not be saved yet.");
  };

  // Loads the conversation, then lets Rin speak first if the user has been away for a while.
  const openSpace = async (current: User) => {
    const token = await current.getIdToken();
    let scene = currentScene();
    const historyResponse = await fetch("/api/rin/chat", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
    if (historyResponse.ok) {
      const historyData = await historyResponse.json();
      if (typeof historyData.idleExpression === "string" && !manualRef.current.expression) setCharacterExpression(historyData.idleExpression);
      if (historyData.needs && typeof historyData.needs === "object") setNeeds(historyData.needs as Needs);
      // She remembers what she has on, on any device; this browser's copy is only a head start.
      const wearing = historyData.wearing as { outfit?: string; by?: string } | null;
      const worn = SUPPORTED_OUTFITS.find((o) => o.id === wearing?.outfit)?.id;
      if (worn) {
        const locked = wearing?.by === "him";
        setCharacterOutfit(worn);
        setManualOutfit(locked ? worn : "");
        scene = { ...scene, outfit: worn, outfitLocked: locked, autoOutfit: locked ? "casual" : worn };
      }
      if (Array.isArray(historyData.messages)) setMessages(historyData.messages.filter((item: { role?: unknown; content?: unknown } | null) => item && (item.role === "user" || item.role === "assistant") && typeof item.content === "string"));
    }
    if (greetedRef.current) return;
    greetedRef.current = true;
    setSending(true);
    try {
      const now = new Date();
      const response = await fetch("/api/rin/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({
          greeting: true,
          mind,
          scene,
          ...(roleplayRef.current ? { roleplay: roleplayRef.current } : {}),
          localTime: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
          localDate: localDate(),
          weekday: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][now.getDay()],
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && typeof data.text === "string" && data.text.trim()) {
        deliver(data);
      }
    } catch { /* A missed greeting must never block the conversation. */ }
    finally {
      setSending(false);
    }
  };

  // Clears this conversation (she keeps what she knows about you) and lets her greet you again.
  const resetConversation = async (nextRoleplay: string) => {
    if (!user || sending) return;
    const token = await user.getIdToken();
    const response = await fetch("/api/rin/chat", { method: "DELETE", headers: { Authorization: "Bearer " + token } }).catch(() => null);
    if (!response?.ok) return;
    finishReveal();
    setMessages([]);
    roleplayRef.current = nextRoleplay;
    setRoleplay(nextRoleplay);
    setSceneDraft(null);
    greetedRef.current = false;
    await openSpace(user);
  };
  // He rates one of her replies; she learns his taste from it.
  const rate = async (index: number, stars: number) => {
    const message = messages[index];
    if (!user || !message || message.role !== "assistant") return;
    setMessages((current) => current.map((m, i) => (i === index ? { ...m, rating: stars } : m)));
    const token = await user.getIdToken();
    await fetch("/api/rin/chat", { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ content: message.content, stars }) }).catch(() => null);
  };
  const startFresh = () => { if (window.confirm("Start a fresh conversation? Rin keeps what she knows about you.")) void resetConversation(roleplay); };
  // Starting or ending a scene clears the conversation, so the scene and real life don't mix.
  const startRoleplay = () => { const text = (sceneDraft ?? "").trim(); if (text) void resetConversation(text); };
  const endRoleplay = () => { if (window.confirm("End the roleplay? This clears the scene's conversation.")) void resetConversation(""); };

  const openSpaceRef = useRef(openSpace);
  useEffect(() => {
    openSpaceRef.current = openSpace;
  });


  // A small greeting hop when the private space opens.
  useEffect(() => {
    if (!unlocked) return;
    const timer = setTimeout(() => setHopSignal((current) => ({ id: current.id + 1, strength: 0.8 })), 500);
    return () => clearTimeout(timer);
  }, [unlocked]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (current) => {
      if (current) {
        setUser(current);
        try {
          const token = await current.getIdToken();
          const response = await fetch("/api/rin/session", {
            headers: { Authorization: "Bearer " + token },
            cache: "no-store",
          });
          const data = await response.json();
          setUnlocked(Boolean(data.unlocked));
          if (data.unlocked) void openSpaceRef.current(current);
        } catch {
          setUnlocked(false);
        }
        setChecking(false);
      } else {
        try {
          await signInAnonymously(auth);
        } catch {
          setError("Could not establish a secure session. Please reload and try again.");
          setChecking(false);
        }
      }
    });
    return unsubscribe;
  }, []);

  async function unlock(event: FormEvent) {
    event.preventDefault();
    if (!user || !pin || busy) return;
    setBusy(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/rin/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ pin }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to unlock Rin.");
      setUnlocked(true);
      setPin("");
      void openSpace(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to unlock Rin.");
    } finally {
      setBusy(false);
    }
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !user || sending) return;
    setDraft("");
    setChatError("");
    const nextMessages = [...messages, { role: "user" as const, content: text }];
    setMessages(nextMessages);
    setSending(true);
    endTouch();
    const touches = touchesRef.current;
    try {
      finishReveal();
      const sentAt = Date.now();
      const token = await user.getIdToken();
      const response = await fetch("/api/rin/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({
          localTime: `${String(new Date().getHours()).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")}`,
          localDate: localDate(),
          ...(roleplayRef.current ? { roleplay: roleplayRef.current } : {}),
          messages: nextMessages.slice(-20),
          mind,
          scene: { ...currentScene(), touches },
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Rin couldn't reply.");
      if (typeof data.text !== "string" || !data.text.trim()) throw new Error("Rin returned an empty response.");
      // A beat to "think" before answering, so instant replies don't snap.
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, 900 - (Date.now() - sentAt))));
      touchesRef.current = [];
      deliver(data);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Message could not be sent.");
      setDraft((current) => current || text);
      setMessages((current) => current.filter((message, index) => !(index === current.length - 1 && message.role === "user" && message.content === text)));
    } finally {
      setSending(false);
    }
  }

  async function lock() {
    if (locking) return;
    setLocking(true);
    try {
      await fetch("/api/rin/session", { method: "DELETE" });
    } finally {
      setUnlocked(false);
      setPin("");
      setMessages([]);
      greetedRef.current = false;
      setCharacterExpression("neutral");
      setManualExpression("");
      setManualPose(null);
      setLocking(false);
    }
  }

  if (checking) {
    return <main className="min-h-[100dvh] bg-[#080808] text-zinc-500 grid place-items-center font-mono text-xs tracking-[0.2em]">ESTABLISHING PRIVATE SESSION…</main>;
  }

  return (
    <main className="relative h-[100dvh] overflow-y-auto overscroll-contain bg-[#080808] text-zinc-100 selection:bg-[#c9a85d]/30">
      {!unlocked ? (
        <div className="min-h-[100dvh] flex items-center justify-center px-5 py-10">
          <section className="w-full max-w-md">
            <p className="mb-4 font-mono text-[10px] uppercase tracking-[0.3em] text-[#D4AF37]/70">Espresso / Private Space</p>
            <form onSubmit={unlock} className="rounded-2xl border border-white/10 bg-[#101010] p-7 sm:p-9">
              <h1 className="text-3xl font-light tracking-tight">Rin</h1>
              <p className="mb-8 mt-2 text-sm text-zinc-500">Enter your private access PIN to continue.</p>
              <label htmlFor="rin-pin" className="mb-2 block font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">Access PIN</label>
              <input id="rin-pin" type="password" inputMode="numeric" autoComplete="current-password" value={pin} onChange={(event) => setPin(event.target.value)} className="w-full rounded-xl border border-white/10 bg-black px-4 py-3 text-lg tracking-[0.35em] outline-none focus:border-[#D4AF37]/60" />
              {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
              <button disabled={!pin || busy} className="mt-5 w-full rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-medium text-black transition-opacity hover:opacity-90 disabled:opacity-40">{busy ? "Checking…" : "Unlock Rin"}</button>
            </form>
            <p className="mt-6 text-center font-mono text-[10px] text-zinc-700">PRIVATE · SESSION-BOUND · LOCKABLE</p>
          </section>
        </div>
      ) : (
        <div className="mx-auto flex min-h-[100dvh] w-full max-w-[1600px] flex-col px-4 pb-4 pt-5 sm:px-7 sm:pt-7 lg:px-10">
          <header className="relative z-20 flex items-center justify-between border-b border-white/[0.07] pb-4">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.32em] text-[#c6a45b] sm:text-[10px]">Espresso <span className="px-1 text-zinc-700">/</span> Private Space</p>
              <p className="mt-1 text-xs text-zinc-500">A quieter corner, just for you.</p>
            </div>
            <div className="relative flex items-center gap-2">
            <button onClick={() => setMenuOpen((open) => !open)} aria-label="Scene controls" className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-zinc-400 transition-colors hover:border-white/25 hover:text-white">
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 5h14M3 10h14M3 15h14" /></svg>
            </button>
            <button onClick={lock} disabled={locking} className="rounded-full border border-white/10 px-4 py-2 text-[11px] text-zinc-400 transition-colors hover:border-white/25 hover:text-white disabled:opacity-50">{locking ? "Locking…" : "Lock space"}</button>
            {menuOpen && (
              <div className="absolute right-0 top-11 z-30 flex w-64 flex-col gap-2 rounded-2xl border border-white/10 bg-[#15151a] p-3 shadow-xl">
                <label htmlFor="rin-expression" className="sr-only">Character expression</label>
                <select id="rin-expression" value={manualPose ? `pose:${manualPose}` : manualExpression} onChange={(event) => {
                  const value = event.target.value;
                  if (value.startsWith("pose:")) {
                    setManualPose(value.slice(5) as PoseId);
                    hop(0.7);
                    return;
                  }
                  setManualPose(null);
                  setManualExpression(value);
                  // Applied locally: the state API only knows the original ten expressions.
                  setCharacterExpression(value || "neutral");
                  hop(0.7);
                }} className="w-full rounded-full border border-white/10 bg-[#111115] px-3 py-1.5 text-[11px] text-zinc-400 outline-none">
                  <option value="">Auto expression</option>
                  {SUPPORTED_EXPRESSIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                  <optgroup label="Poses">
                    {SUPPORTED_POSES.map((option) => <option key={option.id} value={`pose:${option.id}`}>{option.label}</option>)}
                  </optgroup>
                </select>
                <label htmlFor="rin-outfit" className="sr-only">Character outfit</label>
                <select id="rin-outfit" value={manualOutfit} onChange={(event) => void changeOutfit(event.target.value)} className="w-full rounded-full border border-white/10 bg-[#111115] px-3 py-1.5 text-[11px] text-zinc-400 outline-none">
                  <option value="">Auto outfit</option>
                  {SUPPORTED_OUTFITS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                </select>
                <label htmlFor="rin-room" className="sr-only">Room</label>
                <select
                  id="rin-room"
                  value={roomLocked ? room : "auto"}
                  onChange={(event) => {
                    if (event.target.value === "auto") return setRoomLocked(false);
                    setRoom(event.target.value as RoomId);
                    setRoomLocked(true);
                  }}
                  className="w-full rounded-full border border-white/10 bg-[#111115] px-3 py-1.5 text-[11px] text-zinc-400 outline-none"
                >
                  <option value="auto">Auto room</option>
                  {ROOMS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                </select>
                <label htmlFor="rin-time" className="sr-only">Time of day</label>
                <select id="rin-time" value={timeMode} onChange={(event) => setTimeMode(event.target.value as TimeMode)} className="w-full rounded-full border border-white/10 bg-[#111115] px-3 py-1.5 text-[11px] text-zinc-400 outline-none">
                  <option value="auto">Auto time</option>
                  <option value="day">Day</option>
                  <option value="night">Night</option>
                </select>
                <label htmlFor="rin-mind" className="sr-only">Rin&apos;s AI model</label>
                <select id="rin-mind" value={mind} onChange={(event) => pickMind(event.target.value)} className="w-full rounded-full border border-white/10 bg-[#111115] px-3 py-1.5 text-[11px] text-zinc-400 outline-none">
                  <option value="">Mind: DeepSeek (richer)</option>
                  <option value="cydonia">Mind: Cydonia (uncensored)</option>
                </select>
                <span className="mt-1 self-start rounded-full border border-emerald-400/20 bg-emerald-400/[0.06] px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.15em] text-emerald-300/80">Private</span>
              </div>
            )}
            </div>
          </header>

          <div className="grid flex-1 grid-cols-1 gap-4 py-4 lg:min-h-[calc(100dvh-110px)] lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)] lg:gap-6 lg:py-6">
            <section className={`relative isolate flex min-h-[calc(100dvh-112px)] flex-col overflow-hidden rounded-[28px] border border-white/[0.08] bg-[#111115] lg:min-h-0`}>
              <div className="absolute inset-0 overflow-hidden bg-[#140c08]">
                <RinStage
                  room={room}
                  outfit={characterOutfit}
                  expression={sending && !manualExpression ? "thinking" : characterExpression}
                  speaking={speaking}
                  listening={Boolean(draft.trim()) && !sending && !speaking}
                  pose={manualPose ?? (sending ? "chin" : pose)}
                  hopSignal={hopSignal}
                  timeMode={timeMode}
                  onTouch={onTouch}
                />
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(10,9,9,0.34)_0%,transparent_34%,transparent_76%,rgba(10,9,9,0.18)_100%),linear-gradient(0deg,rgba(8,8,9,0.78)_0%,transparent_38%,rgba(8,8,9,0.08)_100%)]" />
              </div>
              <div className="pointer-events-none absolute right-4 top-4 z-10 flex flex-col items-end gap-1.5">
                <div className="rounded-full border border-white/10 bg-black/60 px-3 py-1 text-[10px] text-zinc-300 backdrop-blur-sm">
                  Wearing: {SUPPORTED_OUTFITS.find((o) => o.id === outfitArt(characterOutfit))?.label ?? characterOutfit}
                </div>
                <div className="rounded-full border border-white/10 bg-black/60 px-3 py-1 text-[10px] text-zinc-300 backdrop-blur-sm">
                  Feeling: {SUPPORTED_EXPRESSIONS.find((e) => e.id === characterExpression)?.label ?? characterExpression}
                </div>
              </div>
              <div className="pointer-events-none relative z-10 flex flex-col gap-3 px-5 pt-5 sm:flex-row sm:items-start sm:justify-between sm:px-7 sm:pt-7">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.28em] text-zinc-500">Your companion</p>
                  <h1 className="mt-1 text-2xl font-light tracking-tight sm:text-3xl">Rin</h1>
                </div>
              </div>
              <div className="pointer-events-none relative z-10 mt-auto hidden bg-gradient-to-t lg:block from-[#0b0c0f] via-[#0b0c0f]/90 to-transparent px-5 pb-5 pt-24 sm:px-7 sm:pb-7">
                <p className="max-w-md text-sm font-light leading-relaxed text-zinc-300 sm:text-base">“There you are. Take your time — we don't have to rush.”</p>
                <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.2em] text-zinc-600">Character preview · Initial presentation</p>
              </div>
            </section>

            {/* On a phone the chat floats over her as bubbles; the gaps let touches through to her. */}
            <aside className={`pointer-events-none fixed inset-x-3 bottom-3 z-30 flex flex-col gap-2 *:pointer-events-auto lg:pointer-events-auto lg:static lg:z-auto lg:max-h-[calc(100dvh-140px)] lg:min-h-0 lg:gap-0 lg:overflow-hidden lg:rounded-[28px] lg:border lg:border-white/[0.12] lg:bg-[#101013]/[0.98] lg:p-7 ${chatOpen ? "max-lg:h-[56dvh]" : ""}`}>
              <div className="flex items-center justify-end gap-2 max-lg:order-1 max-lg:pointer-events-none! max-lg:*:pointer-events-auto lg:justify-between">
              <button type="button" onClick={() => setChatOpen((open) => !open)} aria-expanded={chatOpen} className="mr-auto rounded-full border border-[#c6a45b]/40 bg-black/70 px-4 py-1.5 text-[11px] text-[#d5bd88] backdrop-blur-md lg:hidden">{chatOpen ? "Hide" : "Show chat"}</button>
              <span className="hidden font-mono text-[9px] uppercase tracking-[0.25em] text-zinc-400 lg:block">Conversation</span>
              <div className={`${chatOpen ? "flex" : "hidden"} gap-2 max-lg:*:bg-black/70 max-lg:*:backdrop-blur-md lg:flex`}>
                {roleplay ? (
                  <button type="button" onClick={endRoleplay} disabled={sending} title={roleplay} className="rounded-full border px-3 py-1.5 text-[10px] transition-colors disabled:opacity-50 border-[#c6a45b]/40 text-[#d5bd88] hover:border-[#c6a45b]">Roleplay · End</button>
                ) : (
                  <button type="button" onClick={() => setSceneDraft((d) => (d === null ? "" : null))} disabled={sending} className="rounded-full border px-3 py-1.5 text-[10px] transition-colors disabled:opacity-50 border-white/10 text-zinc-400 hover:border-white/25 hover:text-white">Roleplay</button>
                )}
                <button type="button" onClick={() => setStatsOpen((open) => !open)} aria-expanded={statsOpen} className={`rounded-full border px-3 py-1.5 text-[10px] transition-colors ${statsOpen ? "border-[#c6a45b]/40 text-[#d5bd88]" : "border-white/10 text-zinc-400 hover:border-white/25 hover:text-white"}`}>Stats</button>
                <button type="button" onClick={startFresh} disabled={sending} className="rounded-full border px-3 py-1.5 text-[10px] transition-colors disabled:opacity-50 border-white/10 text-zinc-400 hover:border-white/25 hover:text-white">Start fresh</button>
              </div>
              </div>
              {statsOpen && needs && (
                <div className={`${chatOpen ? "grid" : "hidden"} grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-white/[0.07] bg-black/20 p-3 max-lg:bg-black/75 max-lg:backdrop-blur-md lg:mt-3 lg:grid`}>
                  {(() => { const s = needs.shower?.date === localDate() ? needs.shower : null; return (
                    <div className="col-span-2 flex gap-3 font-mono text-[9px] uppercase tracking-[0.15em] text-zinc-500">
                      <span>Morning shower {s?.morning ? "✓" : "✗"}</span><span>Night shower {s?.night ? "✓" : "✗"}</span>
                    </div>); })()}
                  {([
                    ["Energy", needs.energy],
                    ["Sleepy", sleepiness(needs, new Date().getHours())],
                    ["Hunger", needs.hunger],
                    ["Fresh", needs.fresh],
                    ["Missing you", needs.missing],
                    ["Desire", needs.desire],
                    ["Tipsy", needs.tipsy],
                  ] as const).map(([label, value]) => (
                    <div key={label}>
                      <div className="flex justify-between font-mono text-[9px] uppercase tracking-[0.15em] text-zinc-500"><span>{label}</span><span>{value}</span></div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.06]" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
                        <div className="h-full rounded-full bg-[#c6a45b]/70 transition-[width] duration-700" style={{ width: `${value}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {sceneDraft !== null && (
                <div className={`${chatOpen ? "flex" : "hidden"} flex-col gap-2 max-lg:rounded-xl max-lg:bg-black/75 max-lg:p-2 max-lg:backdrop-blur-md lg:mt-3 lg:flex`}>
                  <textarea value={sceneDraft} onChange={(e) => setSceneDraft(e.target.value)} rows={4} maxLength={1500} placeholder="Set the scene: where you are, who you both are, what's happening. e.g. We're on a beach holiday in Phuket at sunset, you're my girlfriend and we just checked into the hotel." className="w-full resize-none rounded-xl border border-white/10 bg-black/30 p-3 text-sm text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-[#c6a45b]/40" />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setSceneDraft(null)} className="rounded-full border px-3 py-1.5 text-[10px] transition-colors disabled:opacity-50 border-white/10 text-zinc-400 hover:text-white">Cancel</button>
                    <button type="button" onClick={startRoleplay} disabled={sending || !sceneDraft.trim()} className="rounded-full border px-3 py-1.5 text-[10px] transition-colors disabled:opacity-50 border-[#c6a45b]/40 bg-[#c6a45b]/10 text-[#d5bd88] hover:border-[#c6a45b]">Start scene</button>
                  </div>
                </div>
              )}
              <div className={`${chatOpen ? "flex" : "hidden"} min-h-0 flex-1 flex-col gap-3 overflow-y-auto max-lg:pointer-events-none! max-lg:mask-[linear-gradient(to_bottom,transparent,black_28px)] max-lg:pt-7 max-lg:*:first:mt-auto max-lg:*:*:pointer-events-auto lg:my-5 lg:flex lg:gap-4 lg:pr-1`} aria-live="polite">
                {messages.length === 0 ? (
                  <div className="flex h-full min-h-[180px] flex-col max-lg:hidden items-center justify-center text-center">
                    <div className="mb-4 grid h-11 w-11 place-items-center rounded-full border border-[#c6a45b]/20 bg-[#c6a45b]/[0.06] text-lg font-light text-[#d5bd88]">R</div>
                    <h2 className="text-base font-light text-zinc-200">Hey. I'm here.</h2>
                    <p className="mt-2 max-w-xs text-xs leading-6 text-zinc-500">Tell me what's on your mind. We can talk, plan, or figure something out together.</p>
                  </div>
                ) : messages.map((message, index) => (
                  <div key={index} className={message.role === "user" ? "flex justify-end" : "flex justify-start"}>
                    <div className={message.role === "user" ? "max-w-[88%] rounded-2xl rounded-br-md bg-[#c6a45b]/15 px-4 py-3 text-sm leading-6 text-zinc-100 max-lg:bg-[#4a3b1c]/85 max-lg:backdrop-blur-md" : "max-w-[92%] rounded-2xl rounded-bl-md border border-white/[0.07] bg-white/[0.035] px-4 py-3 whitespace-pre-wrap text-sm leading-6 text-zinc-200 max-lg:bg-[#121014]/80 max-lg:backdrop-blur-md"}>
                      {renderMessage(message.content, message.role === "assistant")}
                      {message.role === "assistant" && message.content && (
                        <div className="mt-1.5 flex gap-0.5" aria-label="Rate this reply">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button key={star} type="button" onClick={() => void rate(index, star)} aria-label={`${star} star${star > 1 ? "s" : ""}`} className={`text-xs leading-none transition-colors ${(message.rating ?? 0) >= star ? "text-[#c6a45b]" : "text-zinc-700 hover:text-zinc-400"}`}>★</button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {sending && <div className="flex justify-start"><div className="rounded-2xl border border-white/[0.07] bg-white/[0.035] px-4 py-3 text-xs text-zinc-500 max-lg:bg-[#121014]/80 max-lg:text-zinc-300">Rin is thinking…</div></div>}
                <div ref={conversationEndRef} />
              </div>
              {touchLine && <p role="status" className="self-center rounded-2xl border border-[#c6a45b]/30 bg-[#121014]/85 px-4 py-2.5 text-center text-sm leading-6 text-zinc-100 backdrop-blur-md lg:mb-3">{renderMessage(touchLine)}</p>}
              {chatError && <p role="alert" className="text-xs leading-5 text-red-400 max-lg:rounded-xl max-lg:bg-black/75 max-lg:px-3 max-lg:py-2 lg:mb-3">{chatError}</p>}
              <form onSubmit={sendMessage} className="flex items-end gap-2 rounded-2xl border border-white/10 bg-black/30 p-2 focus-within:border-[#c6a45b]/40 max-lg:order-2 max-lg:bg-[#101013]/85 max-lg:backdrop-blur-md">
                <textarea value={draft} onFocus={() => setChatOpen(true)} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && !window.matchMedia("(pointer: coarse)").matches) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} enterKeyHint="enter" rows={1} maxLength={8000} placeholder="Say something to Rin…" aria-label="Message Rin" className="max-h-32 min-h-11 flex-1 resize-y bg-transparent px-3 py-3 text-sm text-zinc-100 outline-none placeholder:text-zinc-600" />
                <button type="submit" disabled={!draft.trim() || sending} className="mb-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#c6a45b] text-black transition-opacity hover:opacity-90 disabled:opacity-30" aria-label="Send message">↑</button>
              </form>
              <p className="mt-3 hidden text-center font-mono text-[9px] uppercase tracking-[0.17em] text-zinc-700 lg:block">Private · Session-bound · Lockable</p>
            </aside>
          </div>
        </div>
      )}
    </main>
  );
}

export default function RinPrivatePage() {
  return (
    <OwnerGate space="rin" title="Espresso / Private space">
      <RinPage />
    </OwnerGate>
  );
}
