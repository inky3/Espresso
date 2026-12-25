export type ReplyBeat = { text: string; expression?: string; pose?: string };
type Cue = { at: number; end: number; beat?: ReplyBeat };

// Keep the complete message in history. Only the visible character count changes.
export function planDelivery(beats: ReplyBeat[]) {
  const cues: Cue[] = [];
  const segmenter = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("th", { granularity: "word" }) : null;
  let at = 0;
  let end = 0;
  for (const beat of beats) {
    const pieces = segmenter
      ? Array.from(segmenter.segment(beat.text), part => part.segment)
      : beat.text.split(/(\s+)/);
    let first = true;
    if (cues.length) at += 240;
    for (const piece of pieces) {
      end += piece.length;
      if (!piece.trim()) {
        if (piece.includes("\n")) at += 120;
        continue;
      }
      if (!first && /^[.,!?…*。！？]+$/.test(piece)) {
        cues[cues.length - 1].end = end;
      } else {
        cues.push({ at, end, beat: first ? beat : undefined });
        first = false;
        at += 76;
      }
      if (/[.!?…。！？]$/.test(piece)) at += 150;
    }
  }
  const scale = Math.min(1, 8000 / Math.max(1, at));
  for (const cue of cues) cue.at *= scale;
  return { cues, duration: Math.max(500, at * scale + 250) };
}
