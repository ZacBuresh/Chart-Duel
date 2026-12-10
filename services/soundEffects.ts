import { Platform } from 'react-native';

import { sliderToAudioGain } from '../hooks/useAudioSnippet';

export interface SoundEffectOptions {
  volume: number;
  isMuted: boolean;
}

let sharedAudioContext: AudioContext | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    try {
      sharedAudioContext = new AudioCtx();
      cachedNoiseBuffer = null;
    } catch {
      return null;
    }
  }

  if (sharedAudioContext.state === 'suspended') {
    void sharedAudioContext.resume().catch(() => {
      // Ignore autoplay resume errors
    });
  }

  return sharedAudioContext;
}

function getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuffer = buffer;
  return buffer;
}

function resolveEffectGain(options: SoundEffectOptions): number {
  if (options.isMuted || options.volume <= 0) return 0;
  // Boost slightly above snippet background gain so crisp SFX remain audible even at low slider positions
  const perceptual = sliderToAudioGain(options.volume);
  return Math.min(0.85, Math.max(0.14, perceptual * 0.9));
}

/**
 * Synthesizes a crisp, tactile bubble/balloon "pop" sound when losing a heart.
 */
export function playHeartPopSound(options: SoundEffectOptions): void {
  const masterLevel = resolveEffectGain(options);
  if (masterLevel <= 0) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // 1. Rapid downward pitch-drop body ("bloop-pop")
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.095);

    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(masterLevel * 0.95, now + 0.006);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.115);

    // 2. Short filtered noise snap transient (the crisp burst of a pop)
    const noise = ctx.createBufferSource();
    noise.buffer = getWhiteNoiseBuffer(ctx);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(1850, now);
    bandpass.Q.setValueAtTime(1.4, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(masterLevel * 0.65, now + 0.003);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.04);
  } catch {
    // Ignore Web Audio scheduling errors
  }
}

/**
 * Synthesizes an "inflating" air-swell + rising pitch sound that resolves with
 * a warm restorative chime when gaining a heart back (extra sparkly arpeggio for gold hearts!).
 */
export function playHeartInflateSound(
  options: SoundEffectOptions & { isGolden?: boolean }
): void {
  const masterLevel = resolveEffectGain(options);
  if (masterLevel <= 0) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const inflateDuration = 0.34;
    const isGolden = Boolean(options.isGolden);

    // 1. Filtered air-rush whoosh sweeping upward (balloon inflating)
    const noise = ctx.createBufferSource();
    noise.buffer = getWhiteNoiseBuffer(ctx);

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.setValueAtTime(420, now);
    airFilter.frequency.exponentialRampToValueAtTime(isGolden ? 3000 : 2400, now + inflateDuration);
    airFilter.Q.setValueAtTime(2.6, now);

    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.0001, now);
    airGain.gain.linearRampToValueAtTime(masterLevel * 0.38, now + 0.08);
    airGain.gain.linearRampToValueAtTime(masterLevel * 0.45, now + inflateDuration - 0.05);
    airGain.gain.exponentialRampToValueAtTime(0.0001, now + inflateDuration + 0.04);

    noise.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + inflateDuration + 0.05);

    // 2. Smooth upward rubbery pitch swell (body of the heart inflating)
    const swellOsc = ctx.createOscillator();
    const swellGain = ctx.createGain();
    swellOsc.type = 'triangle';
    swellOsc.frequency.setValueAtTime(210, now);
    swellOsc.frequency.exponentialRampToValueAtTime(
      isGolden ? 587.33 : 523.25,
      now + inflateDuration * 0.85
    );
    swellOsc.frequency.exponentialRampToValueAtTime(
      isGolden ? 783.99 : 659.25,
      now + inflateDuration
    );

    swellGain.gain.setValueAtTime(0.0001, now);
    swellGain.gain.linearRampToValueAtTime(masterLevel * 0.55, now + 0.06);
    swellGain.gain.linearRampToValueAtTime(masterLevel * 0.7, now + inflateDuration - 0.03);
    swellGain.gain.exponentialRampToValueAtTime(0.0001, now + inflateDuration + 0.12);

    swellOsc.connect(swellGain);
    swellGain.connect(ctx.destination);
    swellOsc.start(now);
    swellOsc.stop(now + inflateDuration + 0.14);

    // 3. Bright sparkle chime right as the inflated heart locks into full size
    const chimeStart = now + inflateDuration - 0.03;
    const chimeOsc = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chimeOsc.type = 'sine';
    if (isGolden) {
      chimeOsc.frequency.setValueAtTime(783.99, chimeStart); // G5
      chimeOsc.frequency.setValueAtTime(987.77, chimeStart + 0.065); // B5
      chimeOsc.frequency.setValueAtTime(1174.66, chimeStart + 0.13); // D6
      chimeOsc.frequency.setValueAtTime(1567.98, chimeStart + 0.2); // G6
    } else {
      chimeOsc.frequency.setValueAtTime(783.99, chimeStart); // G5
      chimeOsc.frequency.setValueAtTime(1046.5, chimeStart + 0.075); // C6
    }

    const chimeDuration = isGolden ? 0.38 : 0.26;
    chimeGain.gain.setValueAtTime(0.0001, chimeStart);
    chimeGain.gain.linearRampToValueAtTime(masterLevel * 0.52, chimeStart + 0.015);
    chimeGain.gain.exponentialRampToValueAtTime(0.0001, chimeStart + chimeDuration);

    chimeOsc.connect(chimeGain);
    chimeGain.connect(ctx.destination);
    chimeOsc.start(chimeStart);
    chimeOsc.stop(chimeStart + chimeDuration + 0.02);
  } catch {
    // Ignore Web Audio scheduling errors
  }
}
