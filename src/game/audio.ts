/**
 * MERIDIAN procedural audio.
 * Web Audio mixer (master / musicBus / sfxBus). Oscillators + noise only.
 * Safe on SSR and when AudioContext is missing.
 */

type CtxCtor = new (options?: AudioContextOptions) => AudioContext;

const RAMP = 0.025;
const MAX_VOICES = 12;
const PITCH_SPREAD = 0.08;
const PAD_GAIN = 0.055;
const PAD_FADE = 0.09;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let unavailable = false;
let muted = false;
let masterLinear = 1;
let wantPad = false;
let gestureBound = false;
let visBound = false;

type PadGraph = {
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  lfo: OscillatorNode;
  mix: GainNode;
  filter: BiquadFilterNode;
  lfoDepth: GainNode;
  gain: GainNode;
};

let pad: PadGraph | null = null;
let padStopping = false;

type Voice = {
  gain: GainNode;
  extras: AudioNode[];
  sources: AudioScheduledSourceNode[];
  dead: boolean;
};

const voices: Voice[] = [];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function jitter(): number {
  return 1 + (Math.random() * 2 - 1) * PITCH_SPREAD;
}

function ctxCtor(): CtxCtor | null {
  if (typeof window === "undefined") return null;
  const g = globalThis as unknown as {
    AudioContext?: CtxCtor;
    webkitAudioContext?: CtxCtor;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

function ramp(param: AudioParam, value: number, now: number, tc = RAMP): void {
  param.setTargetAtTime(value, now, tc);
}

function masterTarget(): number {
  if (muted) return 0;
  const x = clamp01(masterLinear);
  return x * x;
}

function applyMaster(): void {
  if (!ctx || !master) return;
  ramp(master.gain, masterTarget(), ctx.currentTime, 0.03);
}

function makeNoiseBuffer(c: AudioContext): AudioBuffer {
  const seconds = 2;
  const length = Math.max(1, Math.floor(c.sampleRate * seconds));
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function ensureGraph(): AudioContext | null {
  if (unavailable) return null;
  if (ctx) return ctx;
  const Ctor = ctxCtor();
  if (!Ctor) {
    unavailable = true;
    return null;
  }
  try {
    try {
      ctx = new Ctor({ latencyHint: "interactive" });
    } catch {
      ctx = new Ctor();
    }
  } catch {
    unavailable = true;
    ctx = null;
    return null;
  }

  master = ctx.createGain();
  master.gain.value = masterTarget();
  musicBus = ctx.createGain();
  musicBus.gain.value = 1;
  sfxBus = ctx.createGain();
  sfxBus.gain.value = 1;
  musicBus.connect(master);
  sfxBus.connect(master);
  master.connect(ctx.destination);

  try {
    noiseBuffer = makeNoiseBuffer(ctx);
  } catch {
    noiseBuffer = null;
  }

  ctx.addEventListener("statechange", () => {
    if (ctx?.state === "running" && wantPad && !pad) {
      beginPad();
    }
  });

  return ctx;
}

function disconnectNode(node: AudioNode): void {
  try {
    node.disconnect();
  } catch {
    /* already disconnected */
  }
}

function stopSource(node: AudioScheduledSourceNode, when?: number): void {
  try {
    if (when === undefined) node.stop();
    else node.stop(when);
  } catch {
    /* already stopped */
  }
}

function buryVoice(v: Voice): void {
  if (v.dead) return;
  v.dead = true;
  const i = voices.indexOf(v);
  if (i >= 0) voices.splice(i, 1);
  disconnectNode(v.gain);
  for (const n of v.extras) disconnectNode(n);
  for (const s of v.sources) disconnectNode(s);
}

function hardStopVoice(v: Voice): void {
  if (v.dead || !ctx) return;
  const now = ctx.currentTime;
  ramp(v.gain.gain, 0, now, 0.01);
  for (const s of v.sources) stopSource(s, now + 0.06);
}

function evictVoices(): void {
  while (voices.length >= MAX_VOICES) {
    const oldest = voices.shift();
    if (oldest) hardStopVoice(oldest);
  }
}

function spawnVoice(c: AudioContext): Voice | null {
  if (!sfxBus) return null;
  evictVoices();
  const gain = c.createGain();
  gain.gain.value = 0;
  gain.connect(sfxBus);
  const voice: Voice = { gain, extras: [], sources: [], dead: false };
  voices.push(voice);
  return voice;
}

function watchVoice(voice: Voice): void {
  if (voice.sources.length === 0) {
    buryVoice(voice);
    return;
  }
  let left = voice.sources.length;
  for (const s of voice.sources) {
    s.onended = () => {
      left -= 1;
      if (left <= 0) buryVoice(voice);
    };
  }
}

function liveCtx(): AudioContext | null {
  const c = ensureGraph();
  if (!c || c.state !== "running") return null;
  return c;
}

function killPadImmediate(): void {
  if (!pad) return;
  const g = pad;
  pad = null;
  padStopping = false;
  stopSource(g.oscA);
  stopSource(g.oscB);
  stopSource(g.lfo);
  disconnectNode(g.oscA);
  disconnectNode(g.oscB);
  disconnectNode(g.lfo);
  disconnectNode(g.lfoDepth);
  disconnectNode(g.mix);
  disconnectNode(g.filter);
  disconnectNode(g.gain);
}

function beginPad(): void {
  const c = ensureGraph();
  if (!c || !musicBus || pad) return;
  padStopping = false;

  const oscA = c.createOscillator();
  const oscB = c.createOscillator();
  oscA.type = "sine";
  oscB.type = "sine";
  oscA.frequency.value = 82.41;
  oscB.frequency.value = 82.41 * 1.007;

  const mix = c.createGain();
  mix.gain.value = 0.45;

  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 380;
  filter.Q.value = 2.4;

  const lfo = c.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = 0.07;
  const lfoDepth = c.createGain();
  lfoDepth.gain.value = 260;

  const gain = c.createGain();
  gain.gain.value = 0;

  oscA.connect(mix);
  oscB.connect(mix);
  mix.connect(filter);
  filter.connect(gain);
  gain.connect(musicBus);
  lfo.connect(lfoDepth);
  lfoDepth.connect(filter.frequency);

  const now = c.currentTime;
  try {
    oscA.start(now);
    oscB.start(now);
    lfo.start(now);
  } catch {
    disconnectNode(oscA);
    disconnectNode(oscB);
    disconnectNode(lfo);
    disconnectNode(lfoDepth);
    disconnectNode(mix);
    disconnectNode(filter);
    disconnectNode(gain);
    return;
  }

  pad = { oscA, oscB, lfo, mix, filter, lfoDepth, gain };
  ramp(gain.gain, PAD_GAIN, now, PAD_FADE);
}

export function unlockAudio(): void {
  const c = ensureGraph();
  if (!c) return;
  if (c.state === "suspended") {
    void c.resume();
  }
  if (wantPad && !pad && c.state === "running") {
    beginPad();
  }
}

export function setMuted(m: boolean): void {
  muted = m;
  applyMaster();
}

export function setMaster(v: number): void {
  masterLinear = clamp01(v);
  applyMaster();
}

export function startSoftPad(): void {
  wantPad = true;
  const c = ensureGraph();
  if (!c) return;
  if (pad && !padStopping) {
    ramp(pad.gain.gain, PAD_GAIN, c.currentTime, PAD_FADE);
    return;
  }
  if (pad && padStopping) killPadImmediate();
  if (c.state === "running") beginPad();
}

export function stopPad(): void {
  wantPad = false;
  if (!pad || !ctx) return;
  padStopping = true;
  const g = pad;
  const now = ctx.currentTime;
  ramp(g.gain.gain, 0, now, PAD_FADE);
  const halt = now + 0.65;
  stopSource(g.oscA, halt);
  stopSource(g.oscB, halt);
  stopSource(g.lfo, halt);
  g.oscA.onended = () => {
    if (pad === g) killPadImmediate();
  };
}

export function sfxClick(): void {
  const c = liveCtx();
  if (!c) return;
  const voice = spawnVoice(c);
  if (!voice) return;

  const j = jitter();
  const now = c.currentTime;
  const osc = c.createOscillator();
  osc.type = "sine";
  osc.frequency.value = 1960 * j;

  osc.connect(voice.gain);
  voice.sources.push(osc);

  voice.gain.gain.setValueAtTime(0, now);
  ramp(voice.gain.gain, 0.085, now, 0.004);
  voice.gain.gain.setTargetAtTime(0, now + 0.016, 0.011);

  osc.start(now);
  stopSource(osc, now + 0.09);
  watchVoice(voice);
}

export function sfxWhoosh(): void {
  const c = liveCtx();
  if (!c) return;
  const voice = spawnVoice(c);
  if (!voice) return;

  const j = jitter();
  const now = c.currentTime;

  const rumble = c.createOscillator();
  rumble.type = "sine";
  rumble.frequency.setValueAtTime(78 * j, now);
  rumble.frequency.exponentialRampToValueAtTime(168 * j, now + 0.55);
  const rumbleGain = c.createGain();
  rumbleGain.gain.value = 0.22;
  rumble.connect(rumbleGain);
  rumbleGain.connect(voice.gain);
  voice.extras.push(rumbleGain);
  voice.sources.push(rumble);

  if (noiseBuffer) {
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    src.playbackRate.value = 0.92 * j;
    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 1.15;
    filter.frequency.setValueAtTime(190 * j, now);
    filter.frequency.exponentialRampToValueAtTime(2600 * j, now + 0.62);
    src.connect(filter);
    filter.connect(voice.gain);
    voice.extras.push(filter);
    voice.sources.push(src);
    src.start(now);
    stopSource(src, now + 0.95);
  }

  voice.gain.gain.setValueAtTime(0, now);
  ramp(voice.gain.gain, 0.2, now, 0.045);
  voice.gain.gain.setTargetAtTime(0, now + 0.32, 0.16);

  rumble.start(now);
  stopSource(rumble, now + 0.95);
  watchVoice(voice);
}

export function sfxChime(): void {
  const c = liveCtx();
  if (!c) return;
  const voice = spawnVoice(c);
  if (!voice) return;

  const j = jitter();
  const now = c.currentTime;
  const root = 523.25 * j;
  const third = root * 1.25;

  const a = c.createOscillator();
  const b = c.createOscillator();
  a.type = "sine";
  b.type = "sine";
  a.frequency.value = root;
  b.frequency.value = third;

  const splitA = c.createGain();
  const splitB = c.createGain();
  splitA.gain.value = 0.62;
  splitB.gain.value = 0.5;
  a.connect(splitA);
  b.connect(splitB);
  splitA.connect(voice.gain);
  splitB.connect(voice.gain);

  voice.extras.push(splitA, splitB);
  voice.sources.push(a, b);

  voice.gain.gain.setValueAtTime(0, now);
  ramp(voice.gain.gain, 0.16, now, 0.012);
  voice.gain.gain.setTargetAtTime(0, now + 0.09, 0.2);

  a.start(now);
  b.start(now);
  stopSource(a, now + 1.15);
  stopSource(b, now + 1.15);
  watchVoice(voice);
}

export function sfxWarn(): void {
  const c = liveCtx();
  if (!c) return;
  const voice = spawnVoice(c);
  if (!voice) return;

  const j = jitter();
  const now = c.currentTime;

  const osc = c.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(86 * j, now);
  osc.frequency.setTargetAtTime(46 * j, now, 0.055);

  osc.connect(voice.gain);
  voice.sources.push(osc);

  if (noiseBuffer) {
    const thump = c.createBufferSource();
    thump.buffer = noiseBuffer;
    thump.playbackRate.value = 0.55 * j;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 220;
    lp.Q.value = 0.7;
    const ng = c.createGain();
    ng.gain.value = 0.35;
    thump.connect(lp);
    lp.connect(ng);
    ng.connect(voice.gain);
    voice.extras.push(lp, ng);
    voice.sources.push(thump);
    thump.start(now);
    stopSource(thump, now + 0.22);
  }

  voice.gain.gain.setValueAtTime(0, now);
  ramp(voice.gain.gain, 0.26, now, 0.008);
  voice.gain.gain.setTargetAtTime(0, now + 0.045, 0.07);

  osc.start(now);
  stopSource(osc, now + 0.38);
  watchVoice(voice);
}

function onVisible(): void {
  if (typeof document === "undefined") return;
  if (document.visibilityState === "visible") unlockAudio();
}

function bindUnlock(): void {
  if (typeof window === "undefined") return;
  if (!gestureBound) {
    gestureBound = true;
    window.addEventListener("pointerdown", unlockAudio, { once: true, capture: true });
    window.addEventListener("keydown", unlockAudio, { once: true, capture: true });
  }
  if (!visBound && typeof document !== "undefined") {
    visBound = true;
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", unlockAudio);
  }
}

bindUnlock();
