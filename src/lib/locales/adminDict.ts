import { useI18n, type Lang } from '../i18n';

export interface AdminFullDict {
  common: {
    refresh: string;
    cancel: string;
    save: string;
    delete: string;
    copy: string;
    copied: string;
    close: string;
    all: string;
    active: string;
    expired: string;
    banned: string;
    available: string;
    redeemed: string;
    revoked: string;
    days: string;
    hours: string;
    minutes: string;
    send: string;
    loading: string;
    edgeLive: string;
  };
  users: {
    title: string;
    subtitle: string;
    kpiTotal: string;
    kpiActive: string;
    kpiExpired: string;
    kpiBanned: string;
    kpiUnread: string;
    searchPlaceholder: string;
    colUser: string;
    colBoundCode: string;
    colPlan: string;
    colRemaining: string;
    colStatus: string;
    colLastSync: string;
    colActions: string;
    joined: string;
    until: string;
    emptyTitle: string;
    emptyDesc: string;
    emptyCta: string;
    btnChat: string;
    btnTime: string;
    btnBan: string;
    btnUnban: string;
    chatHeader: string;
    chatPolls: string;
    chatEmpty: string;
    chatPlaceholder: string;
    chatAdmin: string;
    timeTitle: string;
    quickRenew: string;
    renew1m: string;
    renew3m: string;
    exactAdjust: string;
    modeAdd: string;
    modeSubtract: string;
    modeSet: string;
    newExpiry: string;
    applyDuration: string;
    banTitle: string;
    unbanTitle: string;
    banDesc: string;
    unbanDesc: string;
    banReasonPlaceholder: string;
    confirmBan: string;
    confirmUnban: string;
    deleteTitle: string;
    deleteDesc: string;
    confirmDelete: string;
  };
  codes: {
    title: string;
    subtitle: string;
    kpiAvailable: string;
    kpiBound: string;
    kpiRevoked: string;
    genTitle: string;
    genSubtitle: string;
    planPreset: string;
    plan1m: string;
    plan3m: string;
    planCustom: string;
    quantity: string;
    batchLabel: string;
    prefixOpt: string;
    previewFormat: string;
    generateBtn: string;
    lastBatchTitle: string;
    copyBatch: string;
    searchPlaceholder: string;
    allStatuses: string;
    allPlans: string;
    allBatches: string;
    exportAvailable: string;
    exportAll: string;
    copyAvailable: string;
    colCode: string;
    colPlanDur: string;
    colBatch: string;
    colBinding: string;
    colCreated: string;
    colActions: string;
    badgeAvailable: string;
    badgeBound: string;
    badgeRevoked: string;
    boundTo: string;
    emptyTitle: string;
    emptyDesc: string;
  };
  sources: {
    title: string;
    subtitle: string;
    kpiTotal: string;
    kpiEnabled: string;
    kpiRuPriority: string;
    kpiGlobal: string;
    addSource: string;
    saveSync: string;
    synced: string;
    unsaved: string;
    tierRu: string;
    tierGlobal: string;
    enabled: string;
    disabled: string;
    actionsTitle: string;
    actionsSubtitle: string;
    triggerScan: string;
    workflowMissing: string;
    noRuns: string;
    viewLogs: string;
    modalAddTitle: string;
    fieldName: string;
    fieldUrl: string;
    fieldTier: string;
    fieldNotes: string;
    addToList: string;
    modalDeleteTitle: string;
    modalDeleteDesc: string;
    remove: string;
  };
  servers: {
    title: string;
    subtitle: string;
    kpiNodes: string;
    kpiCountries: string;
    kpiAvgPing: string;
    kpiProtection: string;
    showDetails: string;
    colCountry: string;
    colProtocol: string;
    colPing: string;
    colRu: string;
    colGemini: string;
    colSource: string;
    colChecked: string;
    colActions: string;
    inspect: string;
    emptyTitle: string;
    emptyDesc: string;
    emptyCta: string;
    searchPlaceholder: string;
    allCountries: string;
    sortPing: string;
    sortCountry: string;
    showing: string;
    tabSpecs: string;
    tabJson: string;
    specAddress: string;
    specPort: string;
    specSni: string;
    specFp: string;
    specFlow: string;
    specSid: string;
    specExit: string;
    specSource: string;
    specPbk: string;
    finalmaskTitle: string;
    jsonCaption: string;
    copyJson: string;
    copiedJson: string;
  };
  settings: {
    title: string;
    subtitle: string;
    storeTitle: string;
    storeSubtitle: string;
    url1mLabel: string;
    url3mLabel: string;
    saveBtn: string;
    savedOk: string;
    telemetryTitle: string;
    telemetrySubtitle: string;
    lastScan: string;
    neverSynced: string;
    statScanned: string;
    statVerified: string;
    statRu: string;
    statGemini: string;
    statActive: string;
    statStatus: string;
    rawJsonToggle: string;
  };
}

