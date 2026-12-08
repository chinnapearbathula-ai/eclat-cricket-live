"use client";

import type { BallAnimationKind } from "@/lib/cricket/animations";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

export async function unlockCricketAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  return ctx.state === "running";
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playNoiseBurst(
  ctx: AudioContext,
  startOffset: number,
  duration: number,
  gainPeak: number,
  filterFreq: number
) {
  const now = ctx.currentTime + startOffset;
  const sampleCount = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.45));
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(filterFreq, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainPeak, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(now);
}

export function playCricketSound(kind: BallAnimationKind, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume();
  }

  try {
    if (kind === "four") {
      // Crisp bat crack + green/gold boundary fanfare
      playNoiseBurst(ctx, 0, 0.09, 0.28, 1600);
      playTone(ctx, 523.25, 0.05, 0.25, "triangle", 0.16);
      playTone(ctx, 659.25, 0.14, 0.28, "triangle", 0.18);
      playTone(ctx, 783.99, 0.23, 0.45, "sine", 0.2);
      return;
    }

    if (kind === "six") {
      // Heavy sweet-spot crack + stadium fireworks + triumphant chord
      playNoiseBurst(ctx, 0, 0.12, 0.35, 1100);
      playTone(ctx, 523.25, 0.06, 0.3, "triangle", 0.18);
      playTone(ctx, 659.25, 0.15, 0.32, "triangle", 0.18);
      playTone(ctx, 783.99, 0.24, 0.36, "triangle", 0.2);
      playTone(ctx, 1046.5, 0.33, 0.65, "sine", 0.24);
      playNoiseBurst(ctx, 0.42, 0.25, 0.12, 2400);
      playNoiseBurst(ctx, 0.65, 0.25, 0.1, 3000);
      return;
    }

    if (kind === "wicket") {
      // Stump shatter + dramatic low broadcast drop
      playNoiseBurst(ctx, 0, 0.18, 0.38, 1800);
      playNoiseBurst(ctx, 0.08, 0.16, 0.22, 950);
      playTone(ctx, 261.63, 0.05, 0.35, "sawtooth", 0.12);
      playTone(ctx, 196.0, 0.22, 0.55, "sawtooth", 0.14);
      return;
    }

    if (kind === "wide" || kind === "no_ball") {
      playTone(ctx, 440, 0, 0.14, "sine", 0.1);
      playTone(ctx, 587.33, 0.12, 0.18, "sine", 0.1);
      return;
    }

    // General score update (0, 1, 2, 3, B, LB)
    playTone(ctx, kind === "dot" ? 330 : 493.88, 0, 0.12, "sine", 0.08);
  } catch {
    // Ignore audio context errors gracefully
  }
}
