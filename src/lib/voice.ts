export type VisemeShape =
  | 'rest'
  | 'a'
  | 'e'
  | 'i'
  | 'o'
  | 'u'
  | 'mbp'
  | 'fv'
  | 'teeth'
  | 'l';

export interface VisemeTarget {
  shape: VisemeShape;
  openness: number; // 0 (closed) .. 1 (wide open)
  width: number; // 0.6 (pucker) .. 1.25 (wide smile)
  roundness: number; // 0 .. 1
  bilabial: number; // 0 .. 1 (lips pressed together)
  tongue: number; // 0 .. 1
}

export const VISEME_MAP: Record<VisemeShape, VisemeTarget> = {
  rest: { shape: 'rest', openness: 0.04, width: 1.0, roundness: 0.0, bilabial: 0.0, tongue: 0.0 },
  a: { shape: 'a', openness: 0.92, width: 1.04, roundness: 0.15, bilabial: 0.0, tongue: 0.55 },
  e: { shape: 'e', openness: 0.58, width: 1.18, roundness: 0.05, bilabial: 0.0, tongue: 0.25 },
  i: { shape: 'i', openness: 0.34, width: 1.24, roundness: 0.0, bilabial: 0.0, tongue: 0.12 },
  o: { shape: 'o', openness: 0.72, width: 0.78, roundness: 0.88, bilabial: 0.0, tongue: 0.32 },
  u: { shape: 'u', openness: 0.42, width: 0.64, roundness: 1.0, bilabial: 0.0, tongue: 0.15 },
  mbp: { shape: 'mbp', openness: 0.0, width: 0.96, roundness: 0.08, bilabial: 1.0, tongue: 0.0 },
  fv: { shape: 'fv', openness: 0.14, width: 1.08, roundness: 0.0, bilabial: 0.55, tongue: 0.0 },
  teeth: { shape: 'teeth', openness: 0.22, width: 1.12, roundness: 0.0, bilabial: 0.0, tongue: 0.15 },
  l: { shape: 'l', openness: 0.44, width: 1.06, roundness: 0.0, bilabial: 0.0, tongue: 0.82 },
};

export interface VoiceStateEvent {
  speaking: boolean;
  text: string;
  activeWord: string;
  viseme: VisemeTarget;
  energy: number; // 0..1 emphasis
}

interface NativeAndroidTTSBridge {
  speak?: (text: string, volume: number, rate: number, pitch: number, lang?: string) => void;
  setLanguage?: (lang: string) => boolean;
  stop?: () => void;
  isReady?: () => boolean;
}

type VoiceListener = (event: VoiceStateEvent) => void;

const listeners = new Set<VoiceListener>();
let lastSpokenText = '';
let currentText = '';
let currentVoiceLang = 'es-MX';
let isCurrentlySpeaking = false;
let phonemeTimers: number[] = [];
let safetyTimer: number | null = null;
let keepAliveTimer: number | null = null;
let boundaryReceived = false;
let activeUtteranceId = 0;
let sharedAudioCtx: AudioContext | null = null;

function getNativeAndroidTTS(): NativeAndroidTTSBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { AuraRutaTTS?: NativeAndroidTTSBridge }).AuraRutaTTS;
  return bridge && typeof bridge.speak === 'function' ? bridge : null;
}

export function setVoiceLanguage(speechLang: string): void {
  const clean = (speechLang || 'es-MX').trim();
  currentVoiceLang = clean;
  const nativeTts = getNativeAndroidTTS();
  if (nativeTts && typeof nativeTts.setLanguage === 'function') {
    try {
      nativeTts.setLanguage(clean);
    } catch {
      // ignore if native bridge fails to switch locale
    }
  }
}

export function getVoiceLanguage(): string {
  return currentVoiceLang;
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Play a crisp, pleasant navigation confirmation chime using Web Audio API.
 * Guarantees instant audible feedback on Android APK, iOS Safari, and Desktop
 * even if a device takes a moment to initialize TTS voices.
 */
export function playNavChime(
  kind: 'start' | 'turn' | 'alert' = 'start',
  volume = 0.8,
  muted = false
): void {
  if (muted || volume <= 0.01) return;
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const gainLevel = Math.min(0.22, Math.max(0.03, volume * 0.16));

    const playTone = (freq: number, startOffset: number, dur: number, type: OscillatorType) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainLevel, now + startOffset + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.03);
    };

    if (kind === 'start') {
      // Friendly ascending 2-note chime (C5 -> G5)
      playTone(523.25, 0, 0.16, 'sine');
      playTone(783.99, 0.12, 0.24, 'sine');
    } else if (kind === 'alert') {
      playTone(698.46, 0, 0.12, 'triangle');
      playTone(880.0, 0.13, 0.14, 'triangle');
    } else {
      playTone(659.25, 0, 0.13, 'sine');
    }
  } catch {
    // Never block navigation if audio context is unavailable
  }
}