const EN: AdminFullDict = {
  common: {
    refresh: 'Refresh',
    cancel: 'Cancel',
    save: 'Save',
    delete: 'Delete',
    copy: 'Copy',
    copied: 'Copied!',
    close: 'Close',
    all: 'All',
    active: 'Active',
    expired: 'Expired',
    banned: 'Banned',
    available: 'Available',
    redeemed: 'Reserved / Redeemed',
    revoked: 'Revoked',
    days: 'Days',
    hours: 'Hours',
    minutes: 'Minutes',
    send: 'Send',
    loading: 'Loading...',
    edgeLive: 'CLOUDFLARE D1 • LIVE',
  },
  users: {
    title: 'Users & Live Support',
    subtitle: 'Manage accounts, permanent code bindings, minute-precision expiry, and 1-on-1 user chats.',
    kpiTotal: 'Total Users',
    kpiActive: 'Active Subs',
    kpiExpired: 'Expired',
    kpiBanned: 'Suspended',
    kpiUnread: 'Unread Chats',
    searchPlaceholder: 'Search by User ID (usr_...) or Bound Code...',
    colUser: 'User ID',
    colBoundCode: 'Bound Code (Admin)',
    colPlan: 'Plan',
    colRemaining: 'Remaining',
    colStatus: 'Status',
    colLastSync: 'Last Happ Sync',
    colActions: 'Actions',
    joined: 'Joined',
    until: 'Until',
    emptyTitle: 'No users found yet',
    emptyDesc: 'When customers redeem an activation code from ggsel, their bound account will appear here automatically.',
    emptyCta: 'Generate Activation Codes',
    btnChat: 'Chat',
    btnTime: 'Time',
    btnBan: 'Suspend',
    btnUnban: 'Unban',
    chatHeader: 'Support Thread',
    chatPolls: 'Auto-syncs every 3s',
    chatEmpty: 'No messages yet. Send a proactive reply below.',
    chatPlaceholder: 'Type reply to user...',
    chatAdmin: 'Admin',
    timeTitle: 'Precision Time Control',
    quickRenew: 'Quick Plan Renewal',
    renew1m: '+1 Month (30d — 170 ₽)',
    renew3m: '+3 Months (90d — 450 ₽)',
    exactAdjust: 'Exact Adjustment (Days / Hours / Minutes)',
    modeAdd: 'Add',
    modeSubtract: 'Subtract',
    modeSet: 'Set From Now',
    newExpiry: 'New Expiration',
    applyDuration: 'Apply Exact Duration',
    banTitle: 'Suspend User Account',
    unbanTitle: 'Restore Account Access',
    banDesc: 'Suspending this user revokes their Happ servers on next refresh and blocks re-login.',
    unbanDesc: 'Restore access and immediately re-enable their Happ subscription.',
    banReasonPlaceholder: 'Optional suspension reason...',
    confirmBan: 'Confirm Suspend',
    confirmUnban: 'Restore Access',
    deleteTitle: 'Delete User Permanently?',
    deleteDesc: 'This removes the user and all chat messages from D1 and permanently revokes their bound code.',
    confirmDelete: 'Delete Permanently',
  },
  codes: {
    title: 'Smart Activation Codes',
    subtitle: 'Generate ggsel batches, export CSV/TXT inventory, and audit permanent account bindings.',
    kpiAvailable: 'Available for Sale',
    kpiBound: 'Reserved / Bound',
    kpiRevoked: 'Revoked',
    genTitle: 'Intelligent Batch Generator',
    genSubtitle: 'Cryptographically secure short codes (0/O/1/I excluded) ready for instant ggsel upload.',
    planPreset: 'Plan Preset',
    plan1m: '1 Month • 170 ₽',
    plan3m: '3 Months • 450 ₽',
    planCustom: 'Custom',
    quantity: 'Quantity (1–500)',
    batchLabel: 'Batch Label',
    prefixOpt: 'Code Prefix',
    previewFormat: 'Format Preview',
    generateBtn: 'Generate Encrypted Codes',
    lastBatchTitle: 'Last Generated Batch',
    copyBatch: 'Copy Batch',
    searchPlaceholder: 'Search code, batch, or usr_id...',
    allStatuses: 'All Statuses',
    allPlans: 'All Plans',
    allBatches: 'All Batches',
    exportAvailable: 'Export: Available Only',
    exportAll: 'Export: All Codes',
    copyAvailable: 'Copy Available',
    colCode: 'Activation Code',
    colPlanDur: 'Plan / Duration',
    colBatch: 'Batch',
    colBinding: 'Status & Account Binding',
    colCreated: 'Created',
    colActions: 'Actions',
    badgeAvailable: 'AVAILABLE',
    badgeBound: 'RESERVED / BOUND',
    badgeRevoked: 'REVOKED',
    boundTo: 'Bound to',
    emptyTitle: 'No activation codes in inventory',
    emptyDesc: 'Use the Intelligent Batch Generator above to mint your first encrypted ggsel code batch.',
  },
  sources: {
    title: 'GitHub Sources Manager',
    subtitle: 'Live bidirectional sync with data/sources.json and GitHub Actions Auto-Rotation.',
    kpiTotal: 'Total Sources',
    kpiEnabled: 'Active Feeds',
    kpiRuPriority: 'Russia Priority',
    kpiGlobal: 'Global Pool',
    addSource: 'Add Source',
    saveSync: 'Save & Sync to GitHub',
    synced: 'Synced',
    unsaved: 'Unsaved Changes',
    tierRu: 'Russia Priority',
    tierGlobal: 'Global Pool',
    enabled: 'Active',
    disabled: 'Paused',
    actionsTitle: 'GitHub Actions Engine',
    actionsSubtitle: 'auto-rotate.yml • Hourly Cron + Manual Dispatch',
    triggerScan: 'Trigger Scan Now',
    workflowMissing: 'Workflow auto-rotate.yml is not pushed to GitHub yet. Add it to .github/workflows/auto-rotate.yml to enable live scans.',
    noRuns: 'No workflow runs yet. Click Trigger Scan Now to launch the first scan.',
    viewLogs: 'Logs',
    modalAddTitle: 'Add VLESS Source',
    fieldName: 'Source Name',
    fieldUrl: 'Raw Subscription URL',
    fieldTier: 'Priority Tier',
    fieldNotes: 'Notes (Optional)',
    addToList: 'Add to Registry',
    modalDeleteTitle: 'Remove Source?',
    modalDeleteDesc: 'This removes the source from your draft list. Click Save & Sync to commit to GitHub.',
    remove: 'Remove',
  },
  servers: {
    title: 'Verified Servers Inspector',
    subtitle: 'Production D1 nodes that passed Xray-core tunnel, Google Gemini 200 OK, and Russia TCP gates.',
    kpiNodes: 'Verified Nodes',
    kpiCountries: 'Exit Countries',
    kpiAvgPing: 'Average Ping',
    kpiProtection: 'Anti-DPI Core',
    showDetails: 'Show Details',
    colCountry: 'Country / Remark',
    colProtocol: 'Protection Protocol',
    colPing: 'Ping',
    colRu: 'RU Check',
    colGemini: 'Gemini OK',
    colSource: 'Source',
    colChecked: 'Checked',
    colActions: 'Actions',
    inspect: 'Inspect',
    emptyTitle: 'No verified servers synced yet',
    emptyDesc: 'Once GitHub Actions completes its first scan (Xray + Gemini + Russia TCP), verified servers will populate here automatically.',
    emptyCta: 'Open GitHub Sources & Scanner',
    searchPlaceholder: 'Search country, IP, source, or protocol...',
    allCountries: 'All Countries',
    sortPing: 'Fastest Ping',
    sortCountry: 'By Country',
    showing: 'Showing',
    tabSpecs: 'Injection & Security Specs',
    tabJson: 'Injected Xray JSON',
    specAddress: 'Server Address',
    specPort: 'Port',
    specSni: 'SNI / ServerName',
    specFp: 'uTLS Fingerprint',
    specFlow: 'Flow',
    specSid: 'Short ID (sid)',
    specExit: 'Exit GeoIP',
    specSource: 'Source Origin',
    specPbk: 'REALITY Public Key (pbk)',
    finalmaskTitle: 'FINALMASK ANTI-DPI FRAGMENTATION INJECTED',
    jsonCaption: 'Exact Happ-delivered Xray JSON object',
    copyJson: 'Copy JSON',
    copiedJson: 'Copied JSON!',
  },
  settings: {
    title: 'Store & ggsel Settings',
    subtitle: 'Update live ggsel checkout URLs instantly without redeploying Cloudflare Pages.',
    storeTitle: 'ggsel Product Checkout URLs',
    storeSubtitle: 'Connected directly to Pricing checkout modals and expired Profile renewal links.',
    url1mLabel: '1 Month Plan (170 ₽) — ggsel Product URL',
    url3mLabel: '3 Months Plan (450 ₽) — ggsel Product URL',
    saveBtn: 'Save Store Settings',
    savedOk: 'Store checkout URLs updated live across Landing Page and Profile renewal buttons.',
    telemetryTitle: 'Live Engine Sync Telemetry',
    telemetrySubtitle: 'Latest harvest & verification metrics written to Cloudflare D1.',
    lastScan: 'Last Synced',
    neverSynced: 'Never synced yet',
    statScanned: 'Scanned',
    statVerified: 'Verified',
    statRu: 'RU Verified',
    statGemini: 'Gemini OK',
    statActive: 'Active Pool',
    statStatus: 'Status',
    rawJsonToggle: 'View Raw Telemetry JSON',
  },
};

