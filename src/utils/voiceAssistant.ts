import { LanguageCode, PageId } from '../types';
import { getSpeechLocale, t } from '../i18n/translations';

export interface ReadableSegment {
  text: string;
  element: HTMLElement | null;
  kind: 'heading' | 'text' | 'action' | 'form-field' | 'guidance' | 'result';
  focusElement?: HTMLElement | null;
}

export interface VoiceReaderState {
  status: 'idle' | 'reading' | 'paused';
  currentIndex: number;
  totalSegments: number;
  currentText: string;
  speed: number;
  autoReadOnNavigate: boolean;
  micListening: boolean;
  micError: string;
  statusMessage: string;
}

const HIGHLIGHT_ATTR = 'data-voice-reading-active';

function isElementVisible(el: HTMLElement): boolean {
  if (!el || el.closest('[data-voice-ui="true"]')) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  const tag = el.tagName.toLowerCase();
  if (['script', 'style', 'noscript', 'svg', 'path'].includes(tag)) return false;

  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function getControlLabel(el: HTMLElement): string {
  const aria = el.getAttribute('aria-label');
  if (aria) return aria.trim();

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const labelEl = document.getElementById(labelledBy);
    if (labelEl?.textContent) return labelEl.textContent.trim();
  }

  const id = el.getAttribute('id');
  if (id) {
    const labelFor = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (labelFor?.textContent) return labelFor.textContent.trim();
  }

  const parentLabel = el.closest('label');
  if (parentLabel?.textContent) return parentLabel.textContent.trim();

  const prevEl = el.previousElementSibling;
  if (prevEl && prevEl.tagName.toLowerCase() === 'label' && prevEl.textContent) {
    return prevEl.textContent.trim();
  }

  const placeholder = el.getAttribute('placeholder');
  if (placeholder) return placeholder.trim();

  const title = el.getAttribute('title');
  if (title) return title.trim();

  return (el.textContent || '').replace(/\s+/g, ' ').trim();
}

function splitIntoSentences(text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= 165) return [clean];

  const parts = clean.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [clean];
  const chunks: string[] = [];
  let buf = '';
  for (const part of parts) {
    const p = part.trim();
    if (!p) continue;
    if ((buf + ' ' + p).trim().length <= 165) {
      buf = (buf + ' ' + p).trim();
    } else {
      if (buf) chunks.push(buf);
      buf = p;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

function pickVoiceForLanguage(lang: LanguageCode): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const desired = getSpeechLocale(lang).toLowerCase();
  const short = desired.split('-')[0];

  return (
    voices.find((v) => v.lang.toLowerCase() === desired) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(short)) ||
    voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
    voices[0]
  );
}

/**
 * Extracts actual visible DOM content in visual reading order using TreeWalker + semantic controls.
 */
