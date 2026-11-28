// Tiny WebAudio effects: one oscillator blip per event, no files, no network. The AudioContext
// starts lazily on the first sound call (a user gesture has happened by then), and every call
// fails quietly where audio is unavailable.
export function createSounds() {
  let context = null;

  function ready() {
    if (context === null) {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return null;
      try {
        context = new Ctor();
      } catch {
        return null;
      }
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }

  function blip(frequency, duration, type, volume) {
    const audio = ready();
    if (audio === null) return;
    try {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
      osc.connect(gain).connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + duration);
    } catch {
      // Sound is polish, never a failure.
    }
  }

  return {
    corn() {
      blip(880, 0.12, 'triangle', 0.12);
    },
    hit() {
      blip(160, 0.25, 'sawtooth', 0.16);
    },
    stage() {
      blip(520, 0.3, 'square', 0.1);
    },
    flap() {
      blip(740, 0.1, 'triangle', 0.1);
    },
    dash() {
      blip(300, 0.16, 'square', 0.1);
    },
    flour() {
      blip(210, 0.3, 'triangle', 0.12);
    },
    tip() {
      blip(120, 0.2, 'square', 0.12);
    },
    end(escaped) {
      blip(escaped ? 660 : 110, 0.5, escaped ? 'triangle' : 'sawtooth', 0.14);
    },
  };
}
