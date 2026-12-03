let context: AudioContext | null = null;

/** Plays notes (Hz) one after another as soft bell tones. Silent if the browser has no Web Audio. */
function chime(notes: readonly number[], spacing: number, volume: number): void {
  if (typeof AudioContext === 'undefined') return;
  const ctx = (context ??= new AudioContext());
  const start = ctx.currentTime + 0.02;
  notes.forEach((hz, i) => {
    const at = start + i * spacing;
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    tone.type = 'triangle';
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
    tone.connect(gain).connect(ctx.destination);
    tone.start(at);
    tone.stop(at + 0.55);
  });
}

export const playObjectiveDone = (): void => chime([784, 1175], 0.09, 0.12);
export const playChapterDone = (): void => chime([523, 659, 784, 1047, 1319], 0.11, 0.14);
