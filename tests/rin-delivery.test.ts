import { test } from "node:test";
import assert from "node:assert/strict";
import { planDelivery } from "../lib/rin/delivery";
import { parseDirectives } from "../lib/rin/scene";
import { deriveRinState } from "../lib/rin/character-state";

test("distress outranks a greeting in English and Thai", () => {
  for (const text of ["hey, I'm not okay", "สวัสดี วันนี้เครียดมาก"]) {
    assert.equal(deriveRinState(text, "").expression, "concerned");
  }
  assert.equal(deriveRinState("hey", "").reactionPose, "wave");
});

test("a change in expression lands on the matching line", () => {
  const { text, beats } = parseDirectives("[[expression:thinking]]Wait.\n\n[[expression:happy]]\n\nI got it!");
  const { cues } = planDelivery(beats);
  const change = cues.find(c => c.beat?.expression === "happy")!;
  assert.equal(text, "Wait.\n\nI got it!");
  assert.equal(text.slice(0, change.end), "Wait.\n\nI");
  assert.ok(change.at >= 240);
  assert.equal(cues.at(-1)?.end, text.length);
});

test("Thai reveals progressively and preserves emoji", () => {
  const text = "วันนี้เหนื่อยมากเลยนะ☕️";
  const { cues } = planDelivery([{ text }]);
  assert.ok(cues.length > 2);
  assert.equal(cues.at(-1)?.end, text.length);
  assert.ok(!cues.some(c => text.slice(0, c.end).endsWith("☕")));
});

test("long replies retain the full text and finish within the time budget", () => {
  const text = "A long story. ".repeat(300).trim();
  const { duration, cues } = planDelivery([{ text }]);
  assert.ok(duration <= 8251);
  assert.equal(cues.at(-1)?.end, text.length);
  assert.ok(cues.every((cue, i) => !i || cue.at > cues[i - 1].at));
});
