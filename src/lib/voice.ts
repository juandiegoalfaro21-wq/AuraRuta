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

type VoiceListener = (event: VoiceStateEvent) => void;

const listeners = new Set<VoiceListener>();
let lastSpokenText = '';
let currentText = '';
let isCurrentlySpeaking = false;
let phonemeTimers: number[] = [];
let safetyTimer: number | null = null;
let keepAliveTimer: number | null = null;
let boundaryReceived = false;
let activeUtteranceId = 0;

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
  if (c === 's' || c === 'z' || c === 'c' || c === 't' || c === 'd' || c === 'n' || c === 'j' || c === 'g' || c === 'k' || c === 'q' || c === 'x') {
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
    // Compress repeated identical shapes slightly for natural Spanish cadence
    if (seq[seq.length - 1] !== shape) {
      seq.push(shape);
    }
  }
  return seq.length > 0 ? seq : ['rest'];
}

function scheduleWordVisemes(utteranceId: number, fullText: string, word: string, rate: number): void {
  if (utteranceId !== activeUtteranceId || !isCurrentlySpeaking) return;
  const shapes = buildWordVisemes(word);
  // Spanish speech averages ~50-85 ms per phoneme at normal rate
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

  // Gentle rest return right after word finishes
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

function pickSpanishVoice(): SpeechSynthesisVoice | undefined {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
  const voices = window.speechSynthesis.getVoices();
  const esVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('es'));
  if (esVoices.length === 0) return undefined;

  // Prefer natural/female Spanish voices when available
  const preferredNames = /monica|paulina|lucia|sofia|sabina|helena|elena|camila|mia|paloma|google español/i;
  return (
    esVoices.find((v) => preferredNames.test(v.name)) ||
    esVoices.find((v) => v.lang.toLowerCase().startsWith('es-419')) ||
    esVoices.find((v) => v.lang.toLowerCase().startsWith('es-mx')) ||
    esVoices.find((v) => v.lang.toLowerCase().startsWith('es-es')) ||
    esVoices[0]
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
  priority = false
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

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }

  try {
    const synth = window.speechSynthesis;
    if (priority || synth.speaking) {
      synth.cancel();
    }

    clearTimers();
    const utteranceId = ++activeUtteranceId;
    currentText = cleanText;
    boundaryReceived = false;
    isCurrentlySpeaking = true;

    const rate = 1.02;
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'es-ES';
    utterance.volume = Math.min(1, Math.max(0, volume));
    utterance.rate = rate;
    utterance.pitch = 1.04;

    const spanishVoice = pickSpanishVoice();
    if (spanishVoice) {
      utterance.voice = spanishVoice;
      utterance.lang = spanishVoice.lang;
    }

    // Immediate opening event so subtitle & posture animate right away
    emit({
      speaking: true,
      text: cleanText,
      activeWord: '',
      viseme: VISEME_MAP.rest,
      energy: 0.35,
    });

    utterance.onstart = () => {
      if (utteranceId !== activeUtteranceId) return;
      isCurrentlySpeaking = true;

      // Chrome long-speech pause guard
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

      // If browser doesn't emit onboundary within 180ms, run synchronized syllable fallback
      const fbTimer = window.setTimeout(() => {
        if (!boundaryReceived && utteranceId === activeUtteranceId && isCurrentlySpeaking) {
          scheduleFallbackSequence(utteranceId, cleanText, rate);
        }
      }, 180);
      phonemeTimers.push(fbTimer);
    };

    utterance.onboundary = (event) => {
      if (utteranceId !== activeUtteranceId) return;
      if (event.name && event.name !== 'word') return;
      boundaryReceived = true;
      const start = event.charIndex;
      const remaining = cleanText.slice(start);
      const match = remaining.match(/^[\wáéíóúÁÉÍÓÚñÑüÜ]+/);
      const word = match ? match[0] : remaining.slice(0, event.charLength || 5);
      // Clear pending fallback timers so real boundaries drive the mouth precisely
      phonemeTimers.forEach((t) => window.clearTimeout(t));
      phonemeTimers = [];
      scheduleWordVisemes(utteranceId, cleanText, word, rate);
    };

    utterance.onend = () => finishSpeech(utteranceId);
    utterance.onerror = () => finishSpeech(utteranceId);

    // Safety cap timeout in case browser drops onend event (stored separately from viseme timers)
    const maxMs = Math.max(4500, cleanText.length * 145 + 3000);
    safetyTimer = window.setTimeout(() => finishSpeech(utteranceId), maxMs);

    synth.speak(utterance);
  } catch {
    isCurrentlySpeaking = false;
    clearTimers();
  }
}

export function replayLastSpoken(volume: number, muted: boolean): void {
  if (!lastSpokenText) return;
  speakNavigation(lastSpokenText, volume, muted, true);
}

export function stopSpeaking(): void {
  activeUtteranceId++;
  isCurrentlySpeaking = false;
  clearTimers();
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
