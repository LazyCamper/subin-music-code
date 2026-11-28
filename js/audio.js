let audioCtx = null;
const clipCache = new Map();

const USAGI_CLIPS = {
  puri: './assets/sounds/usagi-puri.mp3',
  ura: './assets/sounds/usagi-ura.mp3',
  iyaha: './assets/sounds/usagi-iyaha.mp3',
  haa: './assets/sounds/usagi-haa.mp3',
  rhythm: './assets/sounds/usagi-rhythm.mp3',
  haq: './assets/sounds/usagi-haq.mp3',
  urayaha: './assets/sounds/usagi-urayaha.mp3'
};

let lastClipKey = null;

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

/**
 * Plays a Usagi voice clip when Usagi theme is active (or when forced).
 */
export function playUsagiEffect(nameOrList = 'random', { force = false, volume = 0.7 } = {}) {
  if (!force && !isUsagiTheme()) return false;

  const allKeys = Object.keys(USAGI_CLIPS);
  let clipKey;

  if (Array.isArray(nameOrList)) {
    const pool = nameOrList.filter((k) => k in USAGI_CLIPS && (nameOrList.length === 1 || k !== lastClipKey));
    const choices = pool.length > 0 ? pool : nameOrList;
    clipKey = choices[Math.floor(Math.random() * choices.length)];
  } else if (nameOrList === 'random') {
    const pool = allKeys.filter((k) => k !== lastClipKey);
    clipKey = pool[Math.floor(Math.random() * pool.length)];
  } else {
    clipKey = nameOrList;
  }

  const src = USAGI_CLIPS[clipKey];
  if (!src) return false;
  lastClipKey = clipKey;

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
 * Plays a warm strummed/arpeggiated chord using Web Audio API.
 * In Usagi theme, plays a bright music-box / toy-piano chord.
 */
export function playChord(midiNotes) {
  const usagi = isUsagiTheme();

  const ctx = getAudioContext();
  if (!ctx || !Array.isArray(midiNotes) || midiNotes.length === 0) return false;

  const now = ctx.currentTime;
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(usagi ? 0.32 : 0.35, now);
  masterGain.connect(ctx.destination);

  midiNotes.forEach((midi, idx) => {
    const start = now + idx * (usagi ? 0.035 : 0.045);
    const duration = usagi ? 1.05 : 1.35;
    const freq = midiToFreq(usagi ? midi + 12 : midi);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const noteGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc1.type = usagi ? 'sine' : 'triangle';
    osc1.frequency.setValueAtTime(freq, start);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, start);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.setValueAtTime(usagi ? 0.25 : 0.15, start);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(usagi ? 4200 : 2400, start);
    filter.frequency.exponentialRampToValueAtTime(usagi ? 1400 : 800, start + duration);

    noteGain.gain.setValueAtTime(0.0001, start);
    noteGain.gain.linearRampToValueAtTime(0.28 / Math.sqrt(midiNotes.length), start + 0.018);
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