const AR: AdminFullDict = {
  common: {
    refresh: 'تحديث',
    cancel: 'إلغاء',
    save: 'حفظ',
    delete: 'حذف',
    copy: 'نسخ',
    copied: 'تم النسخ!',
    close: 'إغلاق',
    all: 'الكل',
    active: 'نشط',
    expired: 'منتهي',
    banned: 'موقوف',
    available: 'متاح',
    redeemed: 'محجوز / مرتبط',
    revoked: 'ملغى',
    days: 'أيام',
    hours: 'ساعات',
    minutes: 'دقائق',
    send: 'إرسال',
    loading: 'جارٍ التحميل...',
    edgeLive: 'CLOUDFLARE D1 • متصل',
  },
  users: {
    title: 'المستخدمون والدعم المباشر',
    subtitle: 'إدارة الحسابات، الأكواد المرتبطة، التحكم بالمدة بدقة الدقيقة، والمحادثة المباشرة مع العملاء.',
    kpiTotal: 'إجمالي المستخدمين',
    kpiActive: 'اشتراكات نشطة',
    kpiExpired: 'منتهية',
    kpiBanned: 'موقوفون',
    kpiUnread: 'رسائل غير مقروءة',
    searchPlaceholder: 'ابحث بمعرّف المستخدم (usr_...) أو الكود المرتبط...',
    colUser: 'معرّف المستخدم',
    colBoundCode: 'الكود المرتبط (للإدارة)',
    colPlan: 'الباقة',
    colRemaining: 'الوقت المتبقي',
    colStatus: 'الحالة',
    colLastSync: 'آخر تحديث Happ',
    colActions: 'إجراءات',
    joined: 'تاريخ الانضمام',
    until: 'حتى',
    emptyTitle: 'لا يوجد مستخدمون مسجلون بعد',
    emptyDesc: 'بمجرد أن يفعّل أي عميل كود الشراء من ggsel سيظهر حسابه المرتبط هنا تلقائياً مع عداد الوقت.',
    emptyCta: 'إنشاء أكواد تفعيل الآن',
    btnChat: 'محادثة',
    btnTime: 'المدة',
    btnBan: 'إيقاف',
    btnUnban: 'فك الحظر',
    chatHeader: 'محادثة الدعم',
    chatPolls: 'تحديث تلقائي كل 3 ثوانٍ',
    chatEmpty: 'لا توجد رسائل بعد. يمكنك بدء المحادثة مع المستخدم من الأسفل.',
    chatPlaceholder: 'اكتب ردك للمستخدم...',
    chatAdmin: 'الإدارة',
    timeTitle: 'التحكم الدقيق بمدة الاشتراك',
    quickRenew: 'تجديد سريع للباقة',
    renew1m: '+1 شهر (30 يوماً — 170 ₽)',
    renew3m: '+3 أشهر (90 يوماً — 450 ₽)',
    exactAdjust: 'تعديل دقيق (أيام / ساعات / دقائق)',
    modeAdd: 'إضافة',
    modeSubtract: 'خصم',
    modeSet: 'تعيين من الآن',
    newExpiry: 'تاريخ الانتهاء الجديد',
    applyDuration: 'تطبيق المدة المحددة',
    banTitle: 'إيقاف حساب المستخدم',
    unbanTitle: 'استعادة وصول الحساب',
    banDesc: 'إيقاف المستخدم سيفرّغ خوادمه في تطبيق Happ عند أول تحديث ويمنع إعادة الدخول.',
    unbanDesc: 'إعادة تفعيل الحساب وإتاحة خوادم Happ للمستخدم فوراً.',
    banReasonPlaceholder: 'سبب الإيقاف (اختياري)...',
    confirmBan: 'تأكيد الإيقاف',
    confirmUnban: 'استعادة الوصول',
    deleteTitle: 'حذف المستخدم نهائياً؟',
    deleteDesc: 'سيتم حذف المستخدم وكامل سجل محادثاته من قاعدة البيانات D1 وإلغاء كوده المرتبط نهائياً.',
    confirmDelete: 'حذف نهائي',
  },
  codes: {
    title: 'مولّد أكواد التفعيل الذكي',
    subtitle: 'أنشئ دفعات أكواد مشفّرة لمنصة ggsel، صدّرها بصيغة CSV/TXT، وتابع ارتباط كل كود بحساب المستخدم.',
    kpiAvailable: 'متاح للبيع',
    kpiBound: 'محجوز / مرتبط بحساب',
    kpiRevoked: 'ملغى',
    genTitle: 'مولّد الدفعات الذكي',
    genSubtitle: 'أكواد قصيرة مشفّرة وآمنة (بدون الأحرف المتشابهة 0/O/1/I) جاهزة للرفع المباشر على ggsel.',
    planPreset: 'اختيار الباقة',
    plan1m: 'شهر واحد • 170 ₽',
    plan3m: '3 أشهر • 450 ₽',
    planCustom: 'مدة مخصصة',
    quantity: 'الكمية (1–500)',
    batchLabel: 'اسم الدفعة',
    prefixOpt: 'بادئة الكود',
    previewFormat: 'معاينة شكل الكود',
    generateBtn: 'توليد أكواد مشفّرة',
    lastBatchTitle: 'آخر دفعة تم توليدها',
    copyBatch: 'نسخ الدفعة',
    searchPlaceholder: 'ابحث بالكود أو الدفعة أو usr_id...',
    allStatuses: 'جميع الحالات',
    allPlans: 'جميع الباقات',
    allBatches: 'جميع الدفعات',
    exportAvailable: 'تصدير: المتاح فقط',
    exportAll: 'تصدير: جميع الأكواد',
    copyAvailable: 'نسخ المتاح',
    colCode: 'كود التفعيل',
    colPlanDur: 'الباقة / المدة',
    colBatch: 'الدفعة',
    colBinding: 'الحالة وارتباط الحساب',
    colCreated: 'تاريخ الإنشاء',
    colActions: 'إجراءات',
    badgeAvailable: 'متاح للبيع',
    badgeBound: 'مرتبط بحساب',
    badgeRevoked: 'ملغى',
    boundTo: 'مرتبط بـ',
    emptyTitle: 'لا توجد أكواد تفعيل حالياً',
    emptyDesc: 'استخدم مولّد الدفعات الذكي بالأعلى لإنشاء أول دفعة أكواد مشفّرة لمتجرك على ggsel.',
  },
  sources: {
    title: 'إدارة مصادر GitHub',
    subtitle: 'مزامنة مباشرة مع ملف data/sources.json وتشغيل محرك الفحص التلقائي عبر GitHub Actions.',
    kpiTotal: 'إجمالي المصادر',
    kpiEnabled: 'مصادر مفعّلة',
    kpiRuPriority: 'أولوية روسيا',
    kpiGlobal: 'المصادر العالمية',
    addSource: 'إضافة مصدر',
    saveSync: 'حفظ ومزامنة مع GitHub',
    synced: 'متزامن',
    unsaved: 'تغييرات غير محفوظة',
    tierRu: 'أولوية روسيا',
    tierGlobal: 'مصدر عالمي',
    enabled: 'مفعّل',
    disabled: 'متوقف',
    actionsTitle: 'محرك GitHub Actions',
    actionsSubtitle: 'auto-rotate.yml • تشغيل ساعي + فحص يدوي',
    triggerScan: 'تشغيل الفحص الآن',
    workflowMissing: 'ملف auto-rotate.yml غير مرفوع على GitHub بعد. أضفه داخل .github/workflows/auto-rotate.yml لتفعيل الفحص المباشر.',
    noRuns: 'لا توجد عمليات فحص مسجلة بعد. اضغط «تشغيل الفحص الآن» لبدء أول دورة.',
    viewLogs: 'السجل',
    modalAddTitle: 'إضافة مصدر VLESS جديد',
    fieldName: 'اسم المصدر',
    fieldUrl: 'الرابط الخام للاشتراك (Raw URL)',
    fieldTier: 'فئة الأولوية',
    fieldNotes: 'ملاحظات (اختياري)',
    addToList: 'إضافة إلى القائمة',
    modalDeleteTitle: 'حذف المصدر؟',
    modalDeleteDesc: 'سيتم إزالة المصدر من المسودة الحالية. اضغط «حفظ ومزامنة مع GitHub» لاعتماد التعديل.',
    remove: 'إزالة',
  },
  servers: {
    title: 'فاحص الخوادم الموثّقة',
    subtitle: 'خوادم قاعدة البيانات D1 التي اجتازت فحص Xray-core وGoogle Gemini والوصول الفعلي من روسيا.',
    kpiNodes: 'الخوادم الموثّقة',
    kpiCountries: 'الدول المتاحة',
    kpiAvgPing: 'متوسط الاستجابة',
    kpiProtection: 'درع Anti-DPI',
    showDetails: 'إظهار التفاصيل',
    colCountry: 'الدولة / الاسم',
    colProtocol: 'بروتوكول الحماية',
    colPing: 'البينغ',
    colRu: 'فحص روسيا',
    colGemini: 'Gemini OK',
    colSource: 'المصدر',
    colChecked: 'آخر فحص',
    colActions: 'إجراءات',
    inspect: 'معاينة',
    emptyTitle: 'لا توجد خوادم موثّقة بعد',
    emptyDesc: 'بمجرد إكمال GitHub Actions لأول دورة فحص (Xray + Gemini + روسيا)، ستظهر الخوادم الجاهزة هنا تلقائياً.',
    emptyCta: 'فتح المصادر وتشغيل الفحص',
    searchPlaceholder: 'ابحث بالدولة، العنوان IP، المصدر، أو البروتوكول...',
    allCountries: 'كل الدول',
    sortPing: 'الأسرع (Ping)',
    sortCountry: 'حسب الدولة',
    showing: 'عرض',
    tabSpecs: 'مواصفات الحقن والأمان',
    tabJson: 'ملف Xray JSON المحقون',
    specAddress: 'عنوان الخادم',
    specPort: 'المنفذ (Port)',
    specSni: 'نطاق التمويه (SNI)',
    specFp: 'بصمة uTLS',
    specFlow: 'التدفق (Flow)',
    specSid: 'المعرّف القصير (sid)',
    specExit: 'عنوان الخروج (GeoIP)',
    specSource: 'المصدر الأصلي',
    specPbk: 'المفتاح العام لـ REALITY (pbk)',
    finalmaskTitle: 'تم حقن تجزئة FINALMASK المضادة للـ DPI',
    jsonCaption: 'إعداد Xray JSON الكامل المرسل مباشرةً إلى تطبيق Happ',
    copyJson: 'نسخ JSON',
    copiedJson: 'تم نسخ JSON!',
  },
  settings: {
    title: 'إعدادات المتجر وروابط ggsel',
    subtitle: 'حدّث روابط الشراء الخاصة بباقتيك على ggsel فوراً دون الحاجة لإعادة نشر الموقع.',
    storeTitle: 'روابط منتجات ggsel',
    storeSubtitle: 'مربوطة مباشرةً بأزرار الشراء في الصفحة الرئيسية وروابط التجديد في صفحة الحساب.',
    url1mLabel: 'رابط باقة شهر واحد (170 ₽) على ggsel',
    url3mLabel: 'رابط باقة 3 أشهر (450 ₽) على ggsel',
    saveBtn: 'حفظ إعدادات المتجر',
    savedOk: 'تم تحديث روابط الدفع على ggsel فوراً في جميع صفحات الموقع.',
    telemetryTitle: 'مؤشرات آخر مزامنة للمحرك',
    telemetrySubtitle: 'أحدث إحصائيات الفحص والحقن المسجلة في Cloudflare D1.',
    lastScan: 'آخر مزامنة',
    neverSynced: 'لم تتم المزامنة بعد',
    statScanned: 'تم فحصها',
    statVerified: 'موثّقة',
    statRu: 'تعمل من روسيا',
    statGemini: 'تعمل مع Gemini',
    statActive: 'نشطة حالياً',
    statStatus: 'الحالة',
    rawJsonToggle: 'عرض بيانات JSON الخام',
  },
};