function emit(event: VoiceStateEvent): void {
  listeners.forEach((fn) => fn(event));
}

export function subscribeVoiceEvents(listener: VoiceListener): () => void {
  listeners.add(listener);
  listener({
    speaking: isCurrentlySpeaking,
    text: currentText || lastSpokenText,
    activeWord: '',
    viseme: isCurrentlySpeaking ? VISEME_MAP.a : VISEME_MAP.rest,
    energy: isCurrentlySpeaking ? 0.6 : 0,
  });
  return () => {
    listeners.delete(listener);
  };
}

export function getLastSpokenText(): string {
  return lastSpokenText;
}

function clearTimers(): void {
  phonemeTimers.forEach((t) => window.clearTimeout(t));
  phonemeTimers = [];
  if (safetyTimer !== null) {
    window.clearTimeout(safetyTimer);
    safetyTimer = null;
  }
  if (keepAliveTimer !== null) {
    window.clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
}

function charToViseme(ch: string): VisemeShape {
  const c = ch
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (c === 'a') return 'a';
  if (c === 'e') return 'e';
  if (c === 'i' || c === 'y') return 'i';
  if (c === 'o') return 'o';
  if (c === 'u' || c === 'w') return 'u';
  if (c === 'm' || c === 'b' || c === 'p') return 'mbp';
  if (c === 'f' || c === 'v') return 'fv';
  if (c === 'l' || c === 'r') return 'l';
  if (
    c === 's' ||
    c === 'z' ||
    c === 'c' ||
    c === 't' ||
    c === 'd' ||
    c === 'n' ||
    c === 'j' ||
    c === 'g' ||
    c === 'k' ||
    c === 'q' ||
    c === 'x'
  ) {
    return 'teeth';
  }
  return 'rest';
}

function buildWordVisemes(word: string): VisemeShape[] {
  const cleaned = word.trim();
  if (!cleaned) return ['rest'];
  const seq: VisemeShape[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const shape = charToViseme(cleaned[i]);
    if (shape === 'rest') continue;
    if (seq[seq.length - 1] !== shape) {
      seq.push(shape);
    }
  }
  // Smooth fallback cadence for non-Latin scripts (Arabic, Chinese, Japanese, Korean, Hindi, Cyrillic, Thai, etc.)
  if (seq.length === 0) {
    const cycle: VisemeShape[] = ['a', 'e', 'o', 'mbp', 'i', 'u'];
    const steps = Math.max(2, Math.min(6, cleaned.length));
    for (let i = 0; i < steps; i++) {
      seq.push(cycle[(i + cleaned.charCodeAt(i % cleaned.length)) % cycle.length]);
    }
  }
  return seq;
}

function scheduleWordVisemes(
  utteranceId: number,
  fullText: string,
  word: string,
  rate: number
): void {
  if (utteranceId !== activeUtteranceId || !isCurrentlySpeaking) return;
  const shapes = buildWordVisemes(word);
  const msPerShape = Math.max(52, Math.min(115, Math.round(78 / Math.max(0.75, rate))));
  const hasEmphasis = /[!¡]|polic|radar|atenci|peligr|cuidado|cerrad|accident/i.test(word);

  shapes.forEach((shape, idx) => {
    const t = window.setTimeout(() => {
      if (utteranceId !== activeUtteranceId || !isCurrentlySpeaking) return;
      const base = VISEME_MAP[shape];
      emit({
        speaking: true,
        text: fullText,
        activeWord: word,
        viseme: base,
        energy: hasEmphasis ? 0.95 : shape === 'a' || shape === 'o' ? 0.78 : 0.52,
      });
    }, idx * msPerShape);
    phonemeTimers.push(t);
  });

  const restT = window.setTimeout(() => {
    if (utteranceId !== activeUtteranceId || !isCurrentlySpeaking) return;
    emit({
      speaking: true,
      text: fullText,
      activeWord: word,
      viseme: VISEME_MAP.rest,
      energy: 0.18,
    });
  }, shapes.length * msPerShape + 24);
  phonemeTimers.push(restT);
}

function scheduleFallbackSequence(utteranceId: number, text: string, rate: number): void {
  if (utteranceId !== activeUtteranceId || !isCurrentlySpeaking) return;
  const tokens = text.split(/(\s+)/).filter((t) => t.trim().length > 0);
  let elapsed = 0;

  for (const token of tokens) {
    const hasPunctPause = /[,.;:!?]$/.test(token);
    const wordLen = Math.max(2, token.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ0-9]/g, '').length);
    const wordDur = Math.max(180, Math.round((wordLen * 62 + 95) / Math.max(0.75, rate)));

    const startAt = elapsed;
    const t = window.setTimeout(() => {
      if (utteranceId !== activeUtteranceId || !isCurrentlySpeaking || boundaryReceived) return;
      scheduleWordVisemes(utteranceId, text, token, rate);
    }, startAt);
    phonemeTimers.push(t);

    elapsed += wordDur + (hasPunctPause ? 220 : 38);
  }
}

