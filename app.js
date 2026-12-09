/* ==========================================================================
   《武林风云录》 · 江湖日记版
   以日为回 · 月份自成一卷 · 写得越多修为越高
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'wulin_fengyunlu_diary_v2';
  const LEGACY_KEY = 'wulin_fengyunlu_feici_v1';
  const MOBILE_QUERY = '(max-width: 768px)';

  // ------------------------------------------------------------------------
  // 江湖设定
  // ------------------------------------------------------------------------

  const WEATHERS = ['晴空', '微云', '阴翳', '起雾', '细雨', '骤雨', '雷鸣', '大风', '飞雪', '酷暑', '严寒'];
  const MOODS = ['豪情', '快意', '平和', '闲散', '倦怠', '郁结', '焦灼', '怅然', '愤懑', '思念', '迷茫'];

  const REALMS = [
    { name: '初出茅庐', at: 0 },
    { name: '略有小成', at: 3 },
    { name: '小有名气', at: 7 },
    { name: '登堂入室', at: 15 },
    { name: '融会贯通', at: 30 },
    { name: '炉火纯青', at: 60 },
    { name: '出神入化', at: 100 },
    { name: '登峰造极', at: 180 },
    { name: '一代宗师', at: 365 }
  ];

  const PROMPTS = [
    '今日可有人让你动了杀心？写下他，但别真动手。',
    '今日饮了什么、吃了什么？江湖人也得记得口腹之事。',
    '今日遇到的最难缠的一位"对手"，是谁，是什么事？',
    '若今日是一场比武，你是赢了、输了，还是平手？',
    '今日有没有哪一刻，你觉得自己像个大侠？',
    '今日谁帮了你一把？江湖恩情，记下来才不会忘。',
    '今日最想逃离的那件事，后来怎样了？',
    '今日学会了一招什么新本事，哪怕很小？',
    '今日的天色，配得上一句什么样的诗？',
    '今日有没有一句话，你想说却没说出口？',
    '若给今天起一个回目，比如"某某某夜闯某某某"，你会怎么起？',
    '今日最累的一刻在何时？那时你在想什么？',
    '今日见了何人？在你的江湖里，他算正派还是反派？',
    '今日花了多少银两，值不值？',
    '今日有没有一件事，让你心头一暖？',
    '今日的你，比昨日的你，功力是进了还是退了？',
    '今日走过的路上，有什么平常没注意到的风景？',
    '今日有什么事没办完？给明日的自己留一句话。',
    '今日若有一位师父在旁看着，他会夸你什么，骂你什么？',
    '今日最快意的一刻是什么？',
    '今日读了、看了、听了什么？哪一句留在了心里？',
    '今日有没有犯什么错？江湖人认错不丢人。',
    '今日的心事，若化成一种兵器，会是什么？',
    '今日有人问起你近况，你是怎么答的？真话是什么？',
    '今日身子骨如何？睡得好吗，练功（运动）了吗？',
    '今日想起了哪位故人？',
    '今日有没有一个瞬间，你想就此归隐山林？',
    '今日做的哪个决定，日后回想可能很重要？',
    '今日若只能记一件事，记哪一件？',
    '今日的江湖传闻（新闻、八卦、群聊）里，哪条最让你在意？'
  ];

  const CN_DIGITS = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const CN_NUMS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const GAN = '甲乙丙丁戊己庚辛壬癸';
  const ZHI = '子丑寅卯辰巳午未申酉戌亥';

  function cnNum(n) {
    if (n <= 10) return CN_NUMS[n];
    if (n < 20) return '十' + (n % 10 ? CN_NUMS[n % 10] : '');
    if (n < 100) return CN_NUMS[Math.floor(n / 10)] + '十' + (n % 10 ? CN_NUMS[n % 10] : '');
    if (n < 1000) {
      const h = Math.floor(n / 100);
      const rest = n % 100;
      if (!rest) return CN_NUMS[h] + '百';
      return CN_NUMS[h] + '百' + (rest < 10 ? '零' + CN_NUMS[rest] : rest < 20 ? '一' + cnNum(rest) : cnNum(rest));
    }
    return String(n);
  }

  function cnYear(y) {
    return String(y).split('').map((d) => CN_DIGITS[+d]).join('');
  }

  // ------------------------------------------------------------------------
  // 日期工具（统一用本地日期字符串 YYYY-MM-DD 作键）
  // ------------------------------------------------------------------------

  const pad2 = (n) => String(n).padStart(2, '0');

  function keyOf(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function dateOf(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(key, n) {
    const d = dateOf(key);
    d.setDate(d.getDate() + n);
    return keyOf(d);
  }

  function todayKey() {
    return keyOf(new Date());
  }

  function ganzhiDay(key) {
    const [y, m, d] = key.split('-').map(Number);
    const jdn = Math.round(Date.UTC(y, m - 1, d) / 86400000) + 2440588;
    const idx = (((jdn + 49) % 60) + 60) % 60;
    return GAN[idx % 10] + ZHI[idx % 12];
  }

  function shichen(ts) {
    const h = new Date(ts).getHours();
    return ZHI[Math.floor((h + 1) / 2) % 12] + '时';
  }

  let lunarFmt = null;
  try {
    lunarFmt = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    lunarFmt = null;
  }

  const LUNAR_MONTH_ALIAS = { '一月': '正月', '十一月': '冬月', '十二月': '腊月' };

  function lunarDayName(n) {
    if (n === 10) return '初十';
    if (n === 20) return '二十';
    if (n === 30) return '三十';
    if (n < 10) return '初' + CN_NUMS[n];
    if (n < 20) return '十' + CN_NUMS[n - 10];
    return '廿' + CN_NUMS[n - 20];
  }

  const lunarCache = new Map();
  function lunar(key) {
    if (lunarCache.has(key)) return lunarCache.get(key);
    let result = null;
    if (lunarFmt) {
      try {
        const parts = lunarFmt.formatToParts(dateOf(key));
        const get = (t) => (parts.find((p) => p.type === t) || {}).value || '';
        let month = get('month');
        const leap = month.startsWith('闰');
        const base = leap ? month.slice(1) : month;
        month = (leap ? '闰' : '') + (LUNAR_MONTH_ALIAS[base] || base);
        const dayNum = parseInt(get('day'), 10);
        if (month && dayNum) {
          result = { year: get('yearName'), month, day: lunarDayName(dayNum), dayNum };
        }
      } catch {
        result = null;
      }
    }
    lunarCache.set(key, result);
    return result;
  }

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // ------------------------------------------------------------------------
  // 数据：{ version, hero, entries: { 'YYYY-MM-DD': {title, body, marginalia, weather, mood, createdAt, updatedAt} } }
  // ------------------------------------------------------------------------

  function blankStore() {
    return { version: 2, hero: '匪刺', entries: {}, lastCelebrated: '' };
  }

  function countChars(text) {
    return (text || '').replace(/\s+/g, '').length;
  }

  function isWritten(e) {
    return !!e && (countChars(e.body) > 0 || countChars(e.marginalia) > 0 || countChars(e.title) > 0);
  }

  function cleanEntry(e) {
    if (!e || typeof e !== 'object') return null;
    const str = (v) => (typeof v === 'string' ? v : '');
    const now = Date.now();
    return {
      title: str(e.title).slice(0, 40),
      body: str(e.body),
      marginalia: str(e.marginalia),
      weather: WEATHERS.includes(e.weather) ? e.weather : '',
      mood: MOODS.includes(e.mood) ? e.mood : '',
      createdAt: typeof e.createdAt === 'number' ? e.createdAt : now,
      updatedAt: typeof e.updatedAt === 'number' ? e.updatedAt : now
    };
  }

  function mergeEntry(into, add) {
    if (!into) return add;
    if (!isWritten(add)) return into;
    if (!isWritten(into)) return add;
    const sameBody = into.body.trim() === add.body.trim();
    const joinText = (a, b, sep) => (!b.trim() || a.includes(b.trim()) ? a : a.trim() ? `${a}${sep}${b}` : b);
    return {
      ...into,
      title: into.title || add.title,
      body: sameBody ? into.body : joinText(into.body, (add.title ? `【${add.title}】\n` : '') + add.body, '\n\n'),
      marginalia: joinText(into.marginalia, add.marginalia, '\n'),
      weather: into.weather || add.weather,
      mood: into.mood || add.mood,
      createdAt: Math.min(into.createdAt, add.createdAt),
      updatedAt: Math.max(into.updatedAt, add.updatedAt)
    };
  }

  /** 旧版「卷 / 篇」→ 新版「日」：每篇按最后修改日期落到对应日子，同日多篇合并 */
  function entriesFromLegacy(old) {
    const out = {};
    if (!old || !Array.isArray(old.volumes)) return out;
    old.volumes.forEach((vol) => {
      (vol && Array.isArray(vol.chapters) ? vol.chapters : []).forEach((ch) => {
        if (!ch) return;
        const ts = typeof ch.updatedAt === 'number' ? ch.updatedAt : Date.now();
        const e = cleanEntry({ title: ch.title, body: ch.body, marginalia: ch.marginalia, createdAt: ts, updatedAt: ts });
        if (!isWritten(e)) return;
        const k = keyOf(new Date(ts));
        out[k] = mergeEntry(out[k], e);
      });
    });
    return out;
  }

  function entriesFromAny(candidate) {
    if (!candidate || typeof candidate !== 'object') return null;
    if (candidate.entries && typeof candidate.entries === 'object') {
      const out = {};
      Object.keys(candidate.entries).forEach((k) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
        const e = cleanEntry(candidate.entries[k]);
        if (isWritten(e)) out[k] = e;
      });
      return out;
    }
    if (Array.isArray(candidate.volumes)) return entriesFromLegacy(candidate);
    return null;
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const entries = entriesFromAny(parsed) || {};
        return {
          ...blankStore(),
          hero: typeof parsed.hero === 'string' && parsed.hero.trim() ? parsed.hero.trim().slice(0, 12) : '匪刺',
          lastCelebrated: typeof parsed.lastCelebrated === 'string' ? parsed.lastCelebrated : '',
          entries
        };
      }
    } catch {
      /* fallthrough */
    }
    const fresh = blankStore();
    // 首次打开新版：把旧版书册里写过的内容搬进来（旧数据原样保留，不删）
    try {
      const legacyRaw = localStorage.getItem(LEGACY_KEY);
      if (legacyRaw) {
        fresh.entries = entriesFromLegacy(JSON.parse(legacyRaw));
        fresh.migratedFromLegacy = Object.keys(fresh.entries).length;
      }
    } catch {
      /* ignore */
    }
    return fresh;
  }

  let store = loadStore();

  // ------------------------------------------------------------------------
  // 修为统计
  // ------------------------------------------------------------------------

  function writtenKeys() {
    return Object.keys(store.entries)
      .filter((k) => isWritten(store.entries[k]))
      .sort();
  }

  function realmIndex(days) {
    let idx = 0;
    REALMS.forEach((r, i) => {
      if (days >= r.at) idx = i;
    });
    return idx;
  }

  function computeStats() {
    const keys = writtenKeys();
    const days = keys.length;
    let power = 0;
    keys.forEach((k) => {
      const e = store.entries[k];
      power += countChars(e.body) + countChars(e.marginalia);
    });
    const set = new Set(keys);
    let cursor = todayKey();
    if (!set.has(cursor)) cursor = addDays(cursor, -1);
    let streak = 0;
    while (set.has(cursor)) {
      streak++;
      cursor = addDays(cursor, -1);
    }
    return { keys, days, power, streak, realm: realmIndex(days) };
  }

  function huiNumber(key) {
    const keys = writtenKeys();
    const idx = keys.indexOf(key);
    if (idx >= 0) return idx + 1;
    return keys.filter((k) => k < key).length + 1;
  }

  // ------------------------------------------------------------------------
  // DOM
  // ------------------------------------------------------------------------

  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const bookScene = $('bookScene');
  const bookShell = $('bookShell');
  const bookSpread = $('bookSpread');
  const coverLeaf = $('coverLeaf');
  const coverImage = $('coverImage');
  const coverFront = coverLeaf.querySelector('.cover-front');
  const pageLeft = $('pageLeft');
  const pageRight = $('pageRight');

  const heroName = $('heroName');
  const heroRealm = $('heroRealm');
  const realmFill = $('realmFill');
  const realmNext = $('realmNext');
  const statDays = $('statDays');
  const statStreak = $('statStreak');
  const statPower = $('statPower');

  const calPrev = $('calPrev');
  const calNext = $('calNext');
  const calTitle = $('calTitle');
  const calSub = $('calSub');
  const calGrid = $('calGrid');
  const calFoot = $('calFoot');
  const marginaliaInput = $('marginaliaInput');
  const marginaliaLabel = document.querySelector('.marginalia-title');

  const metaDateLink = $('metaDateLink');
  const metaLunar = $('metaLunar');
  const metaHui = $('metaHui');
  const dayDate = $('dayDate');
  const dayWeek = $('dayWeek');
  const todayBadge = $('todayBadge');
  const titleInput = $('chapterTitleInput');
  const bodyInput = $('chapterBodyInput');
  const weatherBtn = $('weatherBtn');
  const weatherPop = $('weatherPop');
  const moodBtn = $('moodBtn');
  const moodPop = $('moodPop');
  const promptLine = $('promptLine');
  const promptText = $('promptText');
  const promptSwap = $('promptSwap');
  const saveIndicator = $('saveIndicator');
  const wordCount = $('wordCount');
  const footerFolio = $('footerFolio');

  const flipLeaf = $('flipLeaf');
  const flipCastShadow = $('flipCastShadow');
  const flipFrontContent = $('flipFrontContent');
  const flipBackContent = $('flipBackContent');

  const btnPrev = $('btnPrev');
  const btnNext = $('btnNext');
  const btnToday = $('btnToday');
  const btnToc = $('btnToc');
  const btnClose = $('btnClose');
  const btnBackup = $('btnBackup');

  const toast = $('toast');
  const toastTitle = $('toastTitle');
  const toastDesc = $('toastDesc');
  const toastSeal = toast.querySelector('.toast-seal');

  const inputDialog = $('inputDialog');
  const inputDialogForm = $('inputDialogForm');
  const dialogTextInput = $('dialogTextInput');
  const btnCancelInputDialog = $('btnCancelInputDialog');

  const backupDialog = $('backupDialog');
  const btnCloseBackupDialog = $('btnCloseBackupDialog');
  const btnExportJson = $('btnExportJson');
  const btnExportMd = $('btnExportMd');
  const btnImportJson = $('btnImportJson');
  const importFileInput = $('importFileInput');
  const backupStatusMsg = $('backupStatusMsg');

  // ------------------------------------------------------------------------
  // 运行状态
  // ------------------------------------------------------------------------

  let currentKey = todayKey();
  let calYear = dateOf(currentKey).getFullYear();
  let calMonth = dateOf(currentKey).getMonth();
  let bookState = 'closed';
  let mobilePane = 'writing'; // 'writing' | 'toc'
  let isFlipping = false;
  let stateTimer = null;
  let saveTimer = null;
  let promptOffset = 0;

  const isMobile = () => window.matchMedia(MOBILE_QUERY).matches;
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function entryFor(key) {
    return store.entries[key] || null;
  }

  function ensureEntry(key) {
    if (!store.entries[key]) {
      const now = Date.now();
      store.entries[key] = { title: '', body: '', marginalia: '', weather: '', mood: '', createdAt: now, updatedAt: now };
    }
    return store.entries[key];
  }

  // ------------------------------------------------------------------------
  // 存储
  // ------------------------------------------------------------------------

  function serialize() {
    const entries = {};
    Object.keys(store.entries).forEach((k) => {
      const e = store.entries[k];
      if (isWritten(e) || e.weather || e.mood) entries[k] = e;
    });
    return { version: 2, hero: store.hero, lastCelebrated: store.lastCelebrated, entries };
  }

  function persistNow() {
    clearTimeout(saveTimer);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serialize()));
      saveIndicator.textContent = '墨迹已存';
      saveIndicator.classList.remove('is-saving');
    } catch {
      saveIndicator.textContent = '存不进去，请尽快导出备份';
    }
  }

  function schedulePersist() {
    saveIndicator.textContent = '记墨中…';
    saveIndicator.classList.add('is-saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNow, 300);
  }

  window.addEventListener('pagehide', persistNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persistNow();
  });

  // ------------------------------------------------------------------------
  // 渲染：左页（名帖 + 月历 + 眉批）
  // ------------------------------------------------------------------------

  function renderHero(stats = computeStats()) {
    heroName.textContent = store.hero;
    const r = REALMS[stats.realm];
    const next = REALMS[stats.realm + 1];
    heroRealm.textContent = r.name;
    heroRealm.dataset.level = String(stats.realm);
    if (next) {
      const span = next.at - r.at;
      const pct = Math.max(4, Math.min(100, ((stats.days - r.at) / span) * 100));
      realmFill.style.width = `${pct}%`;
      realmNext.textContent = `再写${cnNum(next.at - stats.days)}日，可入「${next.name}」之境`;
    } else {
      realmFill.style.width = '100%';
      realmNext.textContent = '已是一代宗师，江湖再无敌手';
    }
    statDays.textContent = stats.days.toLocaleString('zh-CN');
    statStreak.textContent = stats.streak.toLocaleString('zh-CN');
    statPower.textContent = stats.power.toLocaleString('zh-CN');
  }

  function renderCalendar() {
    const today = todayKey();
    const first = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const lead = first.getDay();

    calTitle.textContent = `${cnYear(calYear)}年 · ${cnNum(calMonth + 1)}月`;
    const midLunar = lunar(keyOf(new Date(calYear, calMonth, 15)));
    calSub.textContent = midLunar ? `${midLunar.year}年` : '';

    const frag = document.createDocumentFragment();
    for (let i = 0; i < lead; i++) {
      const blank = document.createElement('span');
      blank.className = 'cal-cell is-blank';
      frag.appendChild(blank);
    }
    let writtenCount = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const key = keyOf(new Date(calYear, calMonth, d));
      const e = entryFor(key);
      const written = isWritten(e);
      if (written) writtenCount++;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-cell';
      btn.dataset.key = key;
      if (written) {
        const chars = countChars(e.body) + countChars(e.marginalia);
        btn.classList.add('is-written');
        btn.dataset.ink = chars >= 600 ? '3' : chars >= 200 ? '2' : '1';
      }
      if (key === today) btn.classList.add('is-today');
      if (key === currentKey) btn.classList.add('is-selected');
      if (key > today) {
        btn.classList.add('is-future');
        btn.disabled = true;
      }
      const lu = lunar(key);
      const sub = lu ? (lu.dayNum === 1 ? lu.month : lu.day) : '';
      btn.innerHTML = `<span class="cal-num">${d}</span><span class="cal-lunar">${sub}</span>`;
      btn.setAttribute('aria-label', `${calMonth + 1}月${d}日${written ? '，已落墨' : ''}`);
      frag.appendChild(btn);
    }
    calGrid.replaceChildren(frag);

    const thisMonth = calYear === new Date().getFullYear() && calMonth === new Date().getMonth();
    calNext.disabled = thisMonth || new Date(calYear, calMonth + 1, 1) > new Date();
    calFoot.textContent = writtenCount
      ? `本月落墨${cnNum(writtenCount)}回 · 印色越深，写得越多`
      : thisMonth
        ? '本月尚未落墨，今日便是开篇'
        : '此月无墨';
  }

  function renderLeftPage() {
    renderHero();
    renderCalendar();
    const e = entryFor(currentKey);
    const val = e ? e.marginalia : '';
    if (marginaliaInput.value !== val) marginaliaInput.value = val;
    const isToday = currentKey === todayKey();
    marginaliaInput.placeholder = isToday ? '一念起灭，落笔于此……' : '那日心法，补记于此……';
    marginaliaLabel.textContent = isToday ? '今日心法 · 眉批' : '那日心法 · 眉批';
  }

  // ------------------------------------------------------------------------
  // 渲染：右页（当日一回）
  // ------------------------------------------------------------------------

  function promptFor(key) {
    const idx = (hashStr(key) + promptOffset) % PROMPTS.length;
    return PROMPTS[idx];
  }

  function renderTags(e) {
    weatherBtn.textContent = (e && e.weather) || '未记';
    weatherBtn.classList.toggle('is-set', !!(e && e.weather));
    moodBtn.textContent = (e && e.mood) || '未记';
    moodBtn.classList.toggle('is-set', !!(e && e.mood));
  }

  function renderFooter(e) {
    const chars = e ? countChars(e.body) + countChars(e.marginalia) : 0;
    wordCount.textContent = `${chars} 字`;
    footerFolio.textContent = isWritten(e) ? `${shichen(e.createdAt)}落笔` : '未落笔';
  }

  function renderRightPage() {
    const today = todayKey();
    const d = dateOf(currentKey);
    const e = entryFor(currentKey);
    const lu = lunar(currentKey);

    metaLunar.textContent = lu
      ? `${lu.year}年 ${lu.month}${lu.day} · ${ganzhiDay(currentKey)}日`
      : `${ganzhiDay(currentKey)}日`;
    metaHui.textContent = `第${cnNum(huiNumber(currentKey))}回`;

    const sameYear = d.getFullYear() === new Date().getFullYear();
    dayDate.textContent = `${sameYear ? '' : d.getFullYear() + '年 '}${d.getMonth() + 1}月${d.getDate()}日`;
    dayWeek.textContent = WEEK[d.getDay()];

    const diff = Math.round((dateOf(today) - d) / 86400000);
    todayBadge.textContent = diff === 0 ? '今日' : diff === 1 ? '昨日' : diff === 2 ? '前日' : diff < 31 ? `${cnNum(diff)}日前` : '旧事';
    todayBadge.classList.toggle('is-today', diff === 0);

    const title = e ? e.title : '';
    if (titleInput.value !== title) titleInput.value = title;
    const body = e ? e.body : '';
    if (bodyInput.value !== body) {
      bodyInput.value = body;
      bodyInput.scrollTop = 0;
    }
    bodyInput.placeholder = diff === 0 ? '提笔落墨，记今日江湖……' : '那日的事，补记于此……';

    promptText.textContent = promptFor(currentKey);
    promptLine.hidden = countChars(body) > 0;

    renderTags(e);
    renderFooter(e);
  }

  function updateControlBar() {
    const today = todayKey();
    btnNext.disabled = currentKey >= today;
    btnToday.disabled = currentKey === today && (!isMobile() || mobilePane === 'writing');
    btnToc.textContent = mobilePane === 'toc' ? '正文' : '月历';
    btnToc.classList.toggle('is-active', mobilePane === 'toc');
  }

  function renderAll() {
    renderLeftPage();
    renderRightPage();
    updateControlBar();
  }

  // ------------------------------------------------------------------------
  // 翻书 / 合书
  // ------------------------------------------------------------------------

  function openBook() {
    if (bookState !== 'closed') return;
    clearTimeout(stateTimer);
    // 每次翻开都落在今日
    goToKeyImmediate(todayKey());
    bookState = 'opening';
    stage.dataset.state = 'opening';
    stage.dataset.mobilePane = mobilePane;
    bookShell.classList.remove('is-hovering');
    resetTilt();
    bookSpread.setAttribute('aria-hidden', 'false');
    const duration = reducedMotion() ? 320 : isMobile() ? 840 : 900;
    stateTimer = setTimeout(() => {
      if (bookState === 'opening') {
        bookState = 'open';
        stage.dataset.state = 'open';
        renderAll();
        if (store.migratedFromLegacy) {
          showToast('旧卷已迁', `原书册中的 ${store.migratedFromLegacy} 天内容已按日期搬入，旧数据仍原样保留`, '迁');
          delete store.migratedFromLegacy;
          persistNow();
        }
      }
    }, duration);
  }

  function closeBook() {
    if (bookState !== 'open' || isFlipping) return;
    clearTimeout(stateTimer);
    persistNow();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    closePops();
    bookState = 'closing';
    stage.dataset.state = 'closing';
    const duration = reducedMotion() ? 320 : isMobile() ? 840 : 900;
    stateTimer = setTimeout(() => {
      if (bookState === 'closing') {
        bookState = 'closed';
        mobilePane = 'writing';
        stage.dataset.mobilePane = 'writing';
        stage.dataset.state = 'closed';
        bookSpread.setAttribute('aria-hidden', 'true');
        updateControlBar();
      }
    }, duration);
  }

  function goToKeyImmediate(key) {
    currentKey = key;
    const d = dateOf(key);
    calYear = d.getFullYear();
    calMonth = d.getMonth();
    renderAll();
  }

  /** 把一页的当前样子拍成静态快照，用于翻页叶片的正反面 */
  function snapshotPage(pageEl) {
    const frame = pageEl.querySelector('.paper-frame');
    const clone = frame.cloneNode(true);
    clone.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    clone.querySelectorAll('[for]').forEach((n) => n.removeAttribute('for'));
    const liveFields = frame.querySelectorAll('textarea, input');
    clone.querySelectorAll('textarea, input').forEach((field, i) => {
      const live = liveFields[i];
      const div = document.createElement('div');
      div.className = `${field.className} snap-field`;
      const v = live ? live.value : '';
      div.textContent = v || field.getAttribute('placeholder') || '';
      if (!v) div.classList.add('is-placeholder');
      field.replaceWith(div);
    });
    clone.querySelectorAll('button').forEach((b) => b.setAttribute('tabindex', '-1'));
    return { html: clone.innerHTML, cls: frame.className };
  }

  function paintLeaf(target, snap) {
    target.className = `${snap.cls} flip-preview`;
    target.innerHTML = snap.html;
  }

  /**
   * 带翻页动画地切换状态
   * mutate(): 修改状态；之后左右两页都会渲染成新状态
   */
  function flipTo(direction, mutate) {
    if (isFlipping) return;
    if (bookState !== 'open' || reducedMotion()) {
      mutate();
      stage.dataset.mobilePane = mobilePane;
      renderAll();
      return;
    }
    isFlipping = true;
    persistNow();
    closePops();
    const mobile = isMobile();

    const oldState = { key: currentKey, pane: mobilePane, y: calYear, m: calMonth };
    const oldL = snapshotPage(pageLeft);
    const oldR = snapshotPage(pageRight);
    const paneEl = (pane) => (pane === 'toc' ? pageLeft : pageRight);
    const oldM = mobile ? snapshotPage(paneEl(oldState.pane)) : null;

    mutate();
    renderAll();
    const newState = { key: currentKey, pane: mobilePane, y: calYear, m: calMonth };
    const newL = snapshotPage(pageLeft);
    const newR = snapshotPage(pageRight);

    const applyState = (s) => {
      currentKey = s.key;
      mobilePane = s.pane;
      calYear = s.y;
      calMonth = s.m;
      stage.dataset.mobilePane = mobilePane;
    };

    if (mobile) {
      const newM = newState.pane === 'toc' ? newL : newR;
      if (direction === 'next') {
        paintLeaf(flipFrontContent, oldM);
        paintLeaf(flipBackContent, newM);
        stage.dataset.mobilePane = mobilePane;
      } else {
        paintLeaf(flipFrontContent, newM);
        paintLeaf(flipBackContent, oldM);
        // 旧页先留着，等新页盖上来再换
        applyState(oldState);
        renderAll();
        applyState(newState);
        stage.dataset.mobilePane = oldState.pane;
      }
    } else if (direction === 'next') {
      // 右页抬起翻向左：右页底下立即是新内容，左页等叶片落下后再换
      paintLeaf(flipFrontContent, oldR);
      paintLeaf(flipBackContent, newL);
      applyState(oldState);
      renderLeftPage();
      applyState(newState);
    } else {
      // 左页抬起翻向右：左页底下立即是新内容，右页等叶片落下后再换
      paintLeaf(flipBackContent, oldL);
      paintLeaf(flipFrontContent, newR);
      applyState(oldState);
      renderRightPage();
      applyState(newState);
    }
    updateControlBar();

    const animClass = direction === 'next' ? 'anim-next' : 'anim-prev';
    flipLeaf.classList.remove('anim-next', 'anim-prev', 'is-visible');
    flipCastShadow.classList.remove('anim-next', 'anim-prev', 'is-visible');
    void flipLeaf.offsetWidth;
    flipLeaf.classList.add('is-visible', animClass);
    flipCastShadow.classList.add('is-visible', animClass);

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      flipLeaf.classList.remove('anim-next', 'anim-prev', 'is-visible');
      flipCastShadow.classList.remove('anim-next', 'anim-prev', 'is-visible');
      stage.dataset.mobilePane = mobilePane;
      renderAll();
      isFlipping = false;
    };
    const anims = flipLeaf.getAnimations();
    if (!anims.length) {
      finish();
      return;
    }
    const fallback = setTimeout(finish, 700);
    Promise.allSettled(anims.map((a) => a.finished)).then(() => {
      clearTimeout(fallback);
      finish();
    });
  }

  function goToKey(key, { toWriting = true } = {}) {
    const today = todayKey();
    if (key > today) key = today;
    const targetPane = isMobile() && toWriting ? 'writing' : mobilePane;
    if (key === currentKey && targetPane === mobilePane) return;
    let dir = key > currentKey ? 'next' : 'prev';
    if (key === currentKey && isMobile()) dir = targetPane === 'writing' ? 'next' : 'prev';
    flipTo(dir, () => {
      currentKey = key;
      mobilePane = targetPane;
      const d = dateOf(key);
      calYear = d.getFullYear();
      calMonth = d.getMonth();
    });
  }

  function goPrevDay() {
    if (bookState !== 'open') return;
    goToKey(addDays(currentKey, -1), { toWriting: false });
  }

  function goNextDay() {
    if (bookState !== 'open') return;
    if (currentKey >= todayKey()) return;
    goToKey(addDays(currentKey, 1), { toWriting: false });
  }

  function toggleMobilePane() {
    if (bookState !== 'open' || !isMobile()) return;
    const target = mobilePane === 'toc' ? 'writing' : 'toc';
    flipTo(target === 'toc' ? 'prev' : 'next', () => {
      mobilePane = target;
    });
  }

  // ------------------------------------------------------------------------
  // 编辑
  // ------------------------------------------------------------------------

  function afterEdit() {
    const e = entryFor(currentKey);
    if (e) e.updatedAt = Date.now();
    schedulePersist();
    renderFooter(e);
    renderHero();
    // 月历上的朱印即时更新
    const cell = calGrid.querySelector(`[data-key="${currentKey}"]`);
    if (cell) {
      const written = isWritten(e);
      cell.classList.toggle('is-written', written);
      if (written) {
        const chars = countChars(e.body) + countChars(e.marginalia);
        cell.dataset.ink = chars >= 600 ? '3' : chars >= 200 ? '2' : '1';
      }
    }
    metaHui.textContent = `第${cnNum(huiNumber(currentKey))}回`;
    maybeCelebrate();
  }

  let realmBefore = computeStats().realm;
  let wasWrittenToday = isWritten(entryFor(todayKey()));

  function maybeCelebrate() {
    const stats = computeStats();
    if (stats.realm > realmBefore) {
      const r = REALMS[stats.realm];
      showToast(`突破 · ${r.name}`, `累计落墨 ${stats.days} 日，修为更上一层`, '破');
      realmBefore = stats.realm;
      store.lastCelebrated = todayKey();
      return;
    }
    realmBefore = stats.realm;
    const today = todayKey();
    const nowWritten = isWritten(entryFor(today));
    if (currentKey === today && nowWritten && !wasWrittenToday && store.lastCelebrated !== today) {
      store.lastCelebrated = today;
      const streakText = stats.streak > 1 ? `已连续闭关 ${stats.streak} 日` : '今日功课已开';
      showToast('今日修行已记', streakText, '记');
    }
    wasWrittenToday = nowWritten;
  }

  let toastTimer = null;
  function showToast(title, desc, sealChar) {
    toastTitle.textContent = title;
    toastDesc.textContent = desc;
    toastSeal.textContent = sealChar || '印';
    toast.hidden = false;
    toast.classList.remove('is-in');
    void toast.offsetWidth;
    toast.classList.add('is-in');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-in');
      setTimeout(() => {
        if (!toast.classList.contains('is-in')) toast.hidden = true;
      }, 400);
    }, 3800);
  }

  function bindField(el, field) {
    el.addEventListener('input', () => {
      if (isFlipping) return;
      const e = ensureEntry(currentKey);
      e[field] = el.value;
      if (field === 'body') promptLine.hidden = countChars(el.value) > 0;
      afterEdit();
    });
  }

  bindField(titleInput, 'title');
  bindField(bodyInput, 'body');
  bindField(marginaliaInput, 'marginalia');

  titleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      bodyInput.focus();
    }
  });

  promptSwap.addEventListener('click', () => {
    promptOffset++;
    promptText.textContent = promptFor(currentKey);
  });

  // 天时 / 心境 选择
  function buildPop(pop, list, field, btn) {
    pop.innerHTML = '';
    list.forEach((name) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tag-opt';
      b.textContent = name;
      b.setAttribute('role', 'menuitem');
      b.addEventListener('click', () => {
        const e = ensureEntry(currentKey);
        e[field] = e[field] === name ? '' : name;
        afterEdit();
        renderTags(e);
        closePops();
        btn.focus();
      });
      pop.appendChild(b);
    });
  }

  buildPop(weatherPop, WEATHERS, 'weather', weatherBtn);
  buildPop(moodPop, MOODS, 'mood', moodBtn);

  function closePops() {
    [
      [weatherPop, weatherBtn],
      [moodPop, moodBtn]
    ].forEach(([p, b]) => {
      p.hidden = true;
      b.setAttribute('aria-expanded', 'false');
    });
  }

  function togglePop(pop, btn, field) {
    const willOpen = pop.hidden;
    closePops();
    if (!willOpen) return;
    const e = entryFor(currentKey);
    pop.querySelectorAll('.tag-opt').forEach((o) => o.classList.toggle('is-on', !!e && e[field] === o.textContent));
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
  }

  weatherBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    togglePop(weatherPop, weatherBtn, 'weather');
  });
  moodBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    togglePop(moodPop, moodBtn, 'mood');
  });
  document.addEventListener('click', (ev) => {
    if (!ev.target.closest('.tag-picker')) closePops();
  });

  // 月历
  calGrid.addEventListener('click', (ev) => {
    const cell = ev.target.closest('.cal-cell[data-key]');
    if (!cell || cell.disabled) return;
    goToKey(cell.dataset.key, { toWriting: true });
  });

  calPrev.addEventListener('click', () => {
    calMonth--;
    if (calMonth < 0) {
      calMonth = 11;
      calYear--;
    }
    renderCalendar();
  });

  calNext.addEventListener('click', () => {
    if (calNext.disabled) return;
    calMonth++;
    if (calMonth > 11) {
      calMonth = 0;
      calYear++;
    }
    renderCalendar();
  });

  // 名号
  heroName.addEventListener('click', async () => {
    const v = await askText({ title: '江湖名号', desc: '行走江湖，总得有个名号。', value: store.hero });
    if (v && v.trim()) {
      store.hero = v.trim().slice(0, 12);
      persistNow();
      renderHero();
    }
  });

  function askText({ title, desc, value }) {
    return new Promise((resolve) => {
      $('inputDialogTitle').textContent = title;
      $('inputDialogDesc').textContent = desc;
      dialogTextInput.value = value || '';
      let result = null;
      const onSubmit = (e) => {
        if (e.isComposing) return;
        result = dialogTextInput.value;
      };
      inputDialogForm.addEventListener('submit', onSubmit, { once: true });
      inputDialog.addEventListener(
        'close',
        () => {
          inputDialogForm.removeEventListener('submit', onSubmit);
          resolve(result);
        },
        { once: true }
      );
      inputDialog.showModal();
      setTimeout(() => dialogTextInput.select(), 30);
    });
  }

  btnCancelInputDialog.addEventListener('click', () => inputDialog.close());

  // ------------------------------------------------------------------------
  // 藏卷：导出 / 导入
  // ------------------------------------------------------------------------

  function stamp() {
    const d = new Date();
    return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}`;
  }

  function download(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function setBackupStatus(msg, isError = false) {
    backupStatusMsg.textContent = msg;
    backupStatusMsg.classList.toggle('is-error', isError);
  }

  btnBackup.addEventListener('click', () => {
    persistNow();
    setBackupStatus('');
    backupDialog.showModal();
  });
  btnCloseBackupDialog.addEventListener('click', () => backupDialog.close());
  backupDialog.addEventListener('click', (e) => {
    if (e.target === backupDialog) backupDialog.close();
  });

  btnExportJson.addEventListener('click', () => {
    persistNow();
    const data = { ...serialize(), app: '武林风云录', exportedAt: new Date().toISOString() };
    download(`武林风云录_藏卷_${stamp()}.json`, JSON.stringify(data, null, 2), 'application/json');
    setBackupStatus(`已导出 ${writtenKeys().length} 日的内容。`);
  });

  btnExportMd.addEventListener('click', () => {
    persistNow();
    const keys = writtenKeys();
    const lines = [`# 武林风云录`, '', `> ${store.hero} 著 · 共 ${keys.length} 回`, ''];
    let lastMonth = '';
    keys.forEach((k, i) => {
      const e = store.entries[k];
      const d = dateOf(k);
      const month = `${d.getFullYear()}年${d.getMonth() + 1}月`;
      if (month !== lastMonth) {
        lines.push(`## ${month}`, '');
        lastMonth = month;
      }
      const lu = lunar(k);
      const head = `### 第${cnNum(i + 1)}回 · ${d.getMonth() + 1}月${d.getDate()}日 ${WEEK[d.getDay()]}${e.title ? ` ·《${e.title}》` : ''}`;
      lines.push(head);
      const meta = [lu ? `${lu.year}年${lu.month}${lu.day}` : '', e.weather && `天时：${e.weather}`, e.mood && `心境：${e.mood}`].filter(Boolean);
      if (meta.length) lines.push('', `*${meta.join(' · ')}*`);
      lines.push('');
      if (e.body.trim()) lines.push(e.body.trim(), '');
      if (e.marginalia.trim()) lines.push(`> 心法：${e.marginalia.trim().replace(/\n/g, '\n> ')}`, '');
    });
    download(`武林风云录_书稿_${stamp()}.md`, lines.join('\n'), 'text/markdown');
    setBackupStatus(`已导出书稿，共 ${keys.length} 回。`);
  });

  btnImportJson.addEventListener('click', () => {
    importFileInput.value = '';
    importFileInput.click();
  });

  importFileInput.addEventListener('change', () => {
    const file = importFileInput.files && importFileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let parsed;
      try {
        parsed = JSON.parse(String(reader.result));
      } catch {
        setBackupStatus('这个文件读不出来，不是有效的 .json 备份。', true);
        return;
      }
      const incoming = entriesFromAny(parsed);
      if (!incoming) {
        setBackupStatus('文件里没找到日记内容。', true);
        return;
      }
      let added = 0;
      let merged = 0;
      Object.keys(incoming).forEach((k) => {
        const had = isWritten(store.entries[k]);
        const before = had ? JSON.stringify(store.entries[k]) : '';
        store.entries[k] = mergeEntry(store.entries[k], incoming[k]);
        if (!had) added++;
        else if (JSON.stringify(store.entries[k]) !== before) merged++;
      });
      if (typeof parsed.hero === 'string' && parsed.hero.trim() && store.hero === '匪刺') {
        store.hero = parsed.hero.trim().slice(0, 12);
      }
      persistNow();
      realmBefore = computeStats().realm;
      renderAll();
      setBackupStatus(`已恢复：新增 ${added} 日，合并 ${merged} 日。原有内容未被覆盖。`);
    };
    reader.onerror = () => setBackupStatus('读取失败，请重试。', true);
    reader.readAsText(file, 'utf-8');
  });

  // ------------------------------------------------------------------------
  // 封面：缺图兜底 + 悬停微倾
  // ------------------------------------------------------------------------

  function initCoverFallback() {
    const show = () => coverFront.classList.add('is-fallback');
    const hide = () => coverFront.classList.remove('is-fallback');
    coverImage.addEventListener('error', show);
    coverImage.addEventListener('load', hide);
    if (coverImage.complete) {
      if (coverImage.naturalWidth === 0) show();
      else hide();
    }
  }

  function resetTilt() {
    const s = document.documentElement.style;
    s.setProperty('--tilt-x', '0deg');
    s.setProperty('--tilt-y', '0deg');
    s.setProperty('--sheen-x', '34%');
    s.setProperty('--sheen-y', '26%');
  }

  function initCoverHoverTilt() {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    coverLeaf.addEventListener('pointerenter', () => {
      if (bookState === 'closed') bookShell.classList.add('is-hovering');
    });
    coverLeaf.addEventListener('pointermove', (e) => {
      if (bookState !== 'closed' || reducedMotion()) return;
      const rect = coverLeaf.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      const s = document.documentElement.style;
      s.setProperty('--tilt-y', `${(nx * 10).toFixed(2)}deg`);
      s.setProperty('--tilt-x', `${(-ny * 7).toFixed(2)}deg`);
      s.setProperty('--sheen-x', `${(nx + 0.5) * 100}%`);
      s.setProperty('--sheen-y', `${(ny + 0.5) * 100}%`);
    });
    coverLeaf.addEventListener('pointerleave', () => {
      bookShell.classList.remove('is-hovering');
      resetTilt();
    });
  }

  // ------------------------------------------------------------------------
  // 手势与按键
  // ------------------------------------------------------------------------

  function initTouchGestures() {
    let sx = 0;
    let sy = 0;
    let tracking = false;
    bookScene.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
        tracking = true;
      },
      { passive: true }
    );
    bookScene.addEventListener(
      'touchend',
      (e) => {
        if (!tracking || e.changedTouches.length !== 1) return;
        tracking = false;
        const dx = e.changedTouches[0].clientX - sx;
        const dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
        if (document.documentElement.dataset.keyboard === 'open') return;
        const sel = window.getSelection();
        if (sel && sel.toString().length > 0) return;
        if (bookState === 'closed') {
          if (dx < 0) openBook();
          return;
        }
        if (bookState === 'open' && !isFlipping) {
          if (dx < 0) goNextDay();
          else goPrevDay();
        }
      },
      { passive: true }
    );
  }

  coverLeaf.addEventListener('click', () => {
    if (bookState === 'closed') openBook();
  });
  coverLeaf.addEventListener('keydown', (e) => {
    if (bookState === 'closed' && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openBook();
    }
  });

  btnPrev.addEventListener('click', goPrevDay);
  btnNext.addEventListener('click', goNextDay);
  btnToday.addEventListener('click', () => goToKey(todayKey(), { toWriting: true }));
  btnToc.addEventListener('click', toggleMobilePane);
  btnClose.addEventListener('click', closeBook);
  metaDateLink.addEventListener('click', () => {
    if (isMobile()) toggleMobilePane();
    else {
      const d = dateOf(currentKey);
      calYear = d.getFullYear();
      calMonth = d.getMonth();
      renderCalendar();
      const cell = calGrid.querySelector('.is-selected');
      if (cell) cell.focus();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    const a = document.activeElement;
    const typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable);
    if (e.key === 'Escape') {
      if (!weatherPop.hidden || !moodPop.hidden) {
        closePops();
        return;
      }
      if (typing) {
        a.blur();
        return;
      }
    }
    if (typing) return;
    if (e.key === 'h' || e.key === 'H') {
      stage.dataset.uiHidden = String(stage.dataset.uiHidden !== 'true');
      return;
    }
    if (bookState === 'closed' && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) {
      e.preventDefault();
      openBook();
      return;
    }
    if (bookState !== 'open') return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNextDay();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrevDay();
    } else if (e.key === 't' || e.key === 'T') {
      goToKey(todayKey(), { toWriting: true });
    } else if (e.key === 'Escape') {
      closeBook();
    }
  });

  // ------------------------------------------------------------------------
  // 手机软键盘：书页贴顶、随可视区缩高，光标不被遮
  // ------------------------------------------------------------------------

  let basePortraitHeight = window.innerHeight;
  let lastViewportW = window.innerWidth;
  let kbRaf = 0;

  const isTextField = (el) => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type === 'text'));

  function setAppHeight(force = false) {
    if (force || !isTextField(document.activeElement)) {
      if (window.innerHeight >= basePortraitHeight || force) basePortraitHeight = window.innerHeight;
      document.documentElement.style.setProperty('--app-h', `${basePortraitHeight}px`);
    }
  }

  function applyKeyboardLayout() {
    kbRaf = 0;
    const vv = window.visualViewport;
    const root = document.documentElement;
    const editing = isTextField(document.activeElement);
    const vvH = vv ? vv.height : window.innerHeight;
    const effH = Math.min(vvH, window.innerHeight);
    if (!editing && effH > basePortraitHeight) {
      basePortraitHeight = effH;
      root.style.setProperty('--app-h', `${basePortraitHeight}px`);
    }
    const kbOpen =
      isMobile() && editing && ((vv ? window.innerHeight - vv.height : 0) > 100 || basePortraitHeight - effH > 100);
    root.dataset.keyboard = kbOpen ? 'open' : 'closed';
    stage.dataset.keyboard = kbOpen ? 'open' : 'closed';
    root.style.setProperty('--vv-top', `${Math.max(0, Math.round(vv ? vv.offsetTop : 0))}px`);
    root.style.setProperty('--vv-h', `${Math.round(effH)}px`);
  }

  function scheduleKeyboardLayout() {
    if (!kbRaf) kbRaf = requestAnimationFrame(applyKeyboardLayout);
  }

  function initKeyboardAvoidance() {
    setAppHeight(true);
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', scheduleKeyboardLayout);
      vv.addEventListener('scroll', scheduleKeyboardLayout);
    }
    document.addEventListener('focusin', () => setTimeout(scheduleKeyboardLayout, 60));
    document.addEventListener('focusout', () => setTimeout(scheduleKeyboardLayout, 90));
  }

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const widthChanged = window.innerWidth !== lastViewportW;
      lastViewportW = window.innerWidth;
      if (widthChanged) basePortraitHeight = window.innerHeight;
      setAppHeight(widthChanged);
      if (!isMobile() && mobilePane !== 'writing') {
        mobilePane = 'writing';
        stage.dataset.mobilePane = 'writing';
      }
      updateControlBar();
      scheduleKeyboardLayout();
    }, 90);
  });

  // 书摊开过了零点：自动认得新的一天
  setInterval(() => {
    const t = todayKey();
    if (calGrid.querySelector('.is-today')?.dataset.key !== t && !isFlipping) {
      wasWrittenToday = isWritten(entryFor(t));
      renderAll();
    }
  }, 60 * 1000);

  // ------------------------------------------------------------------------
  // 启动
  // ------------------------------------------------------------------------

  initCoverFallback();
  initCoverHoverTilt();
  initTouchGestures();
  initKeyboardAvoidance();
  renderAll();
  if (store.migratedFromLegacy === undefined) persistNow();

  // 调试/自测用：?open 直接翻开
  if (/[?&]open\b/.test(location.search)) openBook();
})();
