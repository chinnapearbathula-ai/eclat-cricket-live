"use client";

export interface TeluguVoiceState {
  supported: boolean;
  isSpeaking: boolean;
  isPaused: boolean;
  activeVoiceName: string | null;
}

const SPOKEN_STORAGE_PREFIX = "eclat_telugu_spoken_v1_";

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
      /mohan|shruti|male|google తెలుగు|telugu/i.test(v.name)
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
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function stopTeluguSpeech(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore browser speech cleanup failures
  }
}

export function pauseTeluguSpeech(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
      window.speechSynthesis.pause();
    }
  } catch {
    // Ignore
  }
}

export function resumeTeluguSpeech(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  } catch {
    // Ignore
  }
}

export function speakTeluguCommentary(params: {
  text: string;
  muted?: boolean;
  onStart?: (voiceName: string | null) => void;
  onEnd?: () => void;
  onError?: () => void;
}): boolean {
  if (!isSpeechSynthesisSupported() || params.muted) {
    return false;
  }

  try {
    // Prevent overlapping playback
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(
      prepareTeluguSpeechText(params.text)
    );
    const voices = window.speechSynthesis.getVoices();
    const chosen = pickPreferredTeluguVoice(voices);

    if (chosen) {
      utterance.voice = chosen;
      utterance.lang = chosen.lang;
    } else {
      utterance.lang = "te-IN";
    }

    utterance.rate = 0.98;
    utterance.pitch = 0.92; // Natural male commentator tone
    utterance.volume = 1;

    utterance.onstart = () => params.onStart?.(chosen?.name ?? "te-IN");
    utterance.onend = () => params.onEnd?.();
    utterance.onerror = () => params.onError?.();

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    params.onError?.();
    return false;
  }
}