export function extractPageSegments(activePage: PageId, language: LanguageCode = 'en'): ReadableSegment[] {
  const mainEl = document.querySelector('main') || document.body;
  const segments: ReadableSegment[] = [];
  const seenText = new Set<string>();

  const addSegment = (seg: ReadableSegment) => {
    const norm = seg.text.replace(/\s+/g, ' ').trim();
    if (!norm || norm.length < 2) return;
    if (seenText.has(norm) && seg.kind !== 'guidance') return;
    seenText.add(norm);
    segments.push({ ...seg, text: norm });
  };

  // Walk visible blocks inside <main>
  const selector = 'h1, h2, h3, h4, p, li, summary, label, input, select, textarea, button, a[href], [role="alert"]';
  const nodes = Array.from(mainEl.querySelectorAll<HTMLElement>(selector));

  for (const el of nodes) {
    if (!isElementVisible(el)) continue;

    // Avoid duplicating child button/link text inside paragraphs or summaries
    if (el.tagName === 'P' && el.closest('button, a')) continue;
    if (el.tagName === 'LABEL' && el.querySelector('input, select, textarea')) continue;

    const tag = el.tagName.toLowerCase();

    if (tag === 'input' || tag === 'select' || tag === 'textarea') {
      const inputType = (el as HTMLInputElement).type;
      if (inputType === 'hidden' || inputType === 'file') {
        if (inputType === 'file') {
          addSegment({
            text: t(language, 'voiceGuideUploadField'),
            element: el.closest('label') || el,
            kind: 'form-field',
            focusElement: el.closest('label') || el,
          });
        }
        continue;
      }
      const fieldLabel = getControlLabel(el);
      if (fieldLabel) {
        addSegment({
          text: `${t(language, 'voiceGuideFieldPrefix')}: ${fieldLabel}. ${t(language, 'voiceGuideFieldSuffix')}`,
          element: el,
          kind: 'form-field',
          focusElement: el,
        });
      }
      continue;
    }

    if (tag === 'button' || tag === 'a') {
      const label = getControlLabel(el);
      if (label) {
        addSegment({
          text: `${tag === 'a' ? t(language, 'voiceGuideLinkPrefix') : t(language, 'voiceGuideButtonPrefix')}: ${label}`,
          element: el,
          kind: 'action',
          focusElement: el,
        });
      }
      continue;
    }

    // Use TreeWalker on text nodes of the element to ensure no hidden/script text leaks
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let collected = '';
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (parent && !isElementVisible(parent)) continue;
      collected += ' ' + (node.textContent || '');
    }
    const text = collected.replace(/\s+/g, ' ').trim();
    if (!text) continue;

    const isHeading = /^h[1-4]$/.test(tag);
    addSegment({
      text,
      element: el,
      kind: isHeading ? 'heading' : 'text',
    });
  }

  // Step-by-step navigation guidance strictly referencing actual DOM controls present
  const navButtons = Array.from(document.querySelectorAll<HTMLElement>('header nav button, main button'));
  const hasNavText = (needle: string) =>
    navButtons.some((b) => isElementVisible(b) && (b.textContent || '').toLowerCase().includes(needle.toLowerCase()));

  if (activePage === 'home') {
    if (hasNavText(t(language, 'navWeather')) || hasNavText(t(language, 'weatherTitle')) || hasNavText('Weather')) {
      addSegment({
        text: t(language, 'voiceGuideHomeWeather'),
        element: null,
        kind: 'guidance',
      });
    }
    if (hasNavText(t(language, 'navCropAdviser')) || hasNavText(t(language, 'cropAdviserTitle')) || hasNavText('Crop Adviser')) {
      addSegment({
        text: t(language, 'voiceGuideHomeAdviser'),
        element: null,
        kind: 'guidance',
      });
    }
    if (hasNavText(t(language, 'navCropDisease')) || hasNavText(t(language, 'cropDiseaseTitle')) || hasNavText('Crop Diseases')) {
      addSegment({
        text: t(language, 'voiceGuideHomeDisease'),
        element: null,
        kind: 'guidance',
      });
    }
    if (hasNavText(t(language, 'navCropYield')) || hasNavText(t(language, 'cropYieldTitle')) || hasNavText('Crop Yield')) {
      addSegment({
        text: t(language, 'voiceGuideHomeYield'),
        element: null,
        kind: 'guidance',
      });
    }
  } else {
    const submitBtn = mainEl.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (submitBtn && isElementVisible(submitBtn)) {
      addSegment({
        text: `${t(language, 'voiceGuideSubmitPrefix')} ${getControlLabel(submitBtn)}.`,
        element: submitBtn,
        kind: 'guidance',
        focusElement: submitBtn,
      });
    }
  }

  return segments;
}

class VoiceAssistantController {
  private state: VoiceReaderState = {
    status: 'idle',
    currentIndex: 0,
    totalSegments: 0,
    currentText: '',
    speed: 1.0,
    autoReadOnNavigate: false,
    micListening: false,
    micError: '',
    statusMessage: 'Voice Assistant ready.',
  };

  private segments: ReadableSegment[] = [];
  private listeners = new Set<(s: VoiceReaderState) => void>();
  private language: LanguageCode = 'en';
  private voiceEnabled = true;
  private activePage: PageId = 'home';
  private activeHighlightEl: HTMLElement | null = null;
  private recognition: any = null;
  private mutationObserver: MutationObserver | null = null;
  private lastAnnouncedResult = '';
  private utteranceQueueToken = 0;

  subscribe(fn: (s: VoiceReaderState) => void): () => void {
    this.listeners.add(fn);
    fn({ ...this.state });
    return () => this.listeners.delete(fn);
  }

  private emit() {
    const snapshot = { ...this.state };
    this.listeners.forEach((fn) => fn(snapshot));
  }

  private clearHighlight() {
    if (this.activeHighlightEl) {
      this.activeHighlightEl.style.outline = '';
      this.activeHighlightEl.style.outlineOffset = '';
      this.activeHighlightEl.removeAttribute(HIGHLIGHT_ATTR);
      this.activeHighlightEl = null;
    }
  }

