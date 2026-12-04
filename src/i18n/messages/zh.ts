/*
 * 中文文案表：复刻鸿蒙 resources/base/element/string.json 全量 key。
 * 分组以原 key 前缀为准（tab_/mine_/login_/register_/error_/common_/list_/system_）。
 */
export default {
  appName: "PlayHM",

  tabs: {
    home: "博文",
    project: "项目",
    official: "公众号",
    system: "体系",
    mine: "我",
  },

  common: {
    loading: "加载中…",
    retry: "重试",
    cancel: "取消",
    confirm: "确定",
    refresh: "刷新",
    officialSite: "玩 Android 官网",
    studyOnly: "仅供学习交流",
  },

  list: {
    noMore: "— 已经到底了 —",
  },

  home: {
    loadFailed: "加载失败",
  },

  project: {
    loadTabsFailed: "分类加载失败",
  },

  official: {
    title: "公众号",
  },

  system: {
    title: "体系",
    noSections: "该目录下暂无子分类",
    sectionCountSuffix: "个",
  },

  mine: {
    title: "我的",
    notLoggedIn: "未登录",
    loginHint: "登录后同步你的积分与收藏",
    goLogin: "去登录",
    statCoin: "积分",
    statLevel: "等级",
    statRank: "排名",
    settingLanguage: "语言",
    settingTheme: "主题",
    logout: "退出登录",
    logoutConfirm: "确定退出当前账号？",
    // —— 积分概览（Web 新增）——
    coinTitle: "积分概览",
    coinWeekGain: "近 7 天 {count}",
    coinWeekEmpty: "近 7 天暂无积分变动",
    coinDetailExpand: "查看明细",
    coinDetailCollapse: "收起明细",
    coinEmpty: "暂无积分记录",
    coinUnknownReason: "积分变动",
    loadMore: "加载更多",
    // —— 内容 Tab：收藏 / 分享 / 足迹（Web 新增）——
    tabCollect: "收藏",
    tabShares: "我的分享",
    tabHistory: "足迹",
    collectEmpty: "还没有收藏文章",
    sharesEmpty: "还没有分享过文章",
    historyEmpty: "暂无浏览记录",
    articleTotal: "共 {count} 篇",
    historyTotal: "共 {count} 条",
    historyClear: "清空",
    historyClearConfirm: "确定清空全部浏览记录？",
    historyRemove: "删除这条记录",
    syncHint: "登录后同步收藏、分享与积分",
  },

  theme: {
    system: "跟随系统",
    light: "普通模式",
    dark: "夜间模式",
  },

  language: {
    system: "跟随系统",
    zh: "简体中文",
    en: "English",
    changedToast: "语言已切换",
  },

  skins: {
    title: "节日皮肤",
    subtitle: "点一下，全站生效",
    none: "原版",
    noneDesc: "鸿蒙 PlayHM 默认配色",
    springFestival: "春节",
    springFestivalDesc: "朱红鎏金 · 灯笼高挂",
    christmas: "圣诞",
    christmasDesc: "松绿雪夜 · 彩灯飘雪",
    halloween: "万圣节",
    halloweenDesc: "南瓜夜 · 蝙蝠月影",
    midAutumn: "中秋",
    midAutumnDesc: "月白桂影 · 孔明灯",
    qixi: "七夕",
    qixiDesc: "星河鹊桥 · 繁星",
    duanwu: "端午",
    duanwuDesc: "青竹粽香 · 艾草",
  },

  login: {
    title: "登录",
    usernameHint: "用户名",
    passwordHint: "密码",
    submit: "登录",
    toRegister: "没有账号？去注册",
    success: "登录成功",
    alreadyLogged: "已登录，即将返回",
  },

  register: {
    title: "注册",
    usernameHint: "用户名",
    passwordHint: "密码",
    confirmHint: "确认密码",
    submit: "注册",
    toLogin: "已有账号？去登录",
    success: "注册成功",
  },

  errors: {
    usernameShort: "用户名至少 3 个字符",
    passwordShort: "密码至少 6 位",
    passwordMismatch: "两次输入的密码不一致",
    networkGeneric: "网络开小差了，请稍后重试",
    kindNetwork: "网络连接失败，请检查网络后重试",
    kindTimeout: "请求超时，请稍后重试",
    kindServer: "服务器开小差了，请稍后重试",
    kindClient: "请求出错，请稍后重试",
    kindParse: "数据加载异常，请稍后重试",
    boundaryTitle: "页面出错了",
    boundaryHint: "刷新重试，或稍后再来",
    notFoundTitle: "页面走丢了",
    notFoundHint: "你要找的页面不存在或已被移除",
    backHome: "回到首页",
    detailLabel: "详细信息",
  },

  webDetail: {
    openInNewTab: "在新标签页打开",
    blockedTitle: "页面打不开了",
    blockedHint: "该站点不允许内嵌展示，可尝试在新标签页打开",
    reload: "重新加载",
    back: "返回",
    fontSmall: "小",
    fontMedium: "中",
    fontLarge: "大",
  },

  lab: {
    title: "实验室",
    subtitle: "鸿蒙练习页的 Web 复刻合集",
    calculator: "计算器",
    calculatorDesc: "四则运算计算器",
    pixelConvert: "尺寸转换",
    pixelConvertDesc: "px / rem / vw 换算工具",
    provinceCity: "省市联动",
    provinceCityDesc: "省市级联选择器",
    luckyDraw: "幸运抽奖",
    luckyDrawDesc: "九宫格抽奖转盘",
    todoList: "待做列表",
    todoListDesc: "本地待办的增删改查",
    goalManager: "目标管理",
    goalManagerDesc: "目标进度管理",
    swiper: "轮播图",
    swiperDesc: "Swiper 轮播示例",
    nav: "导航示例",
    navDesc: "嵌套路由与跳转演示",
    netTest: "网络测试",
    netTestDesc: "httpbin 接口连通性演示",
    runGet: "GET 原始响应",
    runGetTyped: "GET 泛型解析",
    runPost: "POST JSON",
    statusPrefix: "状态码",
    costPrefix: "耗时",
  },
} as const;