const RU: AdminFullDict = {
  common: {
    refresh: 'Обновить',
    cancel: 'Отмена',
    save: 'Сохранить',
    delete: 'Удалить',
    copy: 'Копировать',
    copied: 'Скопировано!',
    close: 'Закрыть',
    all: 'Все',
    active: 'Активные',
    expired: 'Истекшие',
    banned: 'Заблокированы',
    available: 'Доступен',
    redeemed: 'Привязан',
    revoked: 'Отозван',
    days: 'Дни',
    hours: 'Часы',
    minutes: 'Минуты',
    send: 'Отправить',
    loading: 'Загрузка...',
    edgeLive: 'CLOUDFLARE D1 • ОНЛАЙН',
  },
  users: {
    title: 'Пользователи и живой чат',
    subtitle: 'Управление аккаунтами, привязанными кодами, точным временем подписки и чатом 1-на-1.',
    kpiTotal: 'Всего пользователей',
    kpiActive: 'Активные',
    kpiExpired: 'Истекли',
    kpiBanned: 'Заблокированы',
    kpiUnread: 'Непрочитано',
    searchPlaceholder: 'Поиск по ID (usr_...) или привязанному коду...',
    colUser: 'ID пользователя',
    colBoundCode: 'Привязанный код (Админ)',
    colPlan: 'Тариф',
    colRemaining: 'Осталось',
    colStatus: 'Статус',
    colLastSync: 'Синхр. Happ',
    colActions: 'Действия',
    joined: 'Создан',
    until: 'До',
    emptyTitle: 'Пользователей пока нет',
    emptyDesc: 'Как только клиент активирует код с ggsel, его аккаунт и привязка автоматически появятся здесь.',
    emptyCta: 'Сгенерировать коды активации',
    btnChat: 'Чат',
    btnTime: 'Время',
    btnBan: 'Бан',
    btnUnban: 'Разбан',
    chatHeader: 'Чат поддержки',
    chatPolls: 'Обновление каждые 3 сек',
    chatEmpty: 'Сообщений пока нет. Вы можете написать пользователю ниже.',
    chatPlaceholder: 'Введите ответ пользователю...',
    chatAdmin: 'Админ',
    timeTitle: 'Точное управление временем',
    quickRenew: 'Быстрое продление тарифа',
    renew1m: '+1 месяц (30 дн — 170 ₽)',
    renew3m: '+3 месяца (90 дн — 450 ₽)',
    exactAdjust: 'Точная коррекция (Дни / Часы / Минуты)',
    modeAdd: 'Добавить',
    modeSubtract: 'Вычесть',
    modeSet: 'Задать от сейчас',
    newExpiry: 'Новая дата окончания',
    applyDuration: 'Применить время',
    banTitle: 'Заблокировать аккаунт',
    unbanTitle: 'Восстановить доступ',
    banDesc: 'Блокировка мгновенно очистит серверы Happ при следующем обновлении и запретит вход.',
    unbanDesc: 'Снять блокировку и немедленно восстановить подписку Happ.',
    banReasonPlaceholder: 'Причина блокировки (необязательно)...',
    confirmBan: 'Подтвердить бан',
    confirmUnban: 'Разблокировать',
    deleteTitle: 'Удалить пользователя навсегда?',
    deleteDesc: 'Аккаунт и вся переписка будут удалены из D1, а привязанный код навсегда аннулирован.',
    confirmDelete: 'Удалить навсегда',
  },
  codes: {
    title: 'Умный генератор кодов',
    subtitle: 'Генерация партий для ggsel, экспорт CSV/TXT и аудит постоянной привязки кодов к аккаунтам.',
    kpiAvailable: 'Доступно для продажи',
    kpiBound: 'Активировано / Привязано',
    kpiRevoked: 'Отозвано',
    genTitle: 'Генератор партий кодов',
    genSubtitle: 'Криптостойкие короткие коды (без 0/O/1/I) для мгновенной загрузки в товар на ggsel.',
    planPreset: 'Тарифный пресет',
    plan1m: '1 Месяц • 170 ₽',
    plan3m: '3 Месяца • 450 ₽',
    planCustom: 'Свой срок',
    quantity: 'Количество (1–500)',
    batchLabel: 'Метка партии',
    prefixOpt: 'Префикс',
    previewFormat: 'Формат кода',
    generateBtn: 'Сгенерировать коды',
    lastBatchTitle: 'Последняя партия',
    copyBatch: 'Копировать партию',
    searchPlaceholder: 'Поиск по коду, партии или usr_id...',
    allStatuses: 'Все статусы',
    allPlans: 'Все тарифы',
    allBatches: 'Все партии',
    exportAvailable: 'Экспорт: только доступные',
    exportAll: 'Экспорт: все коды',
    copyAvailable: 'Копировать доступные',
    colCode: 'Код активации',
    colPlanDur: 'Тариф / Срок',
    colBatch: 'Партия',
    colBinding: 'Статус и привязка аккаунта',
    colCreated: 'Создан',
    colActions: 'Действия',
    badgeAvailable: 'ДОСТУПЕН',
    badgeBound: 'ПРИВЯЗАН',
    badgeRevoked: 'ОТОЗВАН',
    boundTo: 'Привязан к',
    emptyTitle: 'Кодов активации пока нет',
    emptyDesc: 'Создайте первую партию зашифрованных кодов в генераторе выше для продажи на ggsel.',
  },
  sources: {
    title: 'Менеджер источников GitHub',
    subtitle: 'Прямая синхронизация с data/sources.json и управление авто-ротацией GitHub Actions.',
    kpiTotal: 'Всего источников',
    kpiEnabled: 'Активные',
    kpiRuPriority: 'Приоритет РФ',
    kpiGlobal: 'Глобальный пул',
    addSource: 'Добавить источник',
    saveSync: 'Сохранить в GitHub',
    synced: 'Синхронизировано',
    unsaved: 'Есть несохранённые правки',
    tierRu: 'Приоритет РФ',
    tierGlobal: 'Глобальный пул',
    enabled: 'Включён',
    disabled: 'Пауза',
    actionsTitle: 'Движок GitHub Actions',
    actionsSubtitle: 'auto-rotate.yml • каждый час + ручной запуск',
    triggerScan: 'Запустить сканер',
    workflowMissing: 'Файл auto-rotate.yml ещё не добавлен на GitHub. Создайте .github/workflows/auto-rotate.yml для запуска сканера.',
    noRuns: 'Запусков ещё не было. Нажмите «Запустить сканер» для первой проверки.',
    viewLogs: 'Логи',
    modalAddTitle: 'Добавить источник VLESS',
    fieldName: 'Название источника',
    fieldUrl: 'Прямая ссылка (Raw URL)',
    fieldTier: 'Уровень приоритета',
    fieldNotes: 'Заметки (необязательно)',
    addToList: 'Добавить в список',
    modalDeleteTitle: 'Удалить источник?',
    modalDeleteDesc: 'Источник будет удалён из черновика. Нажмите «Сохранить в GitHub» для применения.',
    remove: 'Удалить',
  },
  servers: {
    title: 'Инспектор проверенных серверов',
    subtitle: 'Узлы в D1, прошедшие реальный Xray-core туннель, Google Gemini 200 OK и проверку из РФ.',
    kpiNodes: 'Активные узлы',
    kpiCountries: 'Стран выхода',
    kpiAvgPing: 'Средний пинг',
    kpiProtection: 'Защита DPI',
    showDetails: 'Показать детали',
    colCountry: 'Страна / Имя',
    colProtocol: 'Протокол защиты',
    colPing: 'Пинг',
    colRu: 'Тест РФ',
    colGemini: 'Gemini OK',
    colSource: 'Источник',
    colChecked: 'Проверен',
    colActions: 'Действия',
    inspect: 'Детали',
    emptyTitle: 'Проверенные серверы ещё не загружены',
    emptyDesc: 'После завершения первого сканирования GitHub Actions (Xray + Gemini + РФ) серверы появятся здесь автоматически.',
    emptyCta: 'Открыть источники и сканер',
    searchPlaceholder: 'Поиск по стране, IP, источнику или протоколу...',
    allCountries: 'Все страны',
    sortPing: 'По пингу',
    sortCountry: 'По стране',
    showing: 'Показано',
    tabSpecs: 'Параметры инъекции и безопасности',
    tabJson: 'Готовый Xray JSON',
    specAddress: 'Адрес сервера',
    specPort: 'Порт',
    specSni: 'SNI / ServerName',
    specFp: 'Отпечаток uTLS',
    specFlow: 'Flow',
    specSid: 'Short ID (sid)',
    specExit: 'Выходной GeoIP',
    specSource: 'Источник',
    specPbk: 'Публичный ключ REALITY (pbk)',
    finalmaskTitle: 'ИНЪЕКЦИЯ ANTI-DPI ФРАГМЕНТАЦИИ FINALMASK',
    jsonCaption: 'Полный объект Xray JSON, передаваемый в клиент Happ',
    copyJson: 'Копировать JSON',
    copiedJson: 'JSON скопирован!',
  },
  settings: {
    title: 'Настройки магазина и ggsel',
    subtitle: 'Меняйте ссылки оплаты ggsel на лету без повторного деплоя Cloudflare Pages.',
    storeTitle: 'Ссылки товаров ggsel',
    storeSubtitle: 'Используются в окнах покупки на главной странице и кнопках продления в профиле.',
    url1mLabel: 'Тариф 1 Месяц (170 ₽) — ссылка ggsel',
    url3mLabel: 'Тариф 3 Месяца (450 ₽) — ссылка ggsel',
    saveBtn: 'Сохранить настройки',
    savedOk: 'Ссылки оплаты ggsel успешно обновлены на всём сайте.',
    telemetryTitle: 'Телеметрия последней синхронизации',
    telemetrySubtitle: 'Актуальные метрики последнего прогона движка в Cloudflare D1.',
    lastScan: 'Последний скан',
    neverSynced: 'Синхронизаций ещё не было',
    statScanned: 'Проверено',
    statVerified: 'Прошли отбор',
    statRu: 'Доступны из РФ',
    statGemini: 'Gemini OK',
    statActive: 'В пуле',
    statStatus: 'Статус',
    rawJsonToggle: 'Показать сырой JSON телеметрии',
  },
};