  private highlightElement(el: HTMLElement | null, focusEl?: HTMLElement | null) {
    this.clearHighlight();
    if (!el) return;
    el.style.outline = '3px solid #16a34a';
    el.style.outlineOffset = '3px';
    el.setAttribute(HIGHLIGHT_ATTR, 'true');
    this.activeHighlightEl = el;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    el.scrollIntoView({
      block: 'center',
      behavior: prefersReduced ? 'auto' : 'smooth',
    });

    // Move focus to form inputs only (never modify values)
    if (focusEl && ['INPUT', 'SELECT', 'TEXTAREA'].includes(focusEl.tagName)) {
      focusEl.focus({ preventScroll: true });
    }
  }

  setConfig({
    language,
    voiceEnabled,
    activePage,
  }: {
    language: LanguageCode;
    voiceEnabled: boolean;
    activePage: PageId;
  }) {
    const pageChanged = this.activePage !== activePage;
    const langChanged = this.language !== language;
    this.language = language;
    this.voiceEnabled = voiceEnabled;
    this.activePage = activePage;

    if (!voiceEnabled) {
      this.stopReading();
      this.stopCommandMic();
      this.state.statusMessage = t(this.language, 'voiceStatusDisabled');
      this.emit();
      return;
    }

    if (langChanged && this.state.status === 'idle') {
      this.state.statusMessage = t(this.language, 'voiceStatusReady');
      this.emit();
    }

    if (pageChanged) {
      this.stopReading();
      if (this.state.autoReadOnNavigate) {
        setTimeout(() => this.startReading(), 250);
      }
    }
  }

  setSpeed(speed: number) {
    const clamped = Math.max(0.5, Math.min(2.0, Number(speed) || 1.0));
    this.state.speed = clamped;
    this.emit();
  }

  setAutoReadOnNavigate(enabled: boolean) {
    this.state.autoReadOnNavigate = enabled;
    this.emit();
  }

  startReading(fromIndex = 0) {
    if (!this.voiceEnabled) {
      this.state.statusMessage = t(this.language, 'voiceStatusEnableFirst');
      this.emit();
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.state.statusMessage = t(this.language, 'voiceStatusUnsupportedTts');
      this.emit();
      return;
    }

    this.segments = extractPageSegments(this.activePage, this.language);
    if (this.segments.length === 0) {
      this.state.statusMessage = t(this.language, 'voiceStatusNoContent');
      this.emit();
      return;
    }

    window.speechSynthesis.cancel();
    this.utteranceQueueToken++;
    this.state.status = 'reading';
    this.state.totalSegments = this.segments.length;
    this.state.currentIndex = Math.max(0, Math.min(fromIndex, this.segments.length - 1));
    this.state.statusMessage = `${t(this.language, 'voiceReadingBtn')} (${this.state.currentIndex + 1}/${this.segments.length})`;
    this.emit();
    this.speakCurrentSegment(this.utteranceQueueToken);
  }

  private speakCurrentSegment(token: number) {
    if (token !== this.utteranceQueueToken || this.state.status !== 'reading') return;
    if (this.state.currentIndex >= this.segments.length) {
      this.clearHighlight();
      this.state.status = 'idle';
      this.state.currentText = '';
      this.state.statusMessage = t(this.language, 'voiceStatusFinished');
      this.emit();
      return;
    }

    const seg = this.segments[this.state.currentIndex];
    this.state.currentText = seg.text;
    this.state.statusMessage = `${t(this.language, 'voiceReadingBtn')} (${this.state.currentIndex + 1}/${this.segments.length})`;
    this.highlightElement(seg.element, seg.focusElement);
    this.emit();

    const sentences = splitIntoSentences(seg.text);
    const voice = pickVoiceForLanguage(this.language);
    const locale = getSpeechLocale(this.language);

    const speakSentence = (sIdx: number) => {
      if (token !== this.utteranceQueueToken || this.state.status !== 'reading') return;
      if (sIdx >= sentences.length) {
        this.state.currentIndex += 1;
        this.speakCurrentSegment(token);
        return;
      }
      const utter = new SpeechSynthesisUtterance(sentences[sIdx]);
      utter.lang = voice?.lang || locale;
      if (voice) utter.voice = voice;
      utter.rate = this.state.speed;
      utter.onend = () => speakSentence(sIdx + 1);
      utter.onerror = () => speakSentence(sIdx + 1);
      window.speechSynthesis.speak(utter);
    };

    speakSentence(0);
  }

