import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'ru' | 'en';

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
}

const RU: Translations = {
  nav: {
    capabilities: 'Возможности',
    engine: 'Движок',
    pricing: 'Тарифы',
    apps: 'Приложения',
    faq: 'FAQ',
    activate: 'Активировать код',
    profile: 'Профиль',
    installApp: 'Установить приложение',
  },
  hero: {
    badgeActive: (n) => `${n} АКТИВНЫХ УЗЛОВ • ОБХОД ТСПУ РФ + GEMINI VERIFIED`,
    badgeFallback: 'АВТО-РОТАЦИЯ 24/7 • ОБХОД ТСПУ РФ + GEMINI VERIFIED',
    headlineLine1: 'Невидимый туннель.',
    headlineLine2: 'Без блокировок.',
    subheadline:
      'VLESS REALITY + TCP-фрагментация нового поколения, спроектированная специально для России. Гарантированный доступ к Google Gemini, YouTube и AI-сервисам при нативной работе российских банков.',
    ctaPrimary: 'Получить доступ',
    ctaSecondary: 'У меня есть код активации',
    metricNodes: 'Проверенных узлов',
    metricPing: 'Средний пинг',
    metricRotation: 'Авто-ротация',
    metricRotationVal: 'Каждый час',
    metricVerify: 'Контроль качества',
    metricVerifyVal: 'РФ + Gemini',
  },
  capabilities: {
    eyebrow: 'ТАКТИЧЕСКИЕ ВОЗМОЖНОСТИ',
    title: 'Инженерный обход DPI, а не обычный VPN',
    subtitle:
      'Каждое соединение маскируется под легитимный TLS-трафик и дробит ClientHello на уровне TCP-пакетов — ТСПУ не видит VPN.',
    cards: {
      reality: {
        tag: 'ANTI-DPI CORE',
        title: 'VLESS REALITY + Finalmask Фрагментация',
        desc: 'Автоматическая инъекция фрагментации TLS ClientHello (10–20 байт) и отпечатка REALITY для стабильного прохождения ТСПУ на мобильных и домашних провайдерах РФ.',
      },
      gemini: {
        tag: 'LIVE AI CHECK',
        title: 'Гарантированный доступ к Gemini и AI',
        desc: 'Перед публикацией каждый сервер проходит реальную проверку через Xray-core на прямое открытие gemini.google.com без капчи и геоблокировок.',
      },
      split: {
        tag: 'RU SPLIT-TUNNEL',
        title: 'Умный сплит-туннель для РФ',
        desc: 'Сбер, Т-Банк, ВТБ, Госуслуги, Ozon, Wildberries, VK, Яндекс и *.ru автоматически идут напрямую — не нужно отключать VPN для банков и доставок.',
      },
      rotation: {
        tag: '60M AUTO-HEAL',
        title: 'Почасовая авто-ротация',
        desc: 'Каждые 60 минут движок отсеивает замедлившиеся или заблокированные узлы и бесшовно обновляет подписку прямо в приложении Happ.',
      },
      happ: {
        tag: 'ZERO-CONFIG',
        title: 'Зашифрованная подписка Happ',
        desc: 'Импорт в одно нажатие через защищённую ссылку happ://crypt5 с автообновлением каждый час и скрытой конфигурацией.',
      },
    },
  },
  engine: {
    eyebrow: 'ВНУТРИ ДВИЖКА',
    title: 'Трёхступенчатая верификация и маршрутизация',
    subtitle:
      'Никаких ручных списков и «мёртвых» серверов. В вашу подписку попадают только узлы, прошедшие все три автоматических барьера.',
    frame1Title: 'nullgate-engine — auto-rotate.yml',
    frame1Heading: 'Конвейер проверки узлов каждые 60 минут',
    frame1Desc:
      'Собственный Python + Xray-core воркер собирает пул VLESS REALITY, прогоняет реальный HTTPS-запрос к Gemini, проверяет доступность TCP-порта с российских узлов и собирает готовый JSON.',
    frame1Steps: [
      { stage: '01', label: 'Сбор источников (RU Priority + Global)', meta: 'VLESS REALITY / TLS' },
      { stage: '02', label: 'Туннель Xray-core + Тест Gemini 200 OK', meta: 'GeoIP + TTFB ≤ 1800ms' },
      { stage: '03', label: 'Проверка доступности из России', meta: 'RU TCP Handshake' },
      { stage: '04', label: 'Инъекция Finalmask + Split-Tunnel JSON', meta: 'Sync → Edge D1' },
    ],
    frame2Title: 'xray-routing — hybrid / IPIfNonMatch',
    frame2Heading: 'Умное разделение трафика без задержек',
    frame2Desc:
      'Российские сервисы и банковские приложения никогда не попадают под зарубежный IP — работают с минимальным пингом напрямую, пока зарубежные сервисы идут через зашифрованный канал.',
    directLabel: 'DIRECT (Напрямую)',
    proxyLabel: 'VLESS REALITY + Fragment',
  },
  pricing: {
    eyebrow: 'ПРОЗРАЧНЫЙ ДОСТУП',
    title: 'Честные тарифы без скрытых списаний',
    subtitle: 'Мгновенная выдача короткого зашифрованного кода активации сразу после оплаты через ggsel.',
    bestValue: 'ВЫГОДНО • СКИДКА 12%',
    plan1m: {
      name: '1 Месяц',
      price: '170 ₽',
      period: '/ 30 дней',
      desc: 'Идеально для старта и проверки стабильности на всех ваших устройствах.',
    },
    plan3m: {
      name: '3 Месяца',
      price: '450 ₽',
      period: '/ 90 дней',
      desc: 'Максимальная выгода и три месяца непрерывного защищённого доступа.',
    },
    features: [
      'Безлимитное количество устройств*',
      'Узлы с проверкой РФ ТСПУ + Google Gemini',
      'Почасовая авто-ротация серверов в Happ',
      'Умный сплит-туннель (банки и РФ напрямую)',
      'Личный кабинет и живой чат поддержки 24/7',
    ],
    buyBtn: 'Купить',
    fairUseFootnote:
      '* Нет жёсткого ограничения на число устройств — при одновременном подключении большего числа устройств на одной ссылке скорость распределяется между ними.',
    modal: {
      title: 'Безопасная оплата через ggsel',
      subtitle: 'Вы выбрали тариф:',
      payBtn: 'Перейти к оплате на ggsel',
      instructionTitle: 'Что делать после оплаты?',
      instructionBody:
        'После оплаты на ggsel скопируйте ваш короткий зашифрованный код активации и вставьте его в поле активации ниже на сайте NULLGATE — ваш личный кабинет и подписка Happ откроются мгновенно.',
      haveCodeBtn: 'У меня уже есть код — активировать',
      close: 'Закрыть',
    },
  },
  activation: {
    eyebrow: 'МГНОВЕННАЯ АКТИВАЦИЯ',
    title: 'Активируйте код и подключитесь за 15 секунд',
    subtitle:
      'Введите код, полученный на ggsel. При первом вводе код навсегда привязывается к вашему аккаунту; повторный ввод того же кода откроет ваш личный кабинет на любом новом устройстве.',
    placeholder: 'NG3M-XXXX-XXXX',
    submitBtn: 'Активировать и открыть профиль',
    submitting: 'Проверка кода...',
    hint: 'Регистр не важен • Поддерживается повторный вход по вашему привязанному коду',
    modalTitle: 'Активация доступа NULLGATE',
    modalSubtitle: 'Введите ваш код с ggsel для создания или входа в личный кабинет.',
  },
  apps: {
    eyebrow: 'КРОССПЛАТФОРМЕННЫЙ HAPP',
    title: 'Работает на всех ваших устройствах',
    subtitle:
      'Установите официальный клиент Happ — он нативно поддерживает JSON-подписки Xray с TCP-фрагментацией и автообновлением.',
    download: 'Скачать Happ',
    steps: [
      {
        num: '01',
        title: 'Купите код на ggsel',
        desc: 'Выберите тариф 1 или 3 месяца и моментально получите короткий код активации.',
      },
      {
        num: '02',
        title: 'Вставьте код на NULLGATE',
        desc: 'Откроется ваш защищённый профиль с зашифрованной ссылкой подписки и QR-кодом.',
      },
      {
        num: '03',
        title: 'Импорт в Happ в 1 клик',
        desc: 'Нажмите «Добавить в Happ» — серверы и правила маршрутизации настроятся сами.',
      },
    ],
  },
  faq: {
    eyebrow: 'ЧАСТЫЕ ВОПРОСЫ',
    title: 'Всё, что нужно знать перед подключением',
    items: [
      {
        q: 'Насколько стабильно NULLGATE работает в России на мобильных операторах?',
        a: 'В каждый конфиг автоматически инжектируется VLESS REALITY + TCP-фрагментация (finalmask tlshello 10–20 байт), а перед добавлением в базу каждый узел проверяется на TCP-доступность с российских серверов. Если какой-то IP начинает резать оператор, часовая авто-ротация автоматически заменяет его.',
      },
      {
        q: 'Точно ли будет открываться Google Gemini без ошибок региона?',
        a: 'Да. Наш движок проверяет каждый сервер через реальный Xray-core туннель прямым запросом к gemini.google.com/app. Узлы с геоблоком, капчей или выходным IP в РФ/РБ/Китае/Иране автоматически отбраковываются.',
      },
      {
        q: 'Нужно ли выключать VPN для Сбера, Т-Банка, Госуслуг или Ozon?',
        a: 'Нет. Внутри JSON-конфига вшиты правила умного сплит-туннелирования: российские банки, Госуслуги, маркетплейсы (Ozon, Wildberries, Avito), VK, Яндекс и все домены .ru автоматически идут напрямую через вашего провайдера.',
      },
      {
        q: 'Сколько устройств можно подключить по одной подписке?',
        a: 'Жёсткого лимита на количество устройств нет — вы можете добавить ссылку на телефон, ноутбук и планшет. Учитывайте лишь, что чем больше устройств одновременно активно качают трафик по одной ссылке, тем ниже будет скорость на каждом из них.',
      },
      {
        q: 'Как работает почасовая авто-ротация в Happ?',
        a: 'Подписка отдаёт заголовок profile-update-interval: 1. Приложение Happ само незаметно обновляет список лучших проверенных серверов каждый час, а также вы всегда можете нажать кнопку обновления вручную.',
      },
    ],
  },
  platformsStrip: {
    label: 'ПРОВЕРЕНО И СТАБИЛЬНО РАБОТАЕТ',
  },
  footer: {
    tagline: 'Невидимая инфраструктура VLESS REALITY + TCP Fragmentation.',
    rights: '© 2026 NULLGATE. Все права защищены.',
    activateLink: 'Активация кода',
    profileLink: 'Личный кабинет',
  },
  profile: {
    title: 'Личный кабинет',
    backHome: 'На главную',
    logout: 'Выйти',
    installApp: 'Установить приложение',
    userId: 'ID аккаунта',
    planLabel: 'Тариф',
    planNames: {
      '1m': '1 Месяц',
      '3m': '3 Месяца',
      custom: 'Индивидуальный',
    },
    statusActive: 'АКТИВЕН',
    statusExpired: 'ИСТЁК',
    statusBanned: 'ЗАБЛОКИРОВАН',
    countdownTitle: 'Оставшееся время доступа',
    days: 'ДНЕЙ',
    hours: 'ЧАСОВ',
    minutes: 'МИНУТ',
    seconds: 'СЕКУНД',
    expiresAt: 'Действует до',
    activeNodes: 'Активных узлов в пуле',
    expiredNotice:
      'Срок вашей подписки истёк. При обновлении Happ список серверов автоматически очистится. Продлите доступ через ggsel или напишите в поддержку ниже.',
    renew1m: 'Продлить на 1 месяц — 170 ₽',
    renew3m: 'Продлить на 3 месяца — 450 ₽',
    bannedNotice: 'Ваш аккаунт приостановлен администратором.',
    vaultTitle: 'Хранилище подключения Happ',
    vaultSubtitle:
      'Зашифрованная ссылка подписки с автообновлением каждый час и защитой параметров.',
    copyHappBtn: 'Скопировать зашифрованную ссылку Happ',
    copied: 'Ссылка скопирована!',
    addDirectBtn: 'Добавить сразу в Happ',
    showQrBtn: 'Показать QR-код',
    hideQrBtn: 'Скрыть QR-код',
    qrHint: 'Откройте Happ на телефоне → «+» → «Сканировать QR-код»',
    fairUseTitle: 'Политика использования устройств',
    fairUseBody:
      'Жёсткого ограничения на количество устройств по вашей подписке нет — однако обратите внимание: чем больше устройств подключено одновременно по одной ссылке, тем ниже будет скорость соединения.',
    chatTitle: 'Живой чат поддержки',
    chatSubtitle: 'Прямая связь с администратором NULLGATE • автообновление каждые 4 сек',
    chatEmpty: 'Есть вопрос по подключению или скорости? Напишите нам — ответим здесь.',
    chatPlaceholder: 'Напишите сообщение администратору...',
    chatSend: 'Отправить',
    chatYou: 'Вы',
    chatAdmin: 'Поддержка NULLGATE',
    loading: 'Загрузка защищённого профиля...',
  },
};

