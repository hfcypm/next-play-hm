/*
 * English copy: ported from HarmonyOS resources/en_US/element/string.json.
 * Keys mirror the zh table exactly.
 */
export default {
  appName: "PlayHM",

  tabs: {
    home: "Articles",
    project: "Projects",
    official: "Accounts",
    system: "System",
    mine: "Me",
  },

  common: {
    loading: "Loading…",
    retry: "Retry",
    cancel: "Cancel",
    confirm: "OK",
    refresh: "Refresh",
    officialSite: "WanAndroid Website",
    studyOnly: "For learning purposes only",
  },

  list: {
    noMore: "— End of list —",
  },

  home: {
    loadFailed: "Failed to load",
  },

  project: {
    loadTabsFailed: "Failed to load categories",
  },

  official: {
    title: "Accounts",
  },

  system: {
    title: "System",
    noSections: "No subsections under this chapter",
    sectionCountSuffix: "",
  },

  mine: {
    title: "Me",
    notLoggedIn: "Not signed in",
    loginHint: "Sign in to sync your coins and favorites",
    goLogin: "Sign In",
    statCoin: "Coins",
    statLevel: "Level",
    statRank: "Rank",
    settingLanguage: "Language",
    settingTheme: "Theme",
    logout: "Sign Out",
    logoutConfirm: "Sign out of this account?",
    // —— 积分概览（Web 新增）——
    coinTitle: "Coin Overview",
    coinWeekGain: "Last 7 days {count}",
    coinWeekEmpty: "No coin changes in the last 7 days",
    coinDetailExpand: "Show details",
    coinDetailCollapse: "Hide details",
    coinEmpty: "No coin records yet",
    coinUnknownReason: "Coin change",
    loadMore: "Load more",
    // —— 内容 Tab：收藏 / 分享 / 足迹（Web 新增）——
    tabCollect: "Favorites",
    tabShares: "My Shares",
    tabHistory: "History",
    collectEmpty: "No favorites yet",
    sharesEmpty: "Nothing shared yet",
    historyEmpty: "No browsing history yet",
    articleTotal: "{count} articles",
    historyTotal: "{count} items",
    historyClear: "Clear",
    historyClearConfirm: "Clear all browsing history?",
    historyRemove: "Remove this item",
    syncHint: "Sign in to sync favorites, shares and coins",
  },

  theme: {
    system: "Follow System",
    light: "Light",
    dark: "Dark",
  },

  language: {
    system: "Follow System",
    zh: "简体中文",
    en: "English",
    changedToast: "Language switched",
  },

  skins: {
    title: "Holiday Skins",
    subtitle: "Tap to apply everywhere",
    none: "Classic",
    noneDesc: "Default PlayHM palette",
    springFestival: "Spring Festival",
    springFestivalDesc: "Crimson & gold · lanterns",
    christmas: "Christmas",
    christmasDesc: "Pine green night · lights & snow",
    halloween: "Halloween",
    halloweenDesc: "Pumpkin night · bats & moon",
    midAutumn: "Mid-Autumn",
    midAutumnDesc: "Moonlight · sky lanterns",
    qixi: "Qixi",
    qixiDesc: "Starry bridge · magpie sky",
    duanwu: "Dragon Boat",
    duanwuDesc: "Bamboo green · zongzi",
  },

  login: {
    title: "Sign In",
    usernameHint: "Username",
    passwordHint: "Password",
    submit: "Sign In",
    toRegister: "No account? Register",
    success: "Signed in",
    alreadyLogged: "Already signed in, going back",
  },

  register: {
    title: "Register",
    usernameHint: "Username",
    passwordHint: "Password",
    confirmHint: "Confirm Password",
    submit: "Register",
    toLogin: "Have an account? Sign In",
    success: "Registered",
  },

  errors: {
    usernameShort: "Username must be at least 3 characters",
    passwordShort: "Password must be at least 6 characters",
    passwordMismatch: "Passwords do not match",
    networkGeneric: "Network hiccup, please try again later",
    kindNetwork: "Network connection failed. Check your connection and retry.",
    kindTimeout: "Request timed out. Please try again later.",
    kindServer: "Server hiccup. Please try again later.",
    kindClient: "Bad request. Please try again later.",
    kindParse: "Failed to load data. Please try again later.",
    boundaryTitle: "Something went wrong",
    boundaryHint: "Try again, or come back later.",
    notFoundTitle: "Page not found",
    notFoundHint: "The page you are looking for does not exist or has been removed.",
    backHome: "Back to home",
    detailLabel: "Details",
  },

  webDetail: {
    openInNewTab: "Open in new tab",
    blockedTitle: "Page failed to open",
    blockedHint: "This site does not allow embedding. Try opening in a new tab.",
    reload: "Reload",
    back: "Back",
    fontSmall: "Small",
    fontMedium: "Medium",
    fontLarge: "Large",
  },

  lab: {
    title: "Lab",
    subtitle: "Web ports of the HarmonyOS practice pages",
    calculator: "Calculator",
    calculatorDesc: "Arithmetic calculator",
    pixelConvert: "Size Convert",
    pixelConvertDesc: "px / rem / vw converter",
    provinceCity: "Province & City",
    provinceCityDesc: "Cascading region picker",
    luckyDraw: "Lucky Draw",
    luckyDrawDesc: "Grid lottery wheel",
    todoList: "Todo List",
    todoListDesc: "Local todo CRUD",
    goalManager: "Goal Manager",
    goalManagerDesc: "Goal progress manager",
    swiper: "Swiper",
    swiperDesc: "Carousel example",
    nav: "Navigation Demo",
    navDesc: "Nested routing demo",
    netTest: "Network Test",
    netTestDesc: "httpbin connectivity demo",
    runGet: "GET raw response",
    runGetTyped: "GET typed response",
    runPost: "POST JSON",
    statusPrefix: "Status",
    costPrefix: "Cost",
  },
} as const;
