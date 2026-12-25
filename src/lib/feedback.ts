/** Bipe e vibração do scanner. Só roda no navegador, a partir de um toque/leitura. */
let audioCtx: AudioContext | null = null;

function tone(ctx: AudioContext, freq: number, start: number, duration: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + duration + 0.02);
}

export function scanFeedback(success: boolean) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(success ? [80, 40, 80] : [320]);
    }
    if (typeof window === "undefined" || !("AudioContext" in window)) return;
    audioCtx ??= new AudioContext();
    void audioCtx.resume();
    if (success) {
      tone(audioCtx, 880, 0, 0.12);
      tone(audioCtx, 1320, 0.14, 0.18);
    } else {
      tone(audioCtx, 220, 0, 0.45);
    }
  } catch {
    // feedback sonoro é opcional
  }
}
