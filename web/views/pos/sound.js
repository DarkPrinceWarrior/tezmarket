let sharedAudioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function playScannerBeep(kind = 'ok', muted = false) {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const tone = (freq, startOffset, duration, type = 'sine', gainVal = 0.12) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + startOffset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (kind === 'expired') {
      // Urgent double low error tone for AFDA expired medicine block
      tone(280, 0, 0.16, 'sawtooth', 0.14);
      tone(210, 0.2, 0.24, 'sawtooth', 0.16);
    } else if (kind === 'catalog') {
      // Warm two-note chime for 25k Kabul master catalog hit
      tone(880, 0, 0.07, 'triangle', 0.11);
      tone(1174, 0.08, 0.11, 'triangle', 0.11);
    } else if (kind === 'cash') {
      tone(1046, 0, 0.06, 'sine', 0.1);
      tone(1568, 0.07, 0.1, 'sine', 0.1);
    } else {
      // Crisp high XB-8505 HID beep
      tone(1480, 0, 0.075, 'sine', 0.12);
    }
  } catch {
    // ignore WebAudio errors in headless environments
  }
}
