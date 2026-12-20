"use client";

export interface TeluguVoiceState {
  supported: boolean;
  isSpeaking: boolean;
  isPaused: boolean;
  activeVoiceName: string | null;
}

const SPOKEN_STORAGE_PREFIX = "eclat_telugu_spoken_v1_";

let sharedAudio: HTMLAudioElement | null = null;
let currentPlayToken = 0;

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") {
    return null;
  }
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = "auto";
  }
  return sharedAudio;
}

/**
 * Unlock HTML5 Audio playback inside a user click gesture (mobile Safari/Android Chrome).
 */
export async function unlockTeluguAudio(): Promise<void> {
  const audio = getSharedAudio();
  if (!audio) return;
  try {
    // Silent 1-frame WAV data URI to unlock browser autoplay policy on gesture
    audio.src =
      "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
    await audio.play();
    audio.pause();
    audio.currentTime = 0;
  } catch {
    // Ignore if blocked before interaction
  }
}

/**
 * Normalize cricket scores & shorthand terms so Telugu TTS reads them naturally.
 */
export function prepareTeluguSpeechText(rawText: string): string {
  return rawText
    .replace(/\bCRR\b/gi, "కరెంట్ రన్ రేట్")
    .replace(/\bRRR\b/gi, "రిక్వైర్డ్ రన్ రేట్")
    .replace(/\bLBW\b/gi, "ఎల్ బి డబ్ల్యూ")
    .replace(/\bWK\b/gi, "వికెట్ కీపర్")
    .replace(/\bNB\b/gi, "నో బాల్")
    .replace(/\bWD\b/gi, "వైడ్ బాల్")
    .replace(/\b(\d+)\/(\d+)\b/g, "$1 పరుగులకు $2 వికెట్లు")
    .replace(/\b(\d+)\.(\d+)\b/g, "$1 ఓవర్ $2వ బంతి")
    .replace(/\s+/g, " ")
    .trim();
}

export function pickPreferredTeluguVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  const teluguVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith("te")
  );
  if (teluguVoices.length > 0) {
    const malePreferred = teluguVoices.find((v) =>
      /mohan|male|google తెలుగు|telugu/i.test(v.name)
    );
    return malePreferred ?? teluguVoices[0];
  }

  const indianEnglish = voices.find((v) =>
    v.lang.toLowerCase().includes("en-in")
  );
  return indianEnglish ?? voices[0];
}

export function hasSpokenInSession(matchId: string, entryId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.sessionStorage.getItem(`${SPOKEN_STORAGE_PREFIX}${matchId}`);
    if (!raw) return false;
    const arr = JSON.parse(raw) as string[];
    return Array.isArray(arr) && arr.includes(entryId);
  } catch {
    return false;
  }
}

export function markSpokenInSession(matchId: string, entryIds: string[]): void {
  if (typeof window === "undefined" || entryIds.length === 0) return;
  try {
    const key = `${SPOKEN_STORAGE_PREFIX}${matchId}`;
    const raw = window.sessionStorage.getItem(key);
    const existing: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    const merged = Array.from(new Set([...existing, ...entryIds])).slice(-150);
    window.sessionStorage.setItem(key, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }
}

export function isSpeechSynthesisSupported(): boolean {
  if (typeof window === "undefined") return false;
  return typeof Audio !== "undefined" || "speechSynthesis" in window;
}

export function stopTeluguSpeech(): void {
  currentPlayToken++;
  const audio = getSharedAudio();
  if (audio) {
    try {
      audio.pause();
      audio.currentTime = 0;
      audio.removeAttribute("src");
    } catch {
      // Ignore
    }
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

export function pauseTeluguSpeech(): void {
  const audio = getSharedAudio();
  if (audio && !audio.paused) {
    try {
      audio.pause();
      return;
    } catch {
      // Ignore
    }
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.pause();
      }
    } catch {
      // Ignore
    }
  }
}

export function resumeTeluguSpeech(): void {
  const audio = getSharedAudio();
  if (audio && audio.src && audio.paused) {
    void audio.play().catch(() => {});
    return;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // Ignore
    }
  }
}

function speakWithBrowserSpeechFallback(params: {
  preparedText: string;
  token: number;
  onStart?: (voiceName: string | null) => void;
  onEnd?: () => void;
  onError?: () => void;
}): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    params.onError?.();
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(params.preparedText);
    const voices = window.speechSynthesis.getVoices();
    const teluguOnly = voices.filter((v) =>
      v.lang.toLowerCase().startsWith("te")
    );
    if (teluguOnly.length > 0) {
      const preferred = pickPreferredTeluguVoice(teluguOnly);
      if (preferred) {
        utterance.voice = preferred;
        utterance.lang = preferred.lang;
      }
    } else {
      utterance.lang = "te-IN";
    }
    utterance.rate = 0.98;
    utterance.pitch = 0.92;
    utterance.onstart = () => {
      if (currentPlayToken === params.token) {
        params.onStart?.(utterance.voice?.name ?? "te-IN");
      }
    };
    utterance.onend = () => {
      if (currentPlayToken === params.token) {
        params.onEnd?.();
      }
    };
    utterance.onerror = () => {
      if (currentPlayToken === params.token) {
        params.onError?.();
      }
    };
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    params.onError?.();
    return false;
  }
}

export function speakTeluguCommentary(params: {
  text: string;
  muted?: boolean;
  onStart?: (voiceName: string | null) => void;
  onEnd?: () => void;
  onError?: (reason?: string) => void;
}): boolean {
  if (params.muted || typeof window === "undefined") {
    return false;
  }

  const preparedText = prepareTeluguSpeechText(params.text);
  if (!preparedText) return false;

  // Stop any currently playing speech cleanly to prevent overlap
  stopTeluguSpeech();
  const token = ++currentPlayToken;

  const audio = getSharedAudio();
  if (audio) {
    const ttsEndpoint = `/api/public/telugu-tts?text=${encodeURIComponent(
      preparedText
    )}`;
    audio.src = ttsEndpoint;
    audio.volume = 1;
    audio.playbackRate = 1.03;

    audio.onplay = () => {
      if (currentPlayToken === token) {
        params.onStart?.("Telugu Voice");
      }
    };
    audio.onended = () => {
      if (currentPlayToken === token) {
        params.onEnd?.();
      }
    };
    audio.onerror = () => {
      if (currentPlayToken === token) {
        speakWithBrowserSpeechFallback({
          preparedText,
          token,
          onStart: params.onStart,
          onEnd: params.onEnd,
          onError: () => params.onError?.("Audio playback unavailable"),
        });
      }
    };

    void audio
      .play()
      .then(() => {
        if (currentPlayToken === token) {
          params.onStart?.("Telugu Voice");
        }
      })
      .catch(() => {
        if (currentPlayToken === token) {
          speakWithBrowserSpeechFallback({
            preparedText,
            token,
            onStart: params.onStart,
            onEnd: params.onEnd,
            onError: () =>
              params.onError?.("Tap Play or toggle Voice ON to allow audio"),
          });
        }
      });

    return true;
  }

  return speakWithBrowserSpeechFallback({
    preparedText,
    token,
    onStart: params.onStart,
    onEnd: params.onEnd,
    onError: () => params.onError?.("Speech synthesis unavailable"),
  });
}
