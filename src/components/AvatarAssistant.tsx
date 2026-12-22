import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  MessageSquareText,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  replayLastSpoken,
  speakNavigation,
  stopSpeaking,
  subscribeVoiceEvents,
  type VisemeTarget,
  VISEME_MAP,
} from '../lib/voice';
import { useLanguage } from '../lib/i18nContext';
import { translateTextLive } from '../lib/i18n';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

interface AvatarAssistantProps {
  visible: boolean;
  volume: number;
  muted: boolean;
  onToggleMute: () => void;
  onClose: () => void;
  lastInstruction?: string;
  onVoiceInput?: (spokenText: string) => string | void;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function AvatarAssistant({
  visible,
  volume,
  muted,
  onToggleMute,
  onClose,
  lastInstruction,
  onVoiceInput,
}: AvatarAssistantProps) {
  const { language, t } = useLanguage();
  const [minimized, setMinimized] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [subtitle, setSubtitle] = useState(lastInstruction || t('sofiaReady'));
  const [activeWord, setActiveWord] = useState('');
  const [listening, setListening] = useState(false);
  const [showTextBox, setShowTextBox] = useState(false);
  const [customText, setCustomText] = useState('');
  const [micNote, setMicNote] = useState<string | null>(null);
  const [micRequesting, setMicRequesting] = useState(false);
  const [micDenied, setMicDenied] = useState(false);

  // Refs for 60 fps zero-rerender facial animation
  const targetVisemeRef = useRef<VisemeTarget>(VISEME_MAP.rest);
  const speakingRef = useRef(false);
  const energyRef = useRef(0);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const listenTimeoutRef = useRef<number | null>(null);
  const replyTimerRef = useRef<number | null>(null);
  const gotResultRef = useRef(false);

  const headGroupRef = useRef<SVGGElement | null>(null);
  const torsoGroupRef = useRef<SVGGElement | null>(null);
  const jawShadowRef = useRef<SVGEllipseElement | null>(null);
  const chinRef = useRef<SVGPathElement | null>(null);
  const leftUpperLidRef = useRef<SVGPathElement | null>(null);
  const rightUpperLidRef = useRef<SVGPathElement | null>(null);
  const leftUpperLashRef = useRef<SVGPathElement | null>(null);
  const rightUpperLashRef = useRef<SVGPathElement | null>(null);
  const leftPupilGroupRef = useRef<SVGGElement | null>(null);
  const rightPupilGroupRef = useRef<SVGGElement | null>(null);
  const leftBrowRef = useRef<SVGPathElement | null>(null);
  const rightBrowRef = useRef<SVGPathElement | null>(null);
  const mouthCavityRef = useRef<SVGPathElement | null>(null);
  const upperTeethRef = useRef<SVGPathElement | null>(null);
  const tongueRef = useRef<SVGEllipseElement | null>(null);
  const upperLipRef = useRef<SVGPathElement | null>(null);
  const lowerLipRef = useRef<SVGPathElement | null>(null);
  const lipHighlightRef = useRef<SVGPathElement | null>(null);
  const voiceRingRef = useRef<HTMLDivElement | null>(null);

  // Keep subtitle synced when new instruction arrives or language changes while idle
  useEffect(() => {
    if (!isSpeaking) {
      setSubtitle(lastInstruction || t('sofiaReady'));
    }
  }, [lastInstruction, isSpeaking, t]);

  // Subscribe to real voice + viseme lip-sync events
  useEffect(() => {
    const unsubscribe = subscribeVoiceEvents((ev) => {
      speakingRef.current = ev.speaking;
      targetVisemeRef.current = ev.viseme;
      energyRef.current = ev.energy;
      setIsSpeaking(ev.speaking);
      setActiveWord(ev.speaking ? ev.activeWord : '');
      if (ev.text) {
        setSubtitle(ev.text);
      }
    });
    return unsubscribe;
  }, []);

  // 60 fps requestAnimationFrame animation loop (blink, lip-sync, breathing, head tilt, gaze)
  useEffect(() => {
    if (!visible || minimized) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let curOpen = 0.04;
    let curWidth = 1.0;
    let curRound = 0.0;
    let curBilabial = 0.0;
    let curTongue = 0.0;
    let curEnergy = 0.0;

    // Natural eye-blink state machine
    let blinkAmount = 0; // 0 = open, 1 = closed
    let blinkPhase: 'idle' | 'closing' | 'opening' = 'idle';
    let nextBlinkAt = performance.now() + 1800 + Math.random() * 2400;
    let doubleBlinkPending = false;

    const startTime = performance.now();
    let lastTime = startTime;

    const updateFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = (now - startTime) * 0.001;

      const target = speakingRef.current ? targetVisemeRef.current : VISEME_MAP.rest;
      const mouthLerp = Math.min(1, dt * 20);
      curOpen = lerp(curOpen, target.openness, mouthLerp);
      curWidth = lerp(curWidth, target.width, mouthLerp);
      curRound = lerp(curRound, target.roundness, mouthLerp);
      curBilabial = lerp(curBilabial, target.bilabial, mouthLerp);
      curTongue = lerp(curTongue, target.tongue, mouthLerp);
      curEnergy = lerp(curEnergy, speakingRef.current ? energyRef.current : 0, Math.min(1, dt * 9));

      // Natural subtle micro-motion on speaking jaw
      const microOsc =
        speakingRef.current && target.shape !== 'rest' && target.shape !== 'mbp'
          ? Math.sin(elapsed * 24) * 0.045 * curEnergy
          : 0;
      const open = Math.max(0, Math.min(1, curOpen + microOsc));
      const width = curWidth;
      const round = curRound;

      // Smooth natural eye blink
      if (!prefersReduced) {
        if (blinkPhase === 'idle' && now >= nextBlinkAt) {
          blinkPhase = 'closing';
          if (Math.random() < 0.24 && !doubleBlinkPending) {
            doubleBlinkPending = true;
          }
        }
        if (blinkPhase === 'closing') {
          blinkAmount += dt * 11.5;
          if (blinkAmount >= 1) {
            blinkAmount = 1;
            blinkPhase = 'opening';
          }
        } else if (blinkPhase === 'opening') {
          blinkAmount -= dt * 8.2;
          if (blinkAmount <= 0) {
            blinkAmount = 0;
            blinkPhase = 'idle';
            if (doubleBlinkPending) {
              doubleBlinkPending = false;
              nextBlinkAt = now + 150;
            } else {
              nextBlinkAt = now + 2600 + Math.random() * 3400;
            }
          }
        }
      }

      // Compute mouth geometry around center (100, 129)
      const cx = 100;
      const cy = 128.5;
      const halfW = 16.5 * width * (1 - round * 0.24);
      const lipCornerY = cy - (1 - open) * 1.4 - curEnergy * 0.8 + round * 1.2;
      const topOpen = open * 4.8 * (1 - curBilabial * 0.9);
      const botOpen = open * 13.8 * (1 - curBilabial * 0.92);
      const upperInnerY = cy - topOpen;
      const lowerInnerY = cy + botOpen;
      const lipThickUpper = 4.6 + round * 0.9;
      const lipThickLower = 5.6 + round * 1.4;

      // Inner dark mouth cavity
      if (mouthCavityRef.current) {
        const d = `M ${cx - halfW + 1.5} ${lipCornerY} Q ${cx} ${upperInnerY - 1.2} ${cx + halfW - 1.5} ${lipCornerY} Q ${cx} ${lowerInnerY + 1.8} ${cx - halfW + 1.5} ${lipCornerY} Z`;
        mouthCavityRef.current.setAttribute('d', d);
        mouthCavityRef.current.setAttribute('opacity', open > 0.05 ? '1' : '0');
      }

      // Upper teeth arc (visible cleanly when mouth opens moderately/wide)
      if (upperTeethRef.current) {
        const teethVis = Math.max(0, Math.min(1, (open - 0.14) * 2.8)) * (1 - round * 0.55);
        const teethW = halfW * 0.72;
        const teethBottom = upperInnerY + Math.min(4.6, 1.4 + open * 3.8);
        const d = `M ${cx - teethW} ${upperInnerY + 0.3} Q ${cx} ${upperInnerY - 0.6} ${cx + teethW} ${upperInnerY + 0.3} Q ${cx + teethW * 0.85} ${teethBottom} ${cx} ${teethBottom + 0.5} Q ${cx - teethW * 0.85} ${teethBottom} ${cx - teethW} ${upperInnerY + 0.3} Z`;
        upperTeethRef.current.setAttribute('d', d);
        upperTeethRef.current.setAttribute('opacity', teethVis.toFixed(2));
      }

      // Tongue tip
      if (tongueRef.current) {
        const tongueVis = Math.max(0, Math.min(1, curTongue * open * 1.5));
        tongueRef.current.setAttribute('cx', String(cx));
        tongueRef.current.setAttribute('cy', String(lowerInnerY - 1.4 - curTongue * 1.5));
        tongueRef.current.setAttribute('rx', String(Math.max(4, halfW * 0.52)));
        tongueRef.current.setAttribute('ry', String(Math.max(2, 3.8 * open + curTongue * 1.5)));
        tongueRef.current.setAttribute('opacity', tongueVis.toFixed(2));
      }

      // Sculpted Upper Lip with Cupid's Bow
      if (upperLipRef.current) {
        const bowDip = upperInnerY - lipThickUpper + 1.1;
        const peakY = upperInnerY - lipThickUpper - 0.9;
        const d = `M ${cx - halfW - 1.2} ${lipCornerY + 0.2}
          Q ${cx - halfW * 0.48} ${peakY} ${cx - 3.6} ${peakY + 0.2}
          Q ${cx} ${bowDip} ${cx + 3.6} ${peakY + 0.2}
          Q ${cx + halfW * 0.48} ${peakY} ${cx + halfW + 1.2} ${lipCornerY + 0.2}
          Q ${cx} ${upperInnerY + 0.7} ${cx - halfW - 1.2} ${lipCornerY + 0.2} Z`;
        upperLipRef.current.setAttribute('d', d);
      }

      // Full Sculpted Lower Lip
      if (lowerLipRef.current) {
        const outerBottomY = lowerInnerY + lipThickLower + open * 1.2;
        const d = `M ${cx - halfW - 0.8} ${lipCornerY + 0.4}
          Q ${cx} ${lowerInnerY - 0.2} ${cx + halfW + 0.8} ${lipCornerY + 0.4}
          Q ${cx + halfW * 0.52} ${outerBottomY} ${cx} ${outerBottomY + 0.7}
          Q ${cx - halfW * 0.52} ${outerBottomY} ${cx - halfW - 0.8} ${lipCornerY + 0.4} Z`;
        lowerLipRef.current.setAttribute('d', d);
      }

      // Lower Lip Specular Gloss Highlight
      if (lipHighlightRef.current) {
        const hlY = lowerInnerY + lipThickLower * 0.55;
        const hlW = Math.max(4, halfW * 0.36);
        lipHighlightRef.current.setAttribute(
          'd',
          `M ${cx - hlW} ${hlY} Q ${cx} ${hlY + 1.8} ${cx + hlW} ${hlY}`
        );
      }

      // Subtle jaw drop on wide vowels (keeps forehead, temples, and ears anchored to hair)
      const jawDrop = open * 3.6;
      if (chinRef.current) {
        const jd = jawDrop;
        chinRef.current.setAttribute(
          'd',
          `M 50 86 C 50 50 72 34 100 34 C 128 34 150 50 150 86 C 150 ${(120 + jd * 0.35).toFixed(2)} 134 ${(156 + jd).toFixed(2)} 100 ${(162 + jd).toFixed(2)} C 66 ${(156 + jd).toFixed(2)} 50 ${(120 + jd * 0.35).toFixed(2)} 50 86 Z`
        );
      }
      if (jawShadowRef.current) {
        jawShadowRef.current.setAttribute('cy', (164 + jawDrop * 0.72).toFixed(2));
      }

      // Eyelids (curtain sweeps smoothly downward from top anchor above eye clip)
      const lidEdgeY = 82.5 + blinkAmount * 19.5; // 82.5 (open) -> 102 (fully closed)
      const lidCurveY = 80.5 + blinkAmount * 22.0; // gentle rounded upper-lid arch
      const lashCtrlY = 82.8 + blinkAmount * 15.2; // 82.8 (open arch) -> 98.0 (relaxed closed lid line)
      const lashEndY = 93.0 + blinkAmount * 2.2;
      if (leftUpperLidRef.current) {
        leftUpperLidRef.current.setAttribute(
          'd',
          `M 60 74 L 90 74 L 90 ${lidEdgeY.toFixed(2)} Q 75 ${lidCurveY.toFixed(2)} 60 ${lidEdgeY.toFixed(2)} Z`
        );
      }
      if (rightUpperLidRef.current) {
        rightUpperLidRef.current.setAttribute(
          'd',
          `M 110 74 L 140 74 L 140 ${lidEdgeY.toFixed(2)} Q 125 ${lidCurveY.toFixed(2)} 110 ${lidEdgeY.toFixed(2)} Z`
        );
      }
      if (leftUpperLashRef.current) {
        leftUpperLashRef.current.setAttribute(
          'd',
          `M 61 ${lashEndY.toFixed(2)} Q 75 ${lashCtrlY.toFixed(2)} 89 ${(lashEndY - 0.3).toFixed(2)}`
        );
      }
      if (rightUpperLashRef.current) {
        rightUpperLashRef.current.setAttribute(
          'd',
          `M 111 ${(lashEndY - 0.3).toFixed(2)} Q 125 ${lashCtrlY.toFixed(2)} 139 ${lashEndY.toFixed(2)}`
        );
      }

      // Subtle natural eye gaze drift (engaged toward driver)
      const gazeX = prefersReduced ? 0 : Math.sin(elapsed * 0.55) * 0.7;
      const gazeY = prefersReduced ? 0 : Math.cos(elapsed * 0.42) * 0.4;
      if (leftPupilGroupRef.current) {
        leftPupilGroupRef.current.setAttribute('transform', `translate(${gazeX.toFixed(2)} ${gazeY.toFixed(2)})`);
      }
      if (rightPupilGroupRef.current) {
        rightPupilGroupRef.current.setAttribute('transform', `translate(${gazeX.toFixed(2)} ${gazeY.toFixed(2)})`);
      }

      // Eyebrow expressiveness (gentle lift on speech emphasis)
      const browLift = -curEnergy * 3.1 - (prefersReduced ? 0 : Math.sin(elapsed * 1.1) * 0.35);
      if (leftBrowRef.current) {
        leftBrowRef.current.setAttribute('transform', `translate(0 ${browLift.toFixed(2)})`);
      }
      if (rightBrowRef.current) {
        rightBrowRef.current.setAttribute('transform', `translate(0 ${browLift.toFixed(2)})`);
      }

      // Subtle breathing & speaking head nod/tilt
      if (!prefersReduced) {
        const breathY = Math.sin(elapsed * 1.65) * 1.5;
        const headTilt =
          Math.sin(elapsed * 0.7) * 0.8 + (speakingRef.current ? Math.sin(elapsed * 4.2) * 1.3 * curEnergy : 0);
        const headNodY =
          breathY * 0.65 + (speakingRef.current ? Math.sin(elapsed * 5.8) * 1.4 * curEnergy : 0);

        if (torsoGroupRef.current) {
          torsoGroupRef.current.setAttribute('transform', `translate(0 ${(breathY * 0.65).toFixed(2)})`);
        }
        if (headGroupRef.current) {
          headGroupRef.current.setAttribute(
            'transform',
            `translate(0 ${headNodY.toFixed(2)}) rotate(${headTilt.toFixed(2)} 100 130)`
          );
        }
      }

      // Reactive speaking voice aura ring
      if (voiceRingRef.current) {
        const scale = 1 + curEnergy * 0.05;
        voiceRingRef.current.style.opacity = speakingRef.current ? (0.35 + curEnergy * 0.55).toFixed(2) : '0';
        voiceRingRef.current.style.transform = `scale(${scale.toFixed(3)})`;
      }

      rafId = requestAnimationFrame(updateFrame);
    };

    rafId = requestAnimationFrame(updateFrame);
    return () => cancelAnimationFrame(rafId);
  }, [visible, minimized]);

