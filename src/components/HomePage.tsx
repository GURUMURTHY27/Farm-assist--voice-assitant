import React, { useEffect, useRef, useState } from 'react';
import {
  CloudSun,
  Sprout,
  Microscope,
  TrendingUp,
  FlaskConical,
  Calculator,
  ShieldCheck,
  Mic,
  Phone,
  Send,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { LanguageCode, LocationInfo, PageId, WeatherForecast } from '../types';
import { getSpeechLocale, t } from '../i18n/translations';
import { api } from '../utils/api';

type AgriculturalSeason = 'kharif' | 'rabi' | 'zaid';

/**
 * Configurable Indian Agricultural Season Mapping by 0-indexed month (0 = Jan .. 11 = Dec).
 * - Kharif: June (5) to October (9) — monsoon sowing
 * - Rabi: November (10) to February (1) — winter sowing
 * - Zaid: March (2) to May (4) — summer short season
 * Overlap choices:
 * - March (2) overlaps late Rabi harvest & Zaid sowing -> mapped to 'zaid'
 * - June (5) overlaps end of Zaid & monsoon onset -> mapped to 'kharif'
 */
const INDIAN_SEASON_MONTH_MAP: Record<number, AgriculturalSeason> = {
  0: 'rabi',
  1: 'rabi',
  2: 'zaid',
  3: 'zaid',
  4: 'zaid',
  5: 'kharif',
  6: 'kharif',
  7: 'kharif',
  8: 'kharif',
  9: 'kharif',
  10: 'rabi',
  11: 'rabi',
};

function getGreetingKey(hour: number) {
  if (hour >= 5 && hour <= 11) return 'heroGreetingMorning' as const;
  if (hour >= 12 && hour <= 16) return 'heroGreetingAfternoon' as const;
  if (hour >= 17 && hour <= 20) return 'heroGreetingEvening' as const;
  return 'heroGreetingNight' as const;
}

function getSeasonKey(season: AgriculturalSeason) {
  if (season === 'kharif') return 'seasonKharifShort' as const;
  if (season === 'rabi') return 'seasonRabiShort' as const;
  return 'seasonZaidShort' as const;
}

interface HomePageProps {
  language: LanguageCode;
  location: LocationInfo;
  weather: WeatherForecast | null;
  tempUnit: 'C' | 'F';
  onLocationChange: (loc: LocationInfo) => void;
  onNavigate: (page: PageId) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  language,
  onNavigate,
}) => {
  const [infoModal, setInfoModal] = useState<'about' | 'privacy' | 'terms' | 'contact' | 'faq' | null>(null);
  const [feedbackForm, setFeedbackForm] = useState({ name: '', contact: '', category: 'Feedback', message: '' });
  const [feedbackStatus, setFeedbackStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [isHeroVisible, setIsHeroVisible] = useState(true);
  const [isTabVisible, setIsTabVisible] = useState(
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isLowPowerOrMobile, setIsLowPowerOrMobile] = useState(false);
  const heroRef = useRef<HTMLElement | null>(null);

  // Recalculate greeting and date every minute without requiring a page reload
  useEffect(() => {
    setNow(new Date());
    const intervalId = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, []);

  // Pause hero breeze animation when off-screen, tab-hidden, or when user prefers reduced motion
  useEffect(() => {
    const motionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setPrefersReducedMotion(Boolean(motionMq?.matches));
    syncMotion();
    motionMq?.addEventListener?.('change', syncMotion);

    const checkDevice = () => {
      const lowCores = typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4;
      const smallViewport = window.innerWidth < 640;
      setIsLowPowerOrMobile(lowCores || smallViewport);
    };
    checkDevice();
    window.addEventListener('resize', checkDevice);

    const onVisibility = () => setIsTabVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);

    let observer: IntersectionObserver | null = null;
    if (heroRef.current && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        ([entry]) => setIsHeroVisible(entry.isIntersecting),
        { threshold: 0.05 }
      );
      observer.observe(heroRef.current);
    }

    return () => {
      motionMq?.removeEventListener?.('change', syncMotion);
      window.removeEventListener('resize', checkDevice);
      document.removeEventListener('visibilitychange', onVisibility);
      observer?.disconnect();
    };
  }, []);

  const greetingText = t(language, getGreetingKey(now.getHours()));
  const formattedDate = new Intl.DateTimeFormat(getSpeechLocale(language), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
  const currentSeason = INDIAN_SEASON_MONTH_MAP[now.getMonth()] ?? 'kharif';
  const seasonNameText = t(language, getSeasonKey(currentSeason));
  const fullSeasonText = `${seasonNameText} ${t(language, 'seasonSuffix')}`;
  const animActive = !prefersReducedMotion && isHeroVisible && isTabVisible;

  const featureCards: Array<{
    id: PageId;
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'weather',
      title: t(language, 'weatherTitle'),
      description: t(language, 'weatherCardDesc'),
      icon: CloudSun,
    },
    {
      id: 'crop-adviser',
      title: t(language, 'cropAdviserTitle'),
      description: t(language, 'cropAdviserCardDesc'),
      icon: Sprout,
    },
    {
      id: 'crop-disease',
      title: t(language, 'cropDiseaseTitle'),
      description: t(language, 'cropDiseaseCardDesc'),
      icon: Microscope,
    },
    {
      id: 'crop-yield',
      title: t(language, 'cropYieldTitle'),
      description: t(language, 'cropYieldCardDesc'),
      icon: TrendingUp,
    },
  ];

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackStatus(null);
    try {
      await api.submitFeedback(feedbackForm);
      setFeedbackStatus({ ok: true, text: t(language, 'feedbackSaved') });
      setFeedbackForm({ name: '', contact: '', category: 'Feedback', message: '' });
    } catch (err: any) {
      setFeedbackStatus({ ok: false, text: err.message || t(language, 'feedbackFailed') });
    }
  };

  return (
    <div className="bg-white text-slate-950 min-h-[calc(100vh-4rem)] flex flex-col justify-between">
      {/* HERO SECTION — Dark-Green Field Background with Subtle Foreground Grass Breeze */}
      <section
        ref={heroRef}
        className={`hero-section relative overflow-hidden w-full text-white ${
          prefersReducedMotion ? '' : animActive ? 'hero-anim-active' : 'hero-anim-paused'
        }`}
      >
        {/* Static realistic agricultural field background (sky, trees, horizon remain still) */}
        {!heroImgFailed && (
          <img
            src="/hero-field.jpg"
            alt=""
            aria-hidden="true"
            onError={() => setHeroImgFailed(true)}
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center"
          />
        )}

        {/* Subtle dark-green readability gradient over upper/mid hero without brightening or re-tinting */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-black/30 to-emerald-950/60"
        />

        {/* Subtle, staggered foreground crop/grass breeze layers (lower foreground only) */}
        {!prefersReducedMotion && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] overflow-hidden"
            style={{
              WebkitMaskImage: 'linear-gradient(to top, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.45) 60%, transparent 100%)',
              maskImage: 'linear-gradient(to top, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.45) 60%, transparent 100%)',
            }}
          >
            <svg
              viewBox="0 0 1440 220"
              preserveAspectRatio="none"
              className="hero-grass-layer hero-grass-layer-1 absolute bottom-0 -left-4 w-[calc(100%+2rem)] h-full opacity-55"
            >
              <path
                fill="#0d2b18"
                d="M0,220 L0,168 Q22,102 44,172 Q68,88 92,166 Q116,96 140,170 Q168,84 192,168 Q218,98 242,172 Q266,86 290,166 Q318,94 344,170 Q370,82 396,166 Q422,96 448,172 Q474,88 500,168 Q528,96 556,170 Q584,82 612,166 Q638,94 666,172 Q694,86 722,168 Q748,98 774,170 Q802,84 830,166 Q858,96 886,172 Q914,88 942,168 Q970,94 998,170 Q1026,82 1054,166 Q1082,98 1110,172 Q1138,86 1166,168 Q1194,94 1222,170 Q1250,84 1278,166 Q1306,96 1334,172 Q1362,88 1390,168 Q1416,96 1440,170 L1440,220 Z"
              />
            </svg>

            {!isLowPowerOrMobile && (
              <>
                <svg
                  viewBox="0 0 1440 220"
                  preserveAspectRatio="none"
                  className="hero-grass-layer hero-grass-layer-2 absolute bottom-0 -left-4 w-[calc(100%+2rem)] h-[88%] opacity-45"
                >
                  <path
                    fill="#144023"
                    d="M0,220 L0,176 Q28,112 56,178 Q84,104 114,174 Q142,116 172,178 Q202,102 232,174 Q262,114 292,178 Q322,106 352,174 Q382,118 412,178 Q442,104 472,174 Q502,112 532,178 Q562,102 592,174 Q622,116 652,178 Q682,106 712,174 Q742,112 772,178 Q802,104 832,174 Q862,118 892,178 Q922,102 952,174 Q982,114 1012,178 Q1042,106 1072,174 Q1102,112 1132,178 Q1162,104 1192,174 Q1222,116 1252,178 Q1282,102 1312,174 Q1342,114 1372,178 Q1406,108 1440,176 L1440,220 Z"
                  />
                </svg>

                <svg
                  viewBox="0 0 1440 220"
                  preserveAspectRatio="none"
                  className="hero-grass-layer hero-grass-layer-3 absolute bottom-0 -left-4 w-[calc(100%+2rem)] h-[76%] opacity-40"
                >
                  <path
                    fill="#1a522d"
                    d="M0,220 L0,182 Q34,126 68,184 Q102,120 136,180 Q170,128 204,184 Q238,118 272,180 Q306,126 340,184 Q374,122 408,180 Q442,130 476,184 Q510,118 544,180 Q578,126 612,184 Q646,120 680,180 Q714,128 748,184 Q782,122 816,180 Q850,126 884,184 Q918,118 952,180 Q986,128 1020,184 Q1054,120 1088,180 Q1122,126 1156,184 Q1190,122 1224,180 Q1258,128 1292,184 Q1326,118 1360,180 Q1400,126 1440,182 L1440,220 Z"
                  />
                </svg>
              </>
            )}
          </div>
        )}

        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 pt-16 pb-14 sm:pt-24 sm:pb-20 text-center">
          {/* Date Greeting & Season Badge directly above the main hero heading */}
          <div className="mb-5 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3">
            <p className="hero-text-shadow font-serif text-sm sm:text-base font-medium tracking-wide text-white sm:whitespace-nowrap">
              {greetingText} · {formattedDate}
            </p>
            <span
              aria-label={`${t(language, 'currentSeasonLabel')}: ${fullSeasonText}`}
              className="hero-season-badge inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium text-white"
            >
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full bg-amber-300 shrink-0"
              />
              <span>{fullSeasonText}</span>
            </span>
          </div>

          <h1 className="hero-text-shadow text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white">
            {t(language, 'welcomeTitle')}
          </h1>
          <p className="hero-text-shadow mt-4 text-base sm:text-xl text-slate-100 max-w-2xl mx-auto">
            {t(language, 'heroSubtitle')}
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6">
        {/* MAIN HIGHLIGHT */}
        <section className="pt-10 pb-10 sm:pb-12 text-center">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2440]">
            {t(language, 'welcomeSubtitle')}
          </h2>
        </section>

        {/* FOUR EQUAL-SIZED HORIZONTAL FEATURE CARDS */}
        <section aria-label="Core AI Modules" className="pb-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
            {featureCards.map((card) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.id}
                  className="rounded-2xl bg-[#F3F4F6] border border-slate-200/90 shadow-sm hover:shadow-md hover:border-slate-300 transition-all p-6 sm:p-7 flex flex-col justify-between"
                >
                  <div>
                    <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center mb-5 shadow-sm">
                      <Icon className="w-5 h-5 text-[#162D4C]" />
                    </div>
                    <h3 className="text-lg font-bold text-[#0F2440] tracking-tight">
                      {card.title}
                    </h3>
                    <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                      {card.description}
                    </p>
                  </div>

                  <div className="pt-6">
                    <button
                      type="button"
                      onClick={() => onNavigate(card.id)}
                      className="inline-flex items-center justify-center rounded-lg bg-[#162D4C] hover:bg-[#0D1E35] text-white text-sm font-medium px-5 py-2.5 shadow-sm transition cursor-pointer"
                    >
                      {t(language, 'exploreBtn')}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* MINIMAL SECONDARY TOOLS ACCESS STRIP (Keeps homepage clean while exposing all modules) */}
        <section className="pb-16 border-t border-slate-100 pt-10">
          <p className="text-center text-xs font-semibold uppercase tracking-[0.16em] text-slate-400 mb-5">
            {t(language, 'additionalToolsHeading')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {[
              { id: 'soil-analysis' as PageId, label: t(language, 'soilTitle'), icon: FlaskConical },
              { id: 'cost-estimation' as PageId, label: t(language, 'costTitle'), icon: Calculator },
              { id: 'pest-management' as PageId, label: t(language, 'pestTitle'), icon: ShieldCheck },
              { id: 'voice-assistant' as PageId, label: t(language, 'navVoiceAssistant'), icon: Mic },
            ].map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onNavigate(tool.id)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-800 transition cursor-pointer shadow-sm"
                >
                  <Icon className="w-4 h-4 text-[#162D4C]" />
                  <span>{tool.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* CLEAN MINIMAL FOOTER */}
      <footer className="border-t border-slate-200 bg-slate-50/70 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-600">
          <p className="font-semibold text-slate-900">{t(language, 'footerTagline')}</p>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <button type="button" onClick={() => setInfoModal('about')} className="hover:text-slate-950 cursor-pointer">
              {t(language, 'aboutUs')}
            </button>
            <button type="button" onClick={() => onNavigate('crop-adviser')} className="hover:text-slate-950 cursor-pointer">
              {t(language, 'ourFeatures')}
            </button>
            <button type="button" onClick={() => setInfoModal('faq')} className="hover:text-slate-950 cursor-pointer">
              {t(language, 'helpFaq')}
            </button>
            <button type="button" onClick={() => setInfoModal('contact')} className="hover:text-slate-950 cursor-pointer">
              {t(language, 'contactUs')} & {t(language, 'feedback')}
            </button>
            <button type="button" onClick={() => setInfoModal('privacy')} className="hover:text-slate-950 cursor-pointer">
              {t(language, 'privacyPolicy')}
            </button>
            <button type="button" onClick={() => setInfoModal('terms')} className="hover:text-slate-950 cursor-pointer">
              {t(language, 'termsConditions')}
            </button>
          </div>
        </div>
      </footer>

      {/* CLEAN MODALS FOR ABOUT / ADVANTAGES / LIMITATIONS / FAQ / CONTACT / POLICIES */}
      {infoModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white text-slate-950 rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 sm:p-8 space-y-5 shadow-xl">
            {infoModal === 'about' && (
              <>
                <h3 className="text-xl font-bold text-[#0F2440]">
                  {t(language, 'aboutUs')} — {t(language, 'brandName')}
                </h3>
                <p className="text-sm text-slate-600">{t(language, 'aboutModalBody')}</p>
                <div className="grid sm:grid-cols-2 gap-4 pt-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                    <div className="flex items-center gap-1.5 font-semibold text-sm text-slate-900">
                      <CheckCircle2 className="w-4 h-4 text-green-600" />
                      <span>{t(language, 'advantagesTitle')}</span>
                    </div>
                    <ul className="text-xs text-slate-600 space-y-1.5">
                      <li>• {t(language, 'adv1')}</li>
                      <li>• {t(language, 'adv2')}</li>
                      <li>• {t(language, 'adv3')}</li>
                      <li>• {t(language, 'adv4')}</li>
                      <li>• {t(language, 'adv5')}</li>
                    </ul>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                    <div className="flex items-center gap-1.5 font-semibold text-sm text-slate-900">
                      <AlertTriangle className="w-4 h-4 text-slate-700" />
                      <span>{t(language, 'limitationsTitle')}</span>
                    </div>
                    <ul className="text-xs text-slate-600 space-y-1.5">
                      <li>• {t(language, 'lim1')}</li>
                      <li>• {t(language, 'lim2')}</li>
                      <li>• {t(language, 'lim3')}</li>
                      <li className="pt-1 font-medium text-slate-800 flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-green-600" />
                        {t(language, 'futureLine')}
                      </li>
                    </ul>
                  </div>
                </div>
              </>
            )}

            {infoModal === 'faq' && (
              <>
                <h3 className="text-xl font-bold text-[#0F2440]">{t(language, 'faqTitle')}</h3>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    {t(language, 'helplinesLabel')}
                  </span>
                  <div className="flex flex-wrap gap-3 text-xs font-semibold">
                    <a href="tel:18001801551" className="inline-flex items-center gap-1 text-[#162D4C]">
                      <Phone className="w-3.5 h-3.5 text-green-600" /> 1800-180-1551
                    </a>
                    <a href="tel:+918041237890" className="inline-flex items-center gap-1 text-[#162D4C]">
                      <Phone className="w-3.5 h-3.5" /> +91 80 4123 7890
                    </a>
                  </div>
                </div>
                <div className="space-y-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">{t(language, 'faqQ1')}</p>
                    <p className="text-xs text-slate-600 mt-0.5">{t(language, 'faqA1')}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">{t(language, 'faqQ2')}</p>
                    <p className="text-xs text-slate-600 mt-0.5">{t(language, 'faqA2')}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">{t(language, 'faqQ3')}</p>
                    <p className="text-xs text-slate-600 mt-0.5">{t(language, 'faqA3')}</p>
                  </div>
                </div>
              </>
            )}

            {infoModal === 'contact' && (
              <>
                <h3 className="text-xl font-bold text-[#0F2440]">{t(language, 'contactTitle')}</h3>
                <p className="text-xs text-slate-600">
                  {t(language, 'helplinesLabel')}: <strong>1800-180-1551</strong> · <strong>+91 80 4123 7890</strong>
                </p>
                <form onSubmit={handleFeedbackSubmit} className="space-y-3">
                  <input
                    type="text"
                    required
                    value={feedbackForm.name}
                    onChange={(e) => setFeedbackForm({ ...feedbackForm, name: e.target.value })}
                    placeholder={t(language, 'yourNameRequired')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={feedbackForm.contact}
                    onChange={(e) => setFeedbackForm({ ...feedbackForm, contact: e.target.value })}
                    placeholder={t(language, 'phoneEmailOptional')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <textarea
                    required
                    rows={3}
                    value={feedbackForm.message}
                    onChange={(e) => setFeedbackForm({ ...feedbackForm, message: e.target.value })}
                    placeholder={t(language, 'yourMessageRequired')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#162D4C] hover:bg-[#0D1E35] text-white text-sm font-medium px-4 py-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>{t(language, 'submitBtn')}</span>
                  </button>
                  {feedbackStatus && (
                    <p className={`text-xs ${feedbackStatus.ok ? 'text-green-700' : 'text-red-600'}`}>
                      {feedbackStatus.text}
                    </p>
                  )}
                </form>
              </>
            )}

            {(infoModal === 'privacy' || infoModal === 'terms') && (
              <>
                <h3 className="text-xl font-bold text-[#0F2440]">
                  {infoModal === 'privacy' ? t(language, 'privacyPolicy') : t(language, 'termsConditions')}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {infoModal === 'privacy' ? t(language, 'privacyBody') : t(language, 'termsBody')}
                </p>
              </>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="rounded-lg bg-[#162D4C] text-white text-sm font-medium px-4 py-2 cursor-pointer"
              >
                {t(language, 'closeBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
