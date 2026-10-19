/**
 * Nudge step 4: a soft two-note chime (brand.md §6), synthesised so there's no sound file to ship.
 * Off by default; only plays when enabled in settings.
 */
let ctx: AudioContext | null = null;

export async function playChime(volume = 0.3): Promise<void> {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") await ctx.resume();
  const start = ctx.currentTime;
  // E5 then A5: rising, friendly, short.
  [
    [659.25, 0],
    [880, 0.18],
  ].forEach(([freq, offset]) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq!;
    const t = start + offset!;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(t);
    osc.stop(t + 0.65);
  });
}