const EN: Translations = {
  nav: {
    capabilities: 'Capabilities',
    engine: 'Engine',
    pricing: 'Pricing',
    apps: 'Apps',
    faq: 'FAQ',
    activate: 'Activate Code',
    profile: 'Profile',
    installApp: 'Install App',
  },
  hero: {
    badgeActive: (n) => `${n} ACTIVE NODES • RUSSIA TSPU BYPASS + GEMINI VERIFIED`,
    badgeFallback: '24/7 AUTO-ROTATION • RUSSIA TSPU BYPASS + GEMINI VERIFIED',
    headlineLine1: 'Invisible Tunnel.',
    headlineLine2: 'Zero Blocks.',
    subheadline:
      'Next-generation VLESS REALITY + TCP Fragmentation engineered specifically for Russia. Guaranteed Google Gemini, YouTube, and AI access with native Russian banking pass-through.',
    ctaPrimary: 'Get Access',
    ctaSecondary: 'I Have an Activation Code',
    metricNodes: 'Verified Nodes',
    metricPing: 'Average Ping',
    metricRotation: 'Auto-Rotation',
    metricRotationVal: 'Every 60 min',
    metricVerify: 'Verification',
    metricVerifyVal: 'RU + Gemini',
  },
  capabilities: {
    eyebrow: 'TACTICAL CAPABILITIES',
    title: 'Engineered DPI Bypass, Not a Generic VPN',
    subtitle:
      'Every tunnel camouflages as legitimate TLS traffic and fragments ClientHello packets at the TCP layer — completely invisible to TSPU.',
    cards: {
      reality: {
        tag: 'ANTI-DPI CORE',
        title: 'VLESS REALITY + Finalmask Fragmentation',
        desc: 'Automatic injection of 10–20 byte TLS ClientHello fragmentation and REALITY fingerprints engineered to defeat Russian mobile and ISP DPI/TSPU.',
      },
      gemini: {
        tag: 'LIVE AI CHECK',
        title: 'Guaranteed Gemini & AI Access',
        desc: 'Every node is verified live through a real Xray-core tunnel against gemini.google.com — zero CAPTCHAs, zero unsupported-region blocks.',
      },
      split: {
        tag: 'RU SPLIT-TUNNEL',
        title: 'Smart Russian Split-Tunneling',
        desc: 'Sber, T-Bank, VTB, Gosuslugi, Ozon, Wildberries, VK, Yandex, and *.ru bypass the proxy automatically — keep VPN on 24/7.',
      },
      rotation: {
        tag: '60M AUTO-HEAL',
        title: 'Hourly Auto-Rotation',
        desc: 'Every 60 minutes our automated verifier purges throttled or blocked nodes and refreshes your Happ subscription seamlessly.',
      },
      happ: {
        tag: 'ZERO-CONFIG',
        title: 'Encrypted Happ Integration',
        desc: 'One-tap import via encrypted happ://crypt5 links with automatic hourly sync and locked settings protection.',
      },
    },
  },
  engine: {
    eyebrow: 'INSIDE THE ENGINE',
    title: '3-Stage Verification Pipeline & Smart Routing',
    subtitle:
      'Zero stale lists or dead endpoints. Only servers that pass all three automated real-world gates ever enter your subscription.',
    frame1Title: 'nullgate-engine — auto-rotate.yml',
    frame1Heading: 'Automated 60-Minute Node Verification',
    frame1Desc:
      'Our Python + Xray-core worker pool harvests VLESS REALITY pools, verifies live Gemini 200 OK reachability, checks TCP accessibility from Russia, and injects production Happ JSON.',
    frame1Steps: [
      { stage: '01', label: 'Sources Harvest (RU Priority + Global)', meta: 'VLESS REALITY / TLS' },
      { stage: '02', label: 'Xray-core Tunnel + Gemini 200 OK Test', meta: 'GeoIP + TTFB ≤ 1800ms' },
      { stage: '03', label: 'Russia Reachability Check', meta: 'RU TCP Handshake' },
      { stage: '04', label: 'Finalmask + Split-Tunnel JSON Injection', meta: 'Sync → Edge D1' },
    ],
    frame2Title: 'xray-routing — hybrid / IPIfNonMatch',
    frame2Heading: 'Zero-Friction Smart Split-Tunneling',
    frame2Desc:
      'Domestic Russian banks and marketplaces stay direct on your ISP with native ping, while Google Gemini, YouTube, and global platforms tunnel through stealth VLESS REALITY.',
    directLabel: 'DIRECT (Local ISP)',
    proxyLabel: 'VLESS REALITY + Fragment',
  },
  pricing: {
    eyebrow: 'TRANSPARENT ACCESS',
    title: 'Simple Pricing. Zero Recurring Traps.',
    subtitle: 'Instant delivery of a short encrypted activation code immediately after checkout on ggsel.',
    bestValue: 'BEST VALUE • SAVE 12%',
    plan1m: {
      name: '1 Month',
      price: '170 ₽',
      period: '/ 30 days',
      desc: 'Full stealth access to experience rock-solid Russia + Gemini performance.',
    },
    plan3m: {
      name: '3 Months',
      price: '450 ₽',
      period: '/ 90 days',
      desc: 'Best value for 90 days of uninterrupted, auto-rotating stealth access.',
    },
    features: [
      'Unlimited devices supported*',
      'Russia TSPU + Google Gemini verified nodes',
      'Hourly Auto-Rotation inside Happ',
      'Smart Russian Split-Tunneling (Banks direct)',
      'Personal Profile Portal & 24/7 Support Chat',
    ],
    buyBtn: 'Buy Now',
    fairUseFootnote:
      '* No hard device limit — however, the more devices connected simultaneously on the same link, the lower your per-device speed will be.',
    modal: {
      title: 'Secure Checkout via ggsel',
      subtitle: 'Selected plan:',
      payBtn: 'Pay securely via ggsel',
      instructionTitle: 'How to activate after payment',
      instructionBody:
        'After payment on ggsel, copy your short encrypted activation code and paste it below on NULLGATE to activate your account and unlock your Happ link instantly.',
      haveCodeBtn: 'I already have my code — Activate',
      close: 'Close',
    },
  },
  activation: {
    eyebrow: 'INSTANT ACTIVATION',
    title: 'Activate Your Code in 15 Seconds',
    subtitle:
      'Paste your activation code from ggsel. First redemption permanently binds the code to your account; entering the same code later logs you straight back into your profile on any device.',
    placeholder: 'NG3M-XXXX-XXXX',
    submitBtn: 'Activate & Open Profile',
    submitting: 'Verifying code...',
    hint: 'Case-insensitive • Use your bound code anytime to log back in',
    modalTitle: 'Activate NULLGATE Access',
    modalSubtitle: 'Enter your ggsel activation code to create or open your personal profile.',
  },
  apps: {
    eyebrow: 'CROSS-PLATFORM HAPP',
    title: 'Seamless Deployment Across Every Device',
    subtitle:
      'Install the official Happ client — built with native support for Xray JSON subscriptions, TCP fragmentation, and hourly auto-updates.',
    download: 'Get Happ',
    steps: [
      {
        num: '01',
        title: 'Buy on ggsel',
        desc: 'Choose 1 Month or 3 Months and receive your short encrypted activation code instantly.',
      },
      {
        num: '02',
        title: 'Paste code on NULLGATE',
        desc: 'Unlock your private profile portal with your encrypted Happ link and QR code.',
      },
      {
        num: '03',
        title: 'One-tap import to Happ',
        desc: 'Tap "Add Directly to Happ" — servers and split-tunnel routing configure automatically.',
      },
    ],
  },
  faq: {
    eyebrow: 'FREQUENTLY ASKED QUESTIONS',
    title: 'Everything You Need to Know',
    items: [
      {
        q: 'How reliable is NULLGATE on Russian mobile and home ISPs?',
        a: 'Every server config injects VLESS REALITY + TCP fragmentation (finalmask tlshello 10–20 bytes) and passes live TCP reachability checks from Russian nodes. If an ISP throttles an endpoint, hourly Auto-Rotation replaces it automatically.',
      },
      {
        q: 'Is Google Gemini guaranteed to work without geo-blocks?',
        a: 'Yes. Our automated engine tests every server through a real Xray-core tunnel directly against gemini.google.com/app, rejecting CAPTCHA pages, geo-blocked endpoints, and RU/BY/CN/IR/KP exit IPs.',
      },
      {
        q: 'Do Russian banking apps and Ozon/Wildberries work while connected?',
        a: 'Yes. Built-in split-tunneling automatically routes Sber, T-Bank, VTB, Gosuslugi, Ozon, Wildberries, Avito, VK, Yandex, and all .ru domains directly through your local ISP.',
      },
      {
        q: 'How many devices can I use on one subscription?',
        a: 'There is no hard device cap — you can install your link on phone, laptop, and tablet. Just keep in mind that connecting more devices simultaneously on the same link shares bandwidth and lowers per-device speed.',
      },
      {
        q: 'How does hourly Auto-Rotation work inside Happ?',
        a: 'Our subscription endpoint delivers profile-update-interval: 1. Happ refreshes your verified server pool automatically every hour, and you can also pull to refresh anytime.',
      },
    ],
  },
  platformsStrip: {
    label: 'VERIFIED & UNBLOCKED PLATFORMS',
  },
  footer: {
    tagline: 'Stealth VLESS REALITY + TCP Fragmentation Infrastructure.',
    rights: '© 2026 NULLGATE. All rights reserved.',
    activateLink: 'Activate Code',
    profileLink: 'Profile Portal',
  },
  profile: {
    title: 'Profile Portal',
    backHome: 'Home',
    logout: 'Sign Out',
    installApp: 'Install App',
    userId: 'Account ID',
    planLabel: 'Plan',
    planNames: {
      '1m': '1 Month',
      '3m': '3 Months',
      custom: 'Custom',
    },
    statusActive: 'ACTIVE',
    statusExpired: 'EXPIRED',
    statusBanned: 'SUSPENDED',
    countdownTitle: 'Remaining Access Time',
    days: 'DAYS',
    hours: 'HOURS',
    minutes: 'MIN',
    seconds: 'SEC',
    expiresAt: 'Expires on',
    activeNodes: 'Active Verified Nodes',
    expiredNotice:
      'Your subscription has expired. Happ will automatically clear servers on refresh. Renew instantly via ggsel or reach out in support chat below.',
    renew1m: 'Renew 1 Month — 170 ₽',
    renew3m: 'Renew 3 Months — 450 ₽',
    bannedNotice: 'Your account has been suspended by an administrator.',
    vaultTitle: 'Happ Connection Vault',
    vaultSubtitle:
      'Encrypted subscription link with hourly auto-rotation and locked configuration headers.',
    copyHappBtn: 'Copy Encrypted Happ Link',
    copied: 'Link Copied!',
    addDirectBtn: 'Add Directly to Happ',
    showQrBtn: 'Show QR Code',
    hideQrBtn: 'Hide QR Code',
    qrHint: 'Open Happ on mobile → "+" → "Scan QR Code"',
    fairUseTitle: 'Fair-Use Device Policy',
    fairUseBody:
      'There is no hard limit on the number of devices using your subscription link — however, please note that the more devices connected simultaneously on the same link, the lower your connection speed will be.',
    chatTitle: 'Live Support Chat',
    chatSubtitle: 'Direct channel to NULLGATE Admin • auto-refreshes every 4s',
    chatEmpty: 'Need help with Happ setup or speed? Send a message and we will reply right here.',
    chatPlaceholder: 'Type a message to support...',
    chatSend: 'Send',
    chatYou: 'You',
    chatAdmin: 'NULLGATE Support',
    loading: 'Loading encrypted profile...',
  },
};

const DICT: Record<Lang, Translations> = { ru: RU, en: EN };

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: Translations;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem('ng_lang');
      if (saved === 'en' || saved === 'ru') return saved;
    } catch {
      // ignore storage errors
    }
    return 'ru';
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem('ng_lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const setLang = (next: Lang) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'ru' ? 'en' : 'ru'));

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t: DICT[lang] }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