const FR: AdminFullDict = {
  ...EN,
  common: {
    refresh: 'Actualiser',
    cancel: 'Annuler',
    save: 'Enregistrer',
    delete: 'Supprimer',
    copy: 'Copier',
    copied: 'Copié !',
    close: 'Fermer',
    all: 'Tous',
    active: 'Actifs',
    expired: 'Expirés',
    banned: 'Suspendus',
    available: 'Disponible',
    redeemed: 'Lié / Utilisé',
    revoked: 'Révoqué',
    days: 'Jours',
    hours: 'Heures',
    minutes: 'Minutes',
    send: 'Envoyer',
    loading: 'Chargement...',
    edgeLive: 'CLOUDFLARE D1 • EN LIGNE',
  },
  users: {
    ...EN.users,
    title: 'Utilisateurs & Support en direct',
    subtitle: 'Gérez les comptes, les liaisons de codes, la durée à la minute près et le chat 1-à-1.',
    kpiTotal: 'Utilisateurs',
    kpiActive: 'Actifs',
    kpiExpired: 'Expirés',
    kpiBanned: 'Suspendus',
    kpiUnread: 'Non lus',
    searchPlaceholder: 'Rechercher par ID (usr_...) ou code lié...',
    colUser: 'ID utilisateur',
    colBoundCode: 'Code lié (Admin)',
    colPlan: 'Offre',
    colRemaining: 'Restant',
    colStatus: 'Statut',
    colLastSync: 'Synchro Happ',
    colActions: 'Actions',
    emptyTitle: 'Aucun utilisateur pour le moment',
    emptyDesc: 'Dès qu’un client active un code ggsel, son compte lié apparaît automatiquement ici.',
    emptyCta: 'Générer des codes d’activation',
    btnChat: 'Chat',
    btnTime: 'Durée',
    timeTitle: 'Contrôle précis de la durée',
    applyDuration: 'Appliquer la durée',
  },
  codes: {
    ...EN.codes,
    title: 'Codes d’activation intelligents',
    subtitle: 'Générez des lots ggsel, exportez en CSV/TXT et suivez les liaisons permanentes.',
    kpiAvailable: 'Disponibles',
    kpiBound: 'Réservés / Liés',
    kpiRevoked: 'Révoqués',
    genTitle: 'Générateur de lots chiffrés',
    generateBtn: 'Générer les codes',
    copyAvailable: 'Copier disponibles',
    emptyTitle: 'Aucun code en stock',
    emptyDesc: 'Utilisez le générateur ci-dessus pour créer votre premier lot ggsel.',
  },
  sources: {
    ...EN.sources,
    title: 'Gestionnaire de sources GitHub',
    subtitle: 'Synchronisation directe avec data/sources.json et rotation GitHub Actions.',
    addSource: 'Ajouter une source',
    saveSync: 'Synchroniser sur GitHub',
    synced: 'Synchronisé',
    triggerScan: 'Lancer le scan',
  },
  servers: {
    ...EN.servers,
    title: 'Inspecteur des serveurs vérifiés',
    subtitle: 'Nœuds D1 validés par Xray-core, Google Gemini 200 OK et test TCP depuis la Russie.',
    showDetails: 'Afficher les détails',
    emptyTitle: 'Aucun serveur vérifié synchronisé',
    emptyCta: 'Ouvrir les sources et le scanner',
    searchPlaceholder: 'Rechercher par pays, IP, source ou protocole...',
    allCountries: 'Tous les pays',
    sortPing: 'Ping le plus bas',
    sortCountry: 'Par pays',
    showing: 'Affichage',
  },
  settings: {
    ...EN.settings,
    title: 'Paramètres boutique & ggsel',
    subtitle: 'Mettez à jour vos liens ggsel en direct sans redéployer Cloudflare Pages.',
    saveBtn: 'Enregistrer les paramètres',
    savedOk: 'Liens ggsel mis à jour en direct sur tout le site.',
  },
};

