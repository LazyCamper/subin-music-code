let audioCtx = null;
const clipCache = new Map();
let usagiChordBuffer = null;
let usagiBufferPromise = null;

const USAGI_CLIPS = {
  puri: './assets/sounds/usagi-puri.mp3',
  ura: './assets/sounds/usagi-ura.mp3',
  iyaha: './assets/sounds/usagi-iyaha.mp3',
  haa: './assets/sounds/usagi-haa.mp3'
};

export function isUsagiTheme() {
  return document.documentElement.dataset.theme === 'usagi';
}

function getAudioContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

async function getUsagiChordBuffer(ctx) {
  if (usagiChordBuffer) return usagiChordBuffer;
  if (!usagiBufferPromise) {
    usagiBufferPromise = fetch(USAGI_CLIPS.puri)
      .then((res) => res.arrayBuffer())
      .then((buf) => ctx.decodeAudioData(buf))
      .then((decoded) => {
        usagiChordBuffer = decoded;
        return decoded;
      })
      .catch(() => null);
  }
  return usagiBufferPromise;
}

/**
 * Plays a Usagi voice clip when Usagi theme is active (or when forced).
 */
export function playUsagiEffect(name = 'puri', { force = false, volume = 0.7 } = {}) {
  if (!force && !isUsagiTheme()) return false;

  const keys = Object.keys(USAGI_CLIPS);
  const clipKey = name === 'random'
    ? keys[Math.floor(Math.random() * keys.length)]
    : name;
  const src = USAGI_CLIPS[clipKey];
  if (!src) return false;

  try {
    let audio = clipCache.get(clipKey);
    if (!audio) {
      audio = new Audio(src);
      audio.preload = 'auto';
      clipCache.set(clipKey, audio);
    }
    audio.pause();
    audio.currentTime = 0;
    audio.volume = volume;
    audio.play().catch(() => {});
    return true;
  } catch {
    return false;
  }
}

/**
 * Plays a chord harmony using Web Audio API.
 * In Usagi theme, pitch-shifts Usagi's voice sample across the chord's intervals.
 */
export async function playChord(midiNotes) {
  const ctx = getAudioContext();
  if (!ctx || !Array.isArray(midiNotes) || midiNotes.length === 0) return false;

  if (isUsagiTheme()) {
    const buffer = await getUsagiChordBuffer(ctx);
    if (buffer) {
      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.85, now);
      masterGain.connect(ctx.destination);

      // Anchor around F4 (MIDI 65) so playbackRate stays natural (~0.75x - 1.7x)
      const refMidi = 65;
      const noteGainLevel = 0.55 / Math.sqrt(midiNotes.length);

      midiNotes.forEach((midi, idx) => {
        const start = now + idx * 0.06;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.setValueAtTime(Math.pow(2, (midi - refMidi) / 12), start);

        const noteGain = ctx.createGain();
        const dur = Math.min(buffer.duration / source.playbackRate.value, 0.9);
        noteGain.gain.setValueAtTime(noteGainLevel, start);
        noteGain.gain.setValueAtTime(noteGainLevel, start + Math.max(0.05, dur - 0.12));
        noteGain.gain.exponentialRampToValueAtTime(0.001, start + dur);

        source.connect(noteGain);
        noteGain.connect(masterGain);
        source.start(start);
        source.stop(start + dur + 0.02);
      });
      return true;
    }
  }

  const now = ctx.currentTime;
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.35, now);
  masterGain.connect(ctx.destination);

  midiNotes.forEach((midi, idx) => {
    const start = now + idx * 0.045;
    const duration = 1.35;
    const freq = midiToFreq(midi);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const noteGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, start);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, start);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.15, start);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, start);
    filter.frequency.exponentialRampToValueAtTime(800, start + duration);

    noteGain.gain.setValueAtTime(0.0001, start);
    noteGain.gain.linearRampToValueAtTime(0.28 / Math.sqrt(midiNotes.length), start + 0.02);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(noteGain);
    noteGain.connect(masterGain);

    osc1.start(start);
    osc2.start(start);
    osc1.stop(start + duration + 0.05);
    osc2.stop(start + duration + 0.05);
  });

  return true;
}
