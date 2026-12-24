export type Lang = 'ru' | 'ar' | 'en' | 'fr' | 'zh' | 'hi';

export interface LangMeta {
  code: Lang;
  short: string;
  nativeName: string;
  dir: 'ltr' | 'rtl';
  localeTag: string;
}

export const LANG_LIST: LangMeta[] = [
  { code: 'ru', short: 'RU', nativeName: 'Русский', dir: 'ltr', localeTag: 'ru-RU' },
  { code: 'ar', short: 'AR', nativeName: 'العربية', dir: 'rtl', localeTag: 'ar-SA' },
  { code: 'en', short: 'EN', nativeName: 'English', dir: 'ltr', localeTag: 'en-US' },
  { code: 'fr', short: 'FR', nativeName: 'Français', dir: 'ltr', localeTag: 'fr-FR' },
  { code: 'zh', short: 'ZH', nativeName: '中文', dir: 'ltr', localeTag: 'zh-CN' },
  { code: 'hi', short: 'HI', nativeName: 'हिन्दी', dir: 'ltr', localeTag: 'hi-IN' },
];

export const LANG_MAP: Record<Lang, LangMeta> = Object.fromEntries(
  LANG_LIST.map((item) => [item.code, item])
) as Record<Lang, LangMeta>;

export interface Translations {
  nav: {
    capabilities: string;
    engine: string;
    pricing: string;
    apps: string;
    faq: string;
    activate: string;
    profile: string;
    installApp: string;
  };
  hero: {
    badgeActive: (n: number) => string;
    badgeFallback: string;
    headlineLine1: string;
    headlineLine2: string;
    subheadline: string;
    ctaPrimary: string;
    ctaSecondary: string;
    metricNodes: string;
    metricPing: string;
    metricRotation: string;
    metricRotationVal: string;
    metricVerify: string;
    metricVerifyVal: string;
  };
  capabilities: {
    eyebrow: string;
    title: string;
    subtitle: string;
    cards: {
      reality: { tag: string; title: string; desc: string };
      gemini: { tag: string; title: string; desc: string };
      split: { tag: string; title: string; desc: string };
      rotation: { tag: string; title: string; desc: string };
      happ: { tag: string; title: string; desc: string };
    };
  };
  engine: {
    eyebrow: string;
    title: string;
    subtitle: string;
    frame1Title: string;
    frame1Heading: string;
    frame1Desc: string;
    frame1Steps: Array<{ stage: string; label: string; meta: string }>;
    frame2Title: string;
    frame2Heading: string;
    frame2Desc: string;
    directLabel: string;
    proxyLabel: string;
  };
  pricing: {
    eyebrow: string;
    title: string;
    subtitle: string;
    bestValue: string;
    plan1m: { name: string; price: string; period: string; desc: string };
    plan3m: { name: string; price: string; period: string; desc: string };
    features: string[];
    buyBtn: string;
    fairUseFootnote: string;
    modal: {
      title: string;
      subtitle: string;
      payBtn: string;
      instructionTitle: string;
      instructionBody: string;
      haveCodeBtn: string;
      close: string;
    };
  };
  activation: {
    eyebrow: string;
    title: string;
    subtitle: string;
    placeholder: string;
    submitBtn: string;
    submitting: string;
    hint: string;
    modalTitle: string;
    modalSubtitle: string;
  };
  apps: {
    eyebrow: string;
    title: string;
    subtitle: string;
    download: string;
    steps: Array<{ num: string; title: string; desc: string }>;
  };
  faq: {
    eyebrow: string;
    title: string;
    items: Array<{ q: string; a: string }>;
  };
  platformsStrip: {
    label: string;
  };
  footer: {
    tagline: string;
    rights: string;
    activateLink: string;
    profileLink: string;
  };
  profile: {
    title: string;
    backHome: string;
    logout: string;
    installApp: string;
    userId: string;
    planLabel: string;
    planNames: Record<'1m' | '3m' | 'custom', string>;
    statusActive: string;
    statusExpired: string;
    statusBanned: string;
    countdownTitle: string;
    days: string;
    hours: string;
    minutes: string;
    seconds: string;
    expiresAt: string;
    activeNodes: string;
    expiredNotice: string;
    renew1m: string;
    renew3m: string;
    bannedNotice: string;
    vaultTitle: string;
    vaultSubtitle: string;
    copyHappBtn: string;
    copied: string;
    addDirectBtn: string;
    showQrBtn: string;
    hideQrBtn: string;
    qrHint: string;
    fairUseTitle: string;
    fairUseBody: string;
    chatTitle: string;
    chatSubtitle: string;
    chatEmpty: string;
    chatPlaceholder: string;
    chatSend: string;
    chatYou: string;
    chatAdmin: string;
    loading: string;
  };
  admin: {
    vaultSubtitle: string;
    operatorPassword: string;
    passwordPlaceholder: string;
    enterBtn: string;
    verifying: string;
    returnHome: string;
    navUsers: string;
    navCodes: string;
    navSources: string;
    navServers: string;
    navSettings: string;
    runScanner: string;
    dispatching: string;
    publicSite: string;
    signOut: string;
    unreadChat: string;
    verifiedNodes: string;
    showDetails: string;
    refresh: string;
    usersTitle: string;
    usersSubtitle: string;
    codesTitle: string;
    codesSubtitle: string;
    sourcesTitle: string;
    sourcesSubtitle: string;
    serversTitle: string;
    serversSubtitle: string;
    serversEmpty: string;
    settingsTitle: string;
    settingsSubtitle: string;
  };
}