  pauseReading() {
    if (this.state.status !== 'reading') return;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.pause();
    }
    this.state.status = 'paused';
    this.state.statusMessage = t(this.language, 'voiceStatusPaused');
    this.emit();
  }

  resumeReading() {
    if (this.state.status !== 'paused') return;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.resume();
    }
    this.state.status = 'reading';
    this.state.statusMessage = t(this.language, 'voiceStatusResumed');
    this.emit();
  }

  stopReading() {
    this.utteranceQueueToken++;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.clearHighlight();
    this.state.status = 'idle';
    this.state.currentIndex = 0;
    this.state.currentText = '';
    this.state.statusMessage = this.voiceEnabled
      ? t(this.language, 'voiceStatusStopped')
      : t(this.language, 'voiceStatusDisabled');
    this.emit();
  }

  readNextSection() {
    if (this.segments.length === 0) {
      this.startReading(0);
      return;
    }
    const nextIdx = Math.min(this.segments.length - 1, this.state.currentIndex + 1);
    this.startReading(nextIdx);
  }

  repeatPrevious() {
    if (this.segments.length === 0) {
      this.startReading(0);
      return;
    }
    const prevIdx = Math.max(0, this.state.currentIndex - 1);
    this.startReading(prevIdx);
  }

  announceText(text: string) {
    if (!this.voiceEnabled || !text || text === this.lastAnnouncedResult) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.lastAnnouncedResult = text;
    window.speechSynthesis.cancel();
    const voice = pickVoiceForLanguage(this.language);
    const sentences = splitIntoSentences(text);
    for (const s of sentences) {
      const u = new SpeechSynthesisUtterance(s);
      u.lang = voice?.lang || getSpeechLocale(this.language);
      if (voice) u.voice = voice;
      u.rate = this.state.speed;
      window.speechSynthesis.speak(u);
    }
    this.state.statusMessage = text;
    this.emit();
  }

  startCommandMic() {
    if (!this.voiceEnabled) {
      this.state.micError = t(this.language, 'voiceStatusMicOff');
      this.emit();
      return;
    }
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) {
      this.state.micError = t(this.language, 'voiceStatusMicUnsupported');
      this.emit();
      return;
    }
    if (this.state.micListening) {
      this.stopCommandMic();
      return;
    }

    this.state.micError = '';
    const rec = new Ctor();
    rec.lang = getSpeechLocale(this.language);
    rec.continuous = true;
    rec.interimResults = false;

    rec.onresult = (event: any) => {
      const last = event.results[event.results.length - 1];
      const cmd = (last?.[0]?.transcript || '').toLowerCase().trim();
      if (!cmd) return;
      if (cmd.includes('start')) this.startReading(0);
      else if (cmd.includes('pause')) this.pauseReading();
      else if (cmd.includes('resume')) this.resumeReading();
      else if (cmd.includes('stop')) this.stopReading();
      else if (cmd.includes('next')) this.readNextSection();
      else if (cmd.includes('repeat') || cmd.includes('previous')) this.repeatPrevious();
    };

    rec.onerror = (event: any) => {
      this.state.micError =
        event.error === 'not-allowed'
          ? t(this.language, 'voiceStatusMicDenied')
          : `${t(this.language, 'voiceStatusMicUnsupported')} (${event.error})`;
      this.state.micListening = false;
      this.emit();
    };

    rec.onend = () => {
      this.state.micListening = false;
      this.emit();
    };

    this.recognition = rec;
    this.state.micListening = true;
    this.state.statusMessage = t(this.language, 'voiceStatusListeningCmds');
    this.emit();
    rec.start();
  }

  stopCommandMic() {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
    this.state.micListening = false;
    this.emit();
  }

  attachDomObserver() {
    if (typeof window === 'undefined' || this.mutationObserver) return;
    const target = document.querySelector('main');
    if (!target) return;

    this.mutationObserver = new MutationObserver((mutations) => {
      if (!this.voiceEnabled) return;
      for (const m of mutations) {
        for (const node of Array.from(m.addedNodes)) {
          if (!(node instanceof HTMLElement)) continue;
          const alertEl = node.matches('[role="alert"], [data-voice-announce="true"]')
            ? node
            : node.querySelector<HTMLElement>('[role="alert"], [data-voice-announce="true"]');
          if (alertEl && isElementVisible(alertEl)) {
            const msg = (alertEl.textContent || '').replace(/\s+/g, ' ').trim();
            if (msg) this.announceText(msg);
          }
        }
      }
    });

    this.mutationObserver.observe(target, { childList: true, subtree: true });
  }

  detachDomObserver() {
    if (this.mutationObserver) {
      this.mutationObserver.disconnect();
      this.mutationObserver = null;
    }
  }
}

export const voiceAssistant = new VoiceAssistantController();