const ZH: AdminFullDict = {
  ...EN,
  common: {
    refresh: '刷新',
    cancel: '取消',
    save: '保存',
    delete: '删除',
    copy: '复制',
    copied: '已复制！',
    close: '关闭',
    all: '全部',
    active: '活跃',
    expired: '已过期',
    banned: '已封禁',
    available: '可用',
    redeemed: '已绑定',
    revoked: '已吊销',
    days: '天',
    hours: '小时',
    minutes: '分钟',
    send: '发送',
    loading: '加载中...',
    edgeLive: 'CLOUDFLARE D1 • 在线',
  },
  users: {
    ...EN.users,
    title: '用户与实时客服',
    subtitle: '管理用户账号、永久卡密绑定、分钟级有效期调整与一对一实时对话。',
    kpiTotal: '用户总数',
    kpiActive: '有效订阅',
    kpiExpired: '已过期',
    kpiBanned: '已停用',
    kpiUnread: '未读消息',
    searchPlaceholder: '搜索用户 ID (usr_...) 或绑定卡密...',
    colUser: '用户 ID',
    colBoundCode: '绑定卡密（仅管理员）',
    colPlan: '套餐',
    colRemaining: '剩余时间',
    colStatus: '状态',
    colLastSync: '最近同步',
    colActions: '操作',
    emptyTitle: '暂无注册用户',
    emptyDesc: '客户在网站兑换 ggsel 激活码后，其专属绑定账号会自动显示在这里。',
    emptyCta: '前往生成卡密',
    btnChat: '对话',
    btnTime: '时长',
    timeTitle: '精准订阅时长控制',
    applyDuration: '应用精准时长',
  },
  codes: {
    ...EN.codes,
    title: '智能卡密生成器',
    subtitle: '批量生成 ggsel 激活码、导出 CSV/TXT 库存并审计账号永久绑定记录。',
    kpiAvailable: '可售库存',
    kpiBound: '已兑换 / 已绑定',
    kpiRevoked: '已作废',
    genTitle: '智能批量发码器',
    generateBtn: '生成加密激活码',
    copyAvailable: '复制可用卡密',
    emptyTitle: '暂无激活码库存',
    emptyDesc: '使用上方的智能发码器为 ggsel 商店生成首批加密卡密。',
  },
  sources: {
    title: 'GitHub 节点源管理',
    subtitle: '与 data/sources.json 双向实时同步并调度 GitHub Actions 自动轮换。',
    kpiTotal: '节点源总数',
    kpiEnabled: '已启用',
    kpiRuPriority: '俄区优先',
    kpiGlobal: '全球节点池',
    addSource: '添加节点源',
    saveSync: '保存并同步到 GitHub',
    synced: '已同步',
    unsaved: '有未保存更改',
    tierRu: '俄区优先',
    tierGlobal: '全球池',
    enabled: '启用中',
    disabled: '已暂停',
    actionsTitle: 'GitHub Actions 引擎',
    actionsSubtitle: 'auto-rotate.yml • 每小时自动 + 手动触发',
    triggerScan: '立即启动扫描',
    workflowMissing: '仓库尚未包含 auto-rotate.yml，请添加至 .github/workflows/auto-rotate.yml 以启用扫描。',
    noRuns: '尚无运行记录，点击「立即启动扫描」开始首次检测。',
    viewLogs: '查看日志',
    modalAddTitle: '添加 VLESS 节点源',
    fieldName: '节点源名称',
    fieldUrl: '原始订阅链接 (Raw URL)',
    fieldTier: '优先级分组',
    fieldNotes: '备注（可选）',
    addToList: '添加到列表',
    modalDeleteTitle: '移除节点源？',
    modalDeleteDesc: '将从草稿列表移除该源，随后点击「保存并同步到 GitHub」提交。',
    remove: '移除',
  },
  servers: {
    ...EN.servers,
    title: '已验证服务器检测器',
    subtitle: '全部通过 Xray-core 实测、Google Gemini 200 OK 与俄罗斯连通性检验的节点。',
    kpiNodes: '在线验证节点',
    kpiCountries: '覆盖国家',
    kpiAvgPing: '平均延迟',
    kpiProtection: '抗 DPI 内核',
    showDetails: '查看详情',
    emptyTitle: '尚未同步已验证节点',
    emptyCta: '前往节点源并启动扫描',
    searchPlaceholder: '按国家、IP、节点源或协议搜索...',
    allCountries: '全部国家',
    sortPing: '延迟最低',
    sortCountry: '按国家排序',
    showing: '显示',
    tabSpecs: '注入参数与安全规格',
    tabJson: '完整 Xray JSON',
    copyJson: '复制 JSON',
    copiedJson: '已复制 JSON！',
  },
  settings: {
    ...EN.settings,
    title: '商店与 ggsel 链接设置',
    subtitle: '无需重新部署即可实时更新首页与个人中心的 ggsel 购买链接。',
    saveBtn: '保存商店设置',
    savedOk: 'ggsel 支付链接已全站实时生效。',
    telemetryTitle: '引擎同步遥测概览',
  },
};