function finishSpeech(utteranceId: number): void {
  if (utteranceId !== activeUtteranceId) return;
  isCurrentlySpeaking = false;
  clearTimers();
  emit({
    speaking: false,
    text: lastSpokenText,
    activeWord: '',
    viseme: VISEME_MAP.rest,
    energy: 0,
  });
}

function pickVoiceForLanguage(targetLang: string): SpeechSynthesisVoice | undefined {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return undefined;

  const normTarget = targetLang.toLowerCase().replace('_', '-');
  const baseLang = normTarget.split('-')[0];

  const exactMatches = voices.filter((v) => v.lang.toLowerCase().replace('_', '-') === normTarget);
  const baseMatches = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(baseLang));
  const pool = exactMatches.length > 0 ? exactMatches : baseMatches;
  if (pool.length === 0) return undefined;

  const preferredFemaleOrNatural =
    /google|natural|neural|online|microsoft aria|microsoft jenny|samantha|monica|paulina|lucia|sofia|sabina|helena|elena|camila|mia|paloma|amelie|katja|kyoko|yuna|ting|mei|hoda|zoya|irina|maria/i;

  return (
    pool.find((v) => preferredFemaleOrNatural.test(v.name)) ||
    pool.find((v) => !v.localService) ||
    pool[0]
  );
}

// Preload voices cleanly on browsers that populate asynchronously
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      window.speechSynthesis.getVoices();
    });
  } catch {
    // ignore
  }
}