  const stopListeningCleanly = useCallback((abort = false) => {
    if (listenTimeoutRef.current !== null) {
      window.clearTimeout(listenTimeoutRef.current);
      listenTimeoutRef.current = null;
    }
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        if (abort && typeof rec.abort === 'function') {
          rec.abort();
        } else {
          rec.stop();
        }
      } catch {
        // ignore
      }
    }
    setListening(false);
    setMicRequesting(false);
  }, []);

  // Cleanup speech recognition & pending reply timers on unmount or hide
  useEffect(() => {
    if (!visible || minimized) {
      stopListeningCleanly(true);
    }
    return () => {
      stopListeningCleanly(true);
      if (replyTimerRef.current !== null) {
        window.clearTimeout(replyTimerRef.current);
        replyTimerRef.current = null;
      }
    };
  }, [visible, minimized, stopListeningCleanly]);

  const scheduleSpokenReply = useCallback(
    (phrase: string, shouldTranslate = false) => {
      if (replyTimerRef.current !== null) {
        window.clearTimeout(replyTimerRef.current);
        replyTimerRef.current = null;
      }
      const speechLang = language.speechLang;
      const langCode = language.code;
      const needsLiveTranslate =
        shouldTranslate && !langCode.toLowerCase().startsWith('es');

      const speakFinal = (textToSpeak: string) => {
        setSubtitle(textToSpeak);
        // Small delay lets mobile OS release the microphone session before starting TTS (prevents audio freeze!)
        replyTimerRef.current = window.setTimeout(() => {
          replyTimerRef.current = null;
          speakNavigation(textToSpeak, volume, muted, true, speechLang);
        }, 180);
      };

      if (needsLiveTranslate) {
        setSubtitle(phrase);
        void translateTextLive(phrase, langCode)
          .then((translated) => speakFinal(translated || phrase))
          .catch(() => speakFinal(phrase));
      } else {
        speakFinal(phrase);
      }
    },
    [volume, muted, language.code, language.speechLang]
  );

  const handleListenAndRepeat = useCallback(() => {
    setMicNote(null);
    setMicDenied(false);

    if (listening || recognitionRef.current) {
      stopListeningCleanly(false);
      setSubtitle(lastInstruction || t('sofiaReady'));
      return;
    }

    // Stop active voice output FIRST so phone audio session doesn't deadlock with the microphone
    stopSpeaking();
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;

    // 1. Best path: invoke SpeechRecognition.start() SYNCHRONOUSLY inside the tap gesture.
    // Calling getUserMedia() before SpeechRecognition causes audio deadlocks/freezes on iOS Safari & Android WebView!
    if (Ctor) {
      try {
        const rec = new Ctor();
        rec.lang = language.speechLang;
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.continuous = false;
        gotResultRef.current = false;
        recognitionRef.current = rec;

        rec.onresult = (ev) => {
          const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
          gotResultRef.current = true;
          stopListeningCleanly(false);
          if (transcript) {
            const returned = onVoiceInput?.(transcript);
            const reply = returned || transcript;
            scheduleSpokenReply(reply, Boolean(returned));
          }
        };

        rec.onerror = (ev) => {
          stopListeningCleanly(true);
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            setMicDenied(true);
            setMicNote(t('micBlocked'));
            setSubtitle(t('micBlocked'));
          } else if (ev.error === 'no-speech') {
            setMicNote(t('micNoSpeech'));
          } else if (ev.error === 'audio-capture') {
            setMicNote(t('micBusy'));
          } else if (ev.error !== 'aborted') {
            setMicNote(t('micRetry'));
          }
        };

        rec.onend = () => {
          if (listenTimeoutRef.current !== null) {
            window.clearTimeout(listenTimeoutRef.current);
            listenTimeoutRef.current = null;
          }
          recognitionRef.current = null;
          setListening(false);
          if (!gotResultRef.current) {
            setSubtitle((prev) =>
              prev === t('listenPrompt') ? lastInstruction || t('sofiaReady') : prev
            );
          }
        };

        setListening(true);
        setSubtitle(t('listenPrompt'));
        rec.start();

        // Safety timeout so the microphone can NEVER stay stuck or freeze the app
        listenTimeoutRef.current = window.setTimeout(() => {
          if (recognitionRef.current) {
            stopListeningCleanly(true);
            setMicNote(t('micTimeout'));
          }
        }, 12000);
      } catch {
        stopListeningCleanly(true);
        setShowTextBox(true);
        setMicNote(t('micUnavailable'));
      }
      return;
    }

    // 2. Fallback when SpeechRecognition is unavailable: request permission cleanly with timeout and open text box
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      setMicRequesting(true);
      setSubtitle(t('listenPrompt'));
      const timer = window.setTimeout(() => {
        setMicRequesting(false);
        setShowTextBox(true);
        setMicNote(t('micUnavailable'));
      }, 4500);

      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          window.clearTimeout(timer);
          stream.getTracks().forEach((track) => track.stop());
          setMicRequesting(false);
          setShowTextBox(true);
          setSubtitle(t('writePlaceholder'));
          setMicNote(t('micUnavailable'));
        })
        .catch(() => {
          window.clearTimeout(timer);
          setMicRequesting(false);
          setMicDenied(true);
          setShowTextBox(true);
          setMicNote(t('micBlocked'));
        });
      return;
    }

    setShowTextBox(true);
    setMicNote(t('micUnavailable'));
  }, [listening, lastInstruction, language.speechLang, onVoiceInput, scheduleSpokenReply, stopListeningCleanly, t]);

  const handleSpeakCustomText = () => {
    const text = customText.trim();
    if (!text) return;
    stopListeningCleanly(true);
    const returned = onVoiceInput?.(text);
    const reply = returned || text;
    const needsLiveTranslate =
      Boolean(returned) && !language.code.toLowerCase().startsWith('es');
    const speechLang = language.speechLang;
    if (needsLiveTranslate) {
      setSubtitle(reply);
      void translateTextLive(reply, language.code)
        .then((translated) => {
          const out = translated || reply;
          setSubtitle(out);
          speakNavigation(out, volume, muted, true, speechLang);
        })
        .catch(() => speakNavigation(reply, volume, muted, true, speechLang));
    } else {
      setSubtitle(reply);
      speakNavigation(reply, volume, muted, true, speechLang);
    }
    setCustomText('');
    setShowTextBox(false);
    setMicNote(null);
  };

  if (!visible) return null;

  // Compact minimized chip on the side
  if (minimized) {
    return (
      <div className="fixed left-3 sm:left-4 top-[102px] sm:top-[112px] z-[35] pointer-events-auto sheet-enter">
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="liquid-glass-strong glass-sheen h-12 pl-2 pr-3.5 rounded-2xl flex items-center gap-2.5 shadow-xl"
        >
          <span className="relative w-8 h-8 rounded-xl overflow-hidden bg-gradient-to-br from-sky-500 to-indigo-700 flex items-center justify-center shrink-0">
            <span className="text-xs font-display font-bold text-white">S</span>
            {isSpeaking && (
              <span className="absolute inset-0 ring-2 ring-sky-300 rounded-xl animate-pulse" />
            )}
          </span>
          <span className="text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">
            {t('sofiaChip')}
          </span>
          <ChevronDown className="w-4 h-4 text-slate-500" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed left-3 sm:left-4 top-[102px] sm:top-[112px] z-[35] w-[178px] sm:w-[206px] pointer-events-auto sheet-enter">
      <div className="liquid-glass-strong glass-sheen rounded-3xl overflow-hidden shadow-2xl">
        {/* Top micro header */}
        <div className="flex items-center justify-between px-3 pt-2.5 pb-1.5">
          <div className="min-w-0">
            <div className="font-display text-xs font-bold text-slate-900 dark:text-white leading-none truncate">
              {t('sofiaName')}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {listening ? t('listening') : isSpeaking ? t('speaking') : t('routeAssistant')}
            </div>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setMinimized(true)}
              aria-label="Minimizar asistente"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Ocultar asistente"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Animated Human Portrait Stage */}
        <div className="relative mx-2.5 rounded-2xl overflow-hidden bg-gradient-to-b from-sky-900 via-slate-900 to-indigo-950 aspect-[4/4.2] border border-white/25">
          {/* Dynamic speaking aura glow */}
          <div
            ref={voiceRingRef}
            className="absolute inset-0 pointer-events-none transition-opacity duration-150"
            style={{
              opacity: 0,
              background:
                'radial-gradient(circle at 50% 62%, rgba(56, 189, 248, 0.38) 0%, rgba(14, 165, 233, 0.08) 52%, transparent 75%)',
            }}
          />

          <svg
            viewBox="0 0 200 212"
            className="relative w-full h-full block"
            role="img"
            aria-label="Asistente virtual Sofía hablando con movimiento facial"
          >
            <defs>
              {/* Soft studio backdrop glow */}
              <radialGradient id="studioGlow" cx="50%" cy="42%" r="60%">
                <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.34" />
                <stop offset="55%" stopColor="#1e293b" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
              </radialGradient>

              {/* Warm realistic skin shading */}
              <radialGradient id="faceSkin" cx="46%" cy="38%" r="62%">
                <stop offset="0%" stopColor="#fae0cb" />
                <stop offset="55%" stopColor="#ecc2a3" />
                <stop offset="100%" stopColor="#cfa07f" />
              </radialGradient>

              <linearGradient id="neckSkin" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#bf8e6d" />
                <stop offset="45%" stopColor="#dca988" />
                <stop offset="100%" stopColor="#e5b899" />
              </linearGradient>

              <linearGradient id="hairGrad" x1="0.2" y1="0" x2="0.8" y2="1">
                <stop offset="0%" stopColor="#4a3123" />
                <stop offset="48%" stopColor="#2c1c14" />
                <stop offset="100%" stopColor="#1c110c" />
              </linearGradient>

              <linearGradient id="hairShine" x1="0" y1="0" x2="1" y2="0.4">
                <stop offset="0%" stopColor="#9c7052" stopOpacity="0" />
                <stop offset="45%" stopColor="#c49572" stopOpacity="0.42" />
                <stop offset="100%" stopColor="#9c7052" stopOpacity="0" />
              </linearGradient>

              <radialGradient id="cheekBlush" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#e07a6d" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#e07a6d" stopOpacity="0" />
              </radialGradient>

              <radialGradient id="irisGrad" cx="45%" cy="42%" r="58%">
                <stop offset="0%" stopColor="#9a7248" />
                <stop offset="58%" stopColor="#5c3d22" />
                <stop offset="100%" stopColor="#2c1a0e" />
              </radialGradient>

              <linearGradient id="upperLipGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#b9565a" />
                <stop offset="100%" stopColor="#963d42" />
              </linearGradient>

              <linearGradient id="lowerLipGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#cf6a6e" />
                <stop offset="100%" stopColor="#a7464b" />
              </linearGradient>

              <linearGradient id="cavityGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#28090c" />
                <stop offset="100%" stopColor="#57151c" />
              </linearGradient>

              <linearGradient id="jacketGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1e3a5f" />
                <stop offset="100%" stopColor="#0f1f36" />
              </linearGradient>

              <clipPath id="leftEyeClip">
                <path d="M 62 93 Q 75 84 88 93 Q 75 100 62 93 Z" />
              </clipPath>
              <clipPath id="rightEyeClip">
                <path d="M 112 93 Q 125 84 138 93 Q 125 100 112 93 Z" />
              </clipPath>
            </defs>

            <rect width="200" height="212" fill="url(#studioGlow)" />

            {/* Breathing Shoulders & Smart Blazer */}
            <g ref={torsoGroupRef}>
              {/* Back hair flowing over shoulders */}
              <path
                d="M 48 92 C 42 132 34 166 40 212 L 160 212 C 166 166 158 132 152 92 Z"
                fill="url(#hairGrad)"
              />

              {/* Neck */}
              <path d="M 80 144 L 80 182 Q 100 198 120 182 L 120 144 Z" fill="url(#neckSkin)" />

              {/* Soft collar blouse */}
              <path
                d="M 68 176 Q 100 206 132 176 L 142 212 L 58 212 Z"
                fill="#e2e8f0"
              />

              {/* Smart navy jacket */}
              <path
                d="M 22 212 C 26 184 52 171 75 168 L 100 202 L 125 168 C 148 171 174 184 178 212 Z"
                fill="url(#jacketGrad)"
              />
              {/* Jacket lapels */}
              <path d="M 75 168 L 100 202 L 84 212 L 64 176 Z" fill="#172c49" />
              <path d="M 125 168 L 100 202 L 116 212 L 136 176 Z" fill="#172c49" />
              {/* Small AuraRuta earpiece glint */}
              <path d="M 142 184 L 150 184" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />
            </g>

            {/* Animated Head */}
            <g ref={headGroupRef}>
              {/* Under-chin ambient shadow */}
              <ellipse ref={jawShadowRef} cx="100" cy="164" rx="22" ry="9" fill="#6b422a" opacity="0.28" />

              {/* Ears */}
              <ellipse cx="47" cy="100" rx="6.5" ry="11.5" fill="#d9a886" />
              <ellipse cx="153" cy="100" rx="6.5" ry="11.5" fill="#d9a886" />
              {/* Small pearl/silver earrings */}
              <circle cx="47.5" cy="111.5" r="2.2" fill="#e0f2fe" />
              <circle cx="152.5" cy="111.5" r="2.2" fill="#e0f2fe" />

              {/* Outer Face Base */}
              <path
                ref={chinRef}
                d="M 50 86 C 50 50 72 34 100 34 C 128 34 150 50 150 86 C 150 120 134 156 100 162 C 66 156 50 120 50 86 Z"
                fill="url(#faceSkin)"
              />

              {/* Subtle Cheek Blush & Contour */}
              <ellipse cx="69" cy="114" rx="14" ry="8.5" fill="url(#cheekBlush)" />
              <ellipse cx="131" cy="114" rx="14" ry="8.5" fill="url(#cheekBlush)" />
              <ellipse cx="100" cy="60" rx="26" ry="11" fill="#fff4ea" opacity="0.16" />

              {/* Eyebrows */}
              <path
                ref={leftBrowRef}
                d="M 59 80 Q 73 72.5 89 77.5"
                stroke="#322017"
                strokeWidth="3.6"
                strokeLinecap="round"
                fill="none"
              />
              <path
                ref={rightBrowRef}
                d="M 111 77.5 Q 127 72.5 141 80"
                stroke="#322017"
                strokeWidth="3.6"
                strokeLinecap="round"
                fill="none"
              />

              {/* Left Eye */}
              <g>
                <path d="M 62 93 Q 75 84 88 93 Q 75 100 62 93 Z" fill="#f8fafc" />
                <g clipPath="url(#leftEyeClip)">
                  <g ref={leftPupilGroupRef}>
                    <circle cx="75.5" cy="92.5" r="5.6" fill="url(#irisGrad)" />
                    <circle cx="75.5" cy="92.5" r="2.7" fill="#0f0906" />
                    <circle cx="73.4" cy="90.3" r="1.45" fill="#ffffff" />
                    <circle cx="77.4" cy="94.1" r="0.7" fill="#ffffff" opacity="0.7" />
                  </g>
                  {/* Animated upper eyelid skin cover */}
                  <path ref={leftUpperLidRef} d="M 60 74 L 90 74 L 90 82.5 Q 75 80.5 60 82.5 Z" fill="#d8a888" />
                </g>
                {/* Eyelash line */}
                <path ref={leftUpperLashRef} d="M 61 93 Q 75 82.8 89 92.7" stroke="#1e1410" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                <path d="M 64 95.5 Q 75 100.5 86 95.5" stroke="#a67559" strokeWidth="0.9" fill="none" opacity="0.55" />
              </g>

              {/* Right Eye */}
              <g>
                <path d="M 112 93 Q 125 84 138 93 Q 125 100 112 93 Z" fill="#f8fafc" />
                <g clipPath="url(#rightEyeClip)">
                  <g ref={rightPupilGroupRef}>
                    <circle cx="124.5" cy="92.5" r="5.6" fill="url(#irisGrad)" />
                    <circle cx="124.5" cy="92.5" r="2.7" fill="#0f0906" />
                    <circle cx="122.4" cy="90.3" r="1.45" fill="#ffffff" />
                    <circle cx="126.4" cy="94.1" r="0.7" fill="#ffffff" opacity="0.7" />
                  </g>
                  <path ref={rightUpperLidRef} d="M 110 74 L 140 74 L 140 82.5 Q 125 80.5 110 82.5 Z" fill="#d8a888" />
                </g>
                <path ref={rightUpperLashRef} d="M 111 92.7 Q 125 82.8 139 93" stroke="#1e1410" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                <path d="M 114 95.5 Q 125 100.5 136 95.5" stroke="#a67559" strokeWidth="0.9" fill="none" opacity="0.55" />
              </g>

              {/* Sculpted Nose */}
              <path
                d="M 100 88 L 97.5 110 Q 100 115.5 106.5 113.5"
                stroke="#be8c6c"
                strokeWidth="1.6"
                strokeLinecap="round"
                fill="none"
                opacity="0.6"
              />
              <path
                d="M 99.5 92 L 98.8 109"
                stroke="#fff7ee"
                strokeWidth="2.1"
                strokeLinecap="round"
                opacity="0.34"
              />
              <ellipse cx="95.5" cy="113.5" rx="2.3" ry="1.2" fill="#9a694c" opacity="0.45" />
              <ellipse cx="104.5" cy="113.5" rx="2.3" ry="1.2" fill="#9a694c" opacity="0.45" />

              {/* Real-Time Viseme-Driven Mouth */}
              <g>
                <path ref={mouthCavityRef} d="M 85 128 Q 100 128 115 128 Q 100 129 85 128 Z" fill="url(#cavityGrad)" opacity="0" />
                <path ref={upperTeethRef} d="" fill="#f8fafc" opacity="0" />
                <ellipse ref={tongueRef} cx="100" cy="133" rx="7" ry="3" fill="#c95b63" opacity="0" />
                <path ref={upperLipRef} d="M 83 128 Q 100 123 117 128 Q 100 128 83 128 Z" fill="url(#upperLipGrad)" />
                <path ref={lowerLipRef} d="M 84 128 Q 100 128 116 128 Q 100 136 84 128 Z" fill="url(#lowerLipGrad)" />
                <path ref={lipHighlightRef} d="M 94 132 Q 100 133.5 106 132" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.38" />
              </g>

              {/* Soft natural front hair & side parting */}
              <path
                d="M 46 92 C 42 52 65 24 102 24 C 138 24 160 50 154 92 C 149 74 140 58 122 50 C 102 58 84 62 66 56 C 56 64 50 76 46 92 Z"
                fill="url(#hairGrad)"
              />
              <path
                d="M 52 62 C 74 36 112 30 144 54"
                stroke="url(#hairShine)"
                strokeWidth="7"
                strokeLinecap="round"
                fill="none"
              />
              {/* Side framing hair locks */}
              <path
                d="M 50 74 C 46 96 47 118 54 136 C 42 124 38 100 44 76 Z"
                fill="#291a12"
              />
              <path
                d="M 150 74 C 154 96 153 118 146 136 C 158 124 162 100 156 76 Z"
                fill="#291a12"
              />
            </g>
          </svg>

          {/* Live voice wave bars when actively speaking */}
          {isSpeaking && (
            <div
              aria-hidden="true"
              className="absolute bottom-2.5 left-2.5 h-6 px-2 rounded-lg bg-slate-950/60 backdrop-blur-md border border-sky-300/35 flex items-center gap-[3px]"
            >
              <span className="w-[3px] h-2.5 bg-sky-300 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-[3px] h-4 bg-white rounded-full animate-bounce" style={{ animationDelay: '120ms' }} />
              <span className="w-[3px] h-3 bg-sky-300 rounded-full animate-bounce" style={{ animationDelay: '240ms' }} />
            </div>
          )}

          {/* Compact Mute badge inside corner of portrait */}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? t('unmuteVoice') : t('muteVoice')}
            className="absolute bottom-2 right-2 w-8 h-8 rounded-xl bg-slate-950/60 backdrop-blur-md border border-white/25 text-white flex items-center justify-center hover:bg-slate-900/80 transition-colors"
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-300" /> : <Volume2 className="w-4 h-4 text-sky-300" />}
          </button>
        </div>

        {/* Live Subtitle with real-time spoken word highlight */}
        <div className="px-3 pt-2 pb-1.5">
          <p className="text-[11px] leading-snug text-slate-700 dark:text-slate-200 line-clamp-3 min-h-[2.6em]">
            {isSpeaking && activeWord
              ? subtitle.split(/(\s+)/).map((tok, i) => {
                  const cleanTok = tok.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
                  const cleanActive = activeWord.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
                  const match = cleanActive.length > 0 && cleanTok === cleanActive;
                  return match ? (
                    <span
                      key={`${i}-${tok}`}
                      className="text-sky-700 dark:text-sky-300 font-bold underline decoration-sky-400/70 underline-offset-2"
                    >
                      {tok}
                    </span>
                  ) : (
                    <span key={`${i}-${tok}`}>{tok}</span>
                  );
                })
              : subtitle}
          </p>
          {micNote && (
            <p className="text-[10px] text-amber-700 dark:text-amber-300 mt-1 leading-tight">
              {micNote}
            </p>
          )}
          {micDenied && (
            <button
              type="button"
              onClick={() => void handleListenAndRepeat()}
              className="btn-3d btn-3d-amber mt-1.5 w-full h-8 rounded-xl text-[10px] font-bold flex items-center justify-center gap-1"
            >
              <Mic className="w-3 h-3" />
              {t('allowMic')}
            </button>
          )}
        </div>

        {/* Optional text reader input */}
        {showTextBox && (
          <div className="px-2.5 pb-2 flex items-center gap-1.5">
            <input
              type="text"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSpeakCustomText();
              }}
              placeholder={t('writePlaceholder')}
              className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-white/75 dark:bg-slate-900/75 border border-slate-900/12 dark:border-white/15 text-[11px] text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500/45"
            />
            <button
              type="button"
              onClick={handleSpeakCustomText}
              aria-label={t('repeat')}
              className="btn-3d btn-3d-primary w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Controls: Repeat | Mic Repeat | Read Text */}
        <div className="px-2.5 pb-2.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              replayLastSpoken(
                volume,
                muted,
                lastInstruction || t('sofiaGreeting')
              )
            }
            title={t('repeat')}
            className="btn-3d btn-3d-glass flex-1 h-9 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            {t('repeat')}
          </button>
          <button
            type="button"
            disabled={micRequesting}
            onClick={() => void handleListenAndRepeat()}
            title={listening ? 'Detener escucha' : 'Hablar para que repita'}
            aria-label={listening ? 'Detener micrófono' : 'Hablar para que repita'}
            className={`btn-3d w-9 h-9 rounded-xl flex items-center justify-center shrink-0 disabled:opacity-70 ${
              listening ? 'btn-3d-amber' : 'btn-3d-primary'
            }`}
          >
            {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setShowTextBox((p) => !p)}
            title="Escribir texto para que lo lea"
            aria-label="Escribir texto"
            className="btn-3d btn-3d-glass w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          >
            <MessageSquareText className="w-3.5 h-3.5 text-slate-700 dark:text-slate-200" />
          </button>
        </div>
      </div>
    </div>
  );
}