const HI: AdminFullDict = {
  ...EN,
  common: {
    refresh: 'रीफ़्रेश',
    cancel: 'रद्द करें',
    save: 'सहेजें',
    delete: 'हटाएँ',
    copy: 'कॉपी',
    copied: 'कॉपी हो गया!',
    close: 'बंद करें',
    all: 'सभी',
    active: 'सक्रिय',
    expired: 'समाप्त',
    banned: 'निलंबित',
    available: 'उपलब्ध',
    redeemed: 'बंधा हुआ',
    revoked: 'रद्द',
    days: 'दिन',
    hours: 'घंटे',
    minutes: 'मिनट',
    send: 'भेजें',
    loading: 'लोड हो रहा है...',
    edgeLive: 'CLOUDFLARE D1 • लाइव',
  },
  users: {
    ...EN.users,
    title: 'यूज़र्स और लाइव सपोर्ट',
    subtitle: 'खाते, स्थायी कोड बाइंडिंग, मिनट-स्तरीय समय नियंत्रण और 1-ऑन-1 चैट प्रबंधित करें।',
    kpiTotal: 'कुल यूज़र्स',
    kpiActive: 'सक्रिय प्लान',
    kpiExpired: 'समाप्त',
    kpiBanned: 'निलंबित',
    kpiUnread: 'अपठित चैट',
    searchPlaceholder: 'यूज़र ID (usr_...) या बंधे कोड से खोजें...',
    emptyTitle: 'अभी कोई यूज़र नहीं है',
    emptyDesc: 'जैसे ही कोई ग्राहक ggsel कोड एक्टिवेट करेगा, उसका खाता यहाँ अपने आप दिखने लगेगा।',
    emptyCta: 'एक्टिवेशन कोड जनरेट करें',
    btnChat: 'चैट',
    btnTime: 'समय',
    timeTitle: 'सटीक अवधि नियंत्रण',
    applyDuration: 'अवधि लागू करें',
  },
  codes: {
    ...EN.codes,
    title: 'स्मार्ट एक्टिवेशन कोड्स',
    subtitle: 'ggsel बैच जनरेट करें, CSV/TXT एक्सपोर्ट करें और स्थायी खाता बाइंडिंग देखें।',
    kpiAvailable: 'बिक्री के लिए उपलब्ध',
    kpiBound: 'उपयोग किए गए / बंधे',
    kpiRevoked: 'रद्द किए गए',
    genTitle: 'स्मार्ट बैच जनरेटर',
    generateBtn: 'एन्क्रिप्टेड कोड जनरेट करें',
    copyAvailable: 'उपलब्ध कॉपी करें',
    emptyTitle: 'अभी कोई एक्टिवेशन कोड नहीं है',
    emptyDesc: 'ggsel स्टोर के लिए पहला एन्क्रिप्टेड बैच बनाने के लिए ऊपर जनरेटर का उपयोग करें।',
  },
  sources: {
    ...EN.sources,
    title: 'GitHub स्रोत प्रबंधक',
    subtitle: 'data/sources.json के साथ लाइव सिंक और GitHub Actions ऑटो-रोटेशन।',
    addSource: 'स्रोत जोड़ें',
    saveSync: 'GitHub पर सेव और सिंक करें',
    synced: 'सिंक है',
    triggerScan: 'अभी स्कैन चलाएँ',
  },
  servers: {
    ...EN.servers,
    title: 'सत्यापित सर्वर इंस्पेक्टर',
    subtitle: 'Xray-core, Google Gemini 200 OK और रूस TCP जाँच पास करने वाले नोड्स।',
    showDetails: 'विवरण देखें',
    emptyTitle: 'अभी कोई सत्यापित सर्वर नहीं है',
    emptyCta: 'GitHub स्रोत और स्कैनर खोलें',
    searchPlaceholder: 'देश, IP, स्रोत या प्रोटोकॉल खोजें...',
    allCountries: 'सभी देश',
    sortPing: 'सबसे तेज़ पिंग',
    sortCountry: 'देश के अनुसार',
    showing: 'दिखाया जा रहा',
  },
  settings: {
    ...EN.settings,
    title: 'स्टोर और ggsel सेटिंग्स',
    subtitle: 'साइट को दोबारा डिप्लॉय किए बिना ggsel भुगतान लिंक तुरंत अपडेट करें।',
    saveBtn: 'स्टोर सेटिंग्स सहेजें',
    savedOk: 'ggsel भुगतान लिंक पूरी साइट पर तुरंत अपडेट हो गए हैं।',
  },
};

const ADMIN_DICT: Record<Lang, AdminFullDict> = {
  ru: RU,
  ar: AR,
  en: EN,
  fr: FR,
  zh: ZH,
  hi: HI,
};

export function useAdminT(): AdminFullDict {
  const { lang } = useI18n();
  return ADMIN_DICT[lang];
}