export function speakNavigation(
  text: string,
  volume: number,
  muted: boolean,
  priority = false,
  langOverride?: string
): void {
  const cleanText = text.trim();
  if (!cleanText) return;
  lastSpokenText = cleanText;

  if (muted || volume <= 0.01) {
    emit({
      speaking: false,
      text: cleanText,
      activeWord: '',
      viseme: VISEME_MAP.rest,
      energy: 0,
    });
    return;
  }

  if (typeof window === 'undefined') return;

  const clampedVolume = Math.min(1, Math.max(0, volume));
  const rate = 1.02;
  const targetLang = (langOverride || currentVoiceLang || 'es-MX').trim();

  // 1. Primary inside Android APK: Native Android TextToSpeech JS bridge (always audible in target language!)
  const nativeTts = getNativeAndroidTTS();
  if (nativeTts) {
    clearTimers();
    const utteranceId = ++activeUtteranceId;
    currentText = cleanText;
    boundaryReceived = false;
    isCurrentlySpeaking = true;

    emit({
      speaking: true,
      text: cleanText,
      activeWord: '',
      viseme: VISEME_MAP.rest,
      energy: 0.55,
    });

    try {
      if (priority) {
        nativeTts.stop?.();
      }
      if (typeof nativeTts.setLanguage === 'function') {
        nativeTts.setLanguage(targetLang);
      }
      nativeTts.speak?.(cleanText, clampedVolume, rate, 1.02, targetLang);
    } catch {
      // Fall through to visual lip-sync timing
    }

    scheduleFallbackSequence(utteranceId, cleanText, rate);
    const estMs = Math.max(2400, cleanText.length * 85 + 900);
    safetyTimer = window.setTimeout(() => finishSpeech(utteranceId), estMs);
    return;
  }

  // 2. Web browsers & Electron desktop: Web Speech API
  const hasSpeechSynthesis = Boolean(
    (window as { speechSynthesis?: SpeechSynthesis }).speechSynthesis
  );
  if (!hasSpeechSynthesis) {
    clearTimers();
    const utteranceId = ++activeUtteranceId;
    currentText = cleanText;
    boundaryReceived = false;
    isCurrentlySpeaking = true;
    emit({ speaking: true, text: cleanText, activeWord: '', viseme: VISEME_MAP.rest, energy: 0.45 });
    scheduleFallbackSequence(utteranceId, cleanText, 1.0);
    const estMs = Math.max(2400, cleanText.length * 88 + 900);
    safetyTimer = window.setTimeout(() => finishSpeech(utteranceId), estMs);
    return;
  }

  try {
    const synth = window.speechSynthesis;
    // Only cancel when actually speaking/queued (cancelling while idle drops first utterance on Android Chrome)
    if (priority && (synth.speaking || synth.pending)) {
      synth.cancel();
    }

    clearTimers();
    const utteranceId = ++activeUtteranceId;
    currentText = cleanText;
    boundaryReceived = false;
    isCurrentlySpeaking = true;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = targetLang;
    utterance.volume = clampedVolume;
    utterance.rate = rate;
    utterance.pitch = 1.04;

    const matchedVoice = pickVoiceForLanguage(targetLang);
    if (matchedVoice) {
      utterance.voice = matchedVoice;
      utterance.lang = matchedVoice.lang;
    }

    emit({
      speaking: true,
      text: cleanText,
      activeWord: '',
      viseme: VISEME_MAP.rest,
      energy: 0.42,
    });

    const fbTimer = window.setTimeout(() => {
      if (!boundaryReceived && utteranceId === activeUtteranceId && isCurrentlySpeaking) {
        scheduleFallbackSequence(utteranceId, cleanText, rate);
      }
    }, 140);
    phonemeTimers.push(fbTimer);

    utterance.onstart = () => {
      if (utteranceId !== activeUtteranceId) return;
      isCurrentlySpeaking = true;

      if (keepAliveTimer !== null) window.clearInterval(keepAliveTimer);
      keepAliveTimer = window.setInterval(() => {
        if (!synth.speaking) {
          finishSpeech(utteranceId);
          return;
        }
        try {
          synth.pause();
          synth.resume();
        } catch {
          // ignore
        }
      }, 10000);
    };

    utterance.onboundary = (event) => {
      if (utteranceId !== activeUtteranceId) return;
      if (event.name && event.name !== 'word') return;
      boundaryReceived = true;
      const start = event.charIndex;
      const remaining = cleanText.slice(start);
      const match = remaining.match(/^[\wáéíóúÁÉÍÓÚñÑüÜ]+/);
      const word = match ? match[0] : remaining.slice(0, event.charLength || 5);
      phonemeTimers.forEach((t) => window.clearTimeout(t));
      phonemeTimers = [];
      scheduleWordVisemes(utteranceId, cleanText, word, rate);
    };

    utterance.onend = () => finishSpeech(utteranceId);
    utterance.onerror = () => {
      if (!boundaryReceived && utteranceId === activeUtteranceId && isCurrentlySpeaking) {
        const estMs = Math.max(2200, Math.min(9000, cleanText.length * 78 + 700));
        if (safetyTimer !== null) window.clearTimeout(safetyTimer);
        safetyTimer = window.setTimeout(() => finishSpeech(utteranceId), estMs);
      } else {
        finishSpeech(utteranceId);
      }
    };

    const maxMs = Math.max(3800, cleanText.length * 115 + 2200);
    safetyTimer = window.setTimeout(() => finishSpeech(utteranceId), maxMs);

    synth.speak(utterance);
  } catch {
    isCurrentlySpeaking = false;
    clearTimers();
  }
}

export function replayLastSpoken(
  volume: number,
  muted: boolean,
  fallbackText?: string
): void {
  const phrase = lastSpokenText || fallbackText?.trim() || '';
  if (!phrase) return;
  speakNavigation(phrase, volume, muted, true);
}

export function stopSpeaking(): void {
  activeUtteranceId++;
  isCurrentlySpeaking = false;
  clearTimers();
  const nativeTts = getNativeAndroidTTS();
  if (nativeTts) {
    try {
      nativeTts.stop?.();
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  emit({
    speaking: false,
    text: lastSpokenText,
    activeWord: '',
    viseme: VISEME_MAP.rest,
    energy: 0,
  });
}
