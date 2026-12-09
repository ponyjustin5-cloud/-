/* ==========================================================================
   《武林风云录》 · 交互状态机、严格分页、3D 翻页动画、中文输入法修复与藏卷备份
   作者设定：武林第一「匪刺」
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'wulin_fengyunlu_feici_v1';
  const MOBILE_BREAKPOINT = 760;

  const CN_NUMS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  const CN_FORMAL = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖', '拾'];

  function toChineseNum(n, formal = false) {
    const dict = formal ? CN_FORMAL : CN_NUMS;
    if (n <= 10) return dict[n] || String(n);
    if (n < 20) return dict[10] + (n % 10 ? dict[n % 10] : '');
    if (n < 100) {
      const tens = Math.floor(n / 10);
      const ones = n % 10;
      return dict[tens] + dict[10] + (ones ? dict[ones] : '');
    }
    return String(n);
  }

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function createDefaultData() {
    const ch1Id = 'ch_snow_pass';
    return {
      activeVolumeId: 'vol_hongchen',
      activeChapterId: ch1Id,
      volumes: [
        {
          id: 'vol_hongchen',
          name: '红尘',
          chapters: [
            {
              id: ch1Id,
              title: '落雪关山',
              body:
                '冬月十七，雪落无声。\n\n' +
                '过旧渡时，舟子不问姓名，只递半盏冷茶。江湖二十年，争过虚名，也见过绝顶风雪，到头来最难放下的，反倒是茶烟散尽后那一寸安静。\n\n' +
                '剑可以入鞘，心却不能蒙尘。',
              marginalia: '喧嚣处守静，极寒处留温。',
              updatedAt: Date.now()
            }
          ]
        },
        {
          id: 'vol_duxing',
          name: '独行',
          chapters: []
        },
        {
          id: 'vol_tiandao',
          name: '天道',
          chapters: []
        }
      ]
    };
  }

  function sanitizeStore(candidate) {
    if (!candidate || !Array.isArray(candidate.volumes) || candidate.volumes.length === 0) {
      return null;
    }
    const cleanVolumes = candidate.volumes
      .filter((v) => v && typeof v === 'object')
      .map((v, idx) => ({
        id: typeof v.id === 'string' && v.id.trim() ? v.id : uid(`vol${idx}`),
        name: typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 24) : `卷${toChineseNum(idx + 1)}`,
        chapters: Array.isArray(v.chapters)
          ? v.chapters
              .filter((c) => c && typeof c === 'object')
              .map((c, cIdx) => ({
                id: typeof c.id === 'string' && c.id.trim() ? c.id : uid(`ch${cIdx}`),
                title: typeof c.title === 'string' ? c.title : '',
                body: typeof c.body === 'string' ? c.body : '',
                marginalia: typeof c.marginalia === 'string' ? c.marginalia : '',
                updatedAt: typeof c.updatedAt === 'number' ? c.updatedAt : Date.now()
              }))
          : []
      }));

    if (!cleanVolumes.length) return null;

    const activeVol =
      cleanVolumes.find((v) => v.id === candidate.activeVolumeId) || cleanVolumes[0];
    const activeCh =
      activeVol.chapters.find((c) => c.id === candidate.activeChapterId) ||
      activeVol.chapters[0] ||
      null;

    return {
      activeVolumeId: activeVol.id,
      activeChapterId: activeCh ? activeCh.id : null,
      volumes: cleanVolumes
    };
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultData();
      const parsed = JSON.parse(raw);
      return sanitizeStore(parsed) || createDefaultData();
    } catch {
      return createDefaultData();
    }
  }

  // Application State
  let store = loadData();
  let bookState = 'closed'; // 'closed' | 'opening' | 'open' | 'closing'
  let mobilePane = 'writing'; // 'writing' | 'toc'
  let activeSubPage = 0; // 0-indexed physical page inside current chapter
  let currentPages = [{ start: 0, end: 0, text: '' }];
  let isFlipping = false;
  let saveTimer = null;
  let stateTimer = null;
  let bodyImeComposing = false;

  // DOM References
  const stage = document.getElementById('stage');
  const bookScene = document.getElementById('bookScene');
  const bookShell = document.getElementById('bookShell');
  const bookSpread = document.getElementById('bookSpread');
  const coverLeaf = document.getElementById('coverLeaf');
  const coverImage = document.getElementById('coverImage');
  const coverFront = coverLeaf.querySelector('.cover-front');

  const volIndexEl = document.getElementById('volIndex');
  const volNameEl = document.getElementById('volName');
  const volBarEl = document.getElementById('volBar');
  const chapterListEl = document.getElementById('chapterList');
  const marginaliaInput = document.getElementById('marginaliaInput');

  const metaVolLink = document.getElementById('metaVolLink');
  const writingVolTag = document.getElementById('writingVolTag');
  const writingPageNum = document.getElementById('writingPageNum');
  const chapterTitleInput = document.getElementById('chapterTitleInput');
  const chapterBodyInput = document.getElementById('chapterBodyInput');
  const saveIndicator = document.getElementById('saveIndicator');
  const wordCountEl = document.getElementById('wordCount');
  const footerPageFolio = document.getElementById('footerPageFolio');
  const paginationMirror = document.getElementById('paginationMirror');

  const flipCastShadow = document.getElementById('flipCastShadow');
  const flipLeaf = document.getElementById('flipLeaf');
  const flipFrontContent = document.getElementById('flipFrontContent');
  const flipBackContent = document.getElementById('flipBackContent');

  const btnAddVol = document.getElementById('btnAddVol');
  const btnRenameVol = document.getElementById('btnRenameVol');
  const btnDeleteVol = document.getElementById('btnDeleteVol');
  const btnAddChapter = document.getElementById('btnAddChapter');

  const btnPrev = document.getElementById('btnPrev');
  const btnNext = document.getElementById('btnNext');
  const btnToc = document.getElementById('btnToc');
  const btnClose = document.getElementById('btnClose');
  const btnBackup = document.getElementById('btnBackup');

  const inputDialog = document.getElementById('inputDialog');
  const inputDialogForm = document.getElementById('inputDialogForm');
  const inputDialogTitle = document.getElementById('inputDialogTitle');
  const inputDialogDesc = document.getElementById('inputDialogDesc');
  const dialogTextInput = document.getElementById('dialogTextInput');
  const dialogErrorHint = document.getElementById('dialogErrorHint');
  const btnCancelInputDialog = document.getElementById('btnCancelInputDialog');
  const btnConfirmInputDialog = document.getElementById('btnConfirmInputDialog');

  const confirmDialog = document.getElementById('confirmDialog');
  const confirmDialogTitle = document.getElementById('confirmDialogTitle');
  const confirmDialogDesc = document.getElementById('confirmDialogDesc');
  const btnCancelConfirmDialog = document.getElementById('btnCancelConfirmDialog');

  const tocDialog = document.getElementById('tocDialog');
  const tocOverviewList = document.getElementById('tocOverviewList');
  const btnCloseTocDialog = document.getElementById('btnCloseTocDialog');
  const btnTocAddVol = document.getElementById('btnTocAddVol');

  const backupDialog = document.getElementById('backupDialog');
  const btnCloseBackupDialog = document.getElementById('btnCloseBackupDialog');
  const btnExportJson = document.getElementById('btnExportJson');
  const btnExportMd = document.getElementById('btnExportMd');
  const btnImportJson = document.getElementById('btnImportJson');
  const importFileInput = document.getElementById('importFileInput');
  const backupStatusMsg = document.getElementById('backupStatusMsg');

  function isMobileLayout() {
    return window.matchMedia('(max-width: 768px)').matches;
  }

  function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // =========================================================================
  // PERSISTENCE
  // =========================================================================

  function persistNow() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      saveIndicator.textContent = '墨迹已存';
      saveIndicator.classList.remove('is-saving');
    } catch {
      saveIndicator.textContent = '暂存受限';
    }
  }

  function schedulePersist() {
    saveIndicator.textContent = '记墨中…';
    saveIndicator.classList.add('is-saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNow, 220);
  }

  // =========================================================================
  // DATA HELPERS
  // =========================================================================

  function getActiveVolume() {
    let vol = store.volumes.find((v) => v.id === store.activeVolumeId);
    if (!vol) {
      vol = store.volumes[0];
      store.activeVolumeId = vol.id;
    }
    return vol;
  }

  function getActiveChapter(vol = getActiveVolume()) {
    if (!vol.chapters.length) {
      store.activeChapterId = null;
      return null;
    }
    let ch = vol.chapters.find((c) => c.id === store.activeChapterId);
    if (!ch) {
      ch = vol.chapters[0];
      store.activeChapterId = ch.id;
    }
    return ch;
  }

  function getBookEntries() {
    const list = [];
    store.volumes.forEach((vol, vIdx) => {
      if (vol.chapters.length > 0) {
        vol.chapters.forEach((ch, cIdx) => {
          list.push({ vol, ch, vIdx, cIdx });
        });
      } else {
        // Keep empty volumes navigable so "下一页" can flow across every volume
        list.push({ vol, ch: null, vIdx, cIdx: -1 });
      }
    });
    return list;
  }

  function getCurrentEntryIndex(entries = getBookEntries()) {
    const activeChId = store.activeChapterId || null;
    let idx = entries.findIndex(
      (x) => x.vol.id === store.activeVolumeId && (x.ch ? x.ch.id : null) === activeChId
    );
    if (idx < 0) {
      idx = entries.findIndex((x) => x.vol.id === store.activeVolumeId);
    }
    return Math.max(0, idx);
  }

  function countWords(text) {
    return (text || '').replace(/\s+/g, '').length;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // =========================================================================
  // STRICT PHYSICAL PAGINATION ENGINE (Zero Scrollbar on Writing Paper)
  // =========================================================================

  let restingBodyMetrics = null;

  function syncMirrorMetrics({ useRestingHeight = true } = {}) {
    const cs = window.getComputedStyle(chapterBodyInput);
    const liveW = chapterBodyInput.clientWidth;
    const liveH = chapterBodyInput.clientHeight;
    const kbOpen = document.documentElement.dataset.keyboard === 'open';

    if (!kbOpen && liveW > 0 && liveH > 0) {
      restingBodyMetrics = { width: liveW, height: liveH };
    }

    const width = liveW > 0 ? liveW : restingBodyMetrics ? restingBodyMetrics.width : 0;
    const height =
      kbOpen && useRestingHeight && restingBodyMetrics && restingBodyMetrics.height > 0
        ? restingBodyMetrics.height
        : liveH > 0
          ? liveH
          : restingBodyMetrics
            ? restingBodyMetrics.height
            : 0;

    if (width <= 0 || height <= 0) return null;

    paginationMirror.style.width = `${width}px`;
    paginationMirror.style.fontFamily = cs.fontFamily;
    paginationMirror.style.fontSize = cs.fontSize;
    paginationMirror.style.fontWeight = cs.fontWeight;
    paginationMirror.style.lineHeight = cs.lineHeight;
    paginationMirror.style.letterSpacing = cs.letterSpacing;

    // Reserve a tiny 2px safety cushion so the textarea never overflows or clips descenders
    return { width, maxHeight: Math.max(40, height - 2) };
  }

  function measureTextHeight(str) {
    // Trailing newline needs a zero-width space so mirror measures the empty new line accurately
    paginationMirror.textContent = str.endsWith('\n') ? `${str}\u200b` : str;
    return paginationMirror.scrollHeight;
  }

  function refineBreakIndex(fullText, start, end) {
    if (end >= fullText.length || end <= start + 12) return end;
    // Avoid leaving a dangling opening quote at end of page or pulling lone punctuation onto next page
    const nextChar = fullText[end];
    if (/[，。、；：！？）》」』】,.!?;:]/.test(nextChar)) {
      let back = end - 1;
      let steps = 0;
      while (back > start + 8 && steps < 4 && /[，。、；：！？）》」』】]/.test(fullText[back])) {
        back--;
        steps++;
      }
      if (back > start + 8) return back;
    }
    return end;
  }

  function paginateText(fullText) {
    const text = fullText || '';
    if (!text.length) {
      return [{ start: 0, end: 0, text: '' }];
    }

    const metrics = syncMirrorMetrics();
    if (!metrics) {
      return [{ start: 0, end: text.length, text }];
    }

    const { maxHeight } = metrics;
    const pages = [];
    let pos = 0;

    while (pos < text.length) {
      const remaining = text.slice(pos);
      if (measureTextHeight(remaining) <= maxHeight) {
        pages.push({ start: pos, end: text.length, text: remaining });
        break;
      }

      // Binary search for the maximum prefix starting at `pos` that fits inside `maxHeight`
      let lo = pos + 1;
      let hi = text.length;
      let best = pos + 1;

      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (measureTextHeight(text.slice(pos, mid)) <= maxHeight) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      let end = refineBreakIndex(text, pos, best);
      if (end <= pos) end = pos + 1;

      pages.push({ start: pos, end, text: text.slice(pos, end) });
      pos = end;
    }

    return pages.length ? pages : [{ start: 0, end: 0, text: '' }];
  }

  function recomputeCurrentPages(keepSubPage = true) {
    const ch = getActiveChapter();
    currentPages = paginateText(ch ? ch.body : '');
    if (!keepSubPage) {
      activeSubPage = 0;
    } else if (activeSubPage >= currentPages.length) {
      activeSubPage = Math.max(0, currentPages.length - 1);
    }
    return currentPages;
  }

  // =========================================================================
  // COVER IMAGE GRACEFUL FALLBACK
  // =========================================================================

  function initCoverFallback() {
    const showFallback = () => coverFront.classList.add('is-fallback');
    const hideFallback = () => coverFront.classList.remove('is-fallback');

    coverImage.addEventListener('error', showFallback);
    coverImage.addEventListener('load', () => {
      if (coverImage.naturalWidth === 0) showFallback();
      else hideFallback();
    });

    if (coverImage.complete) {
      if (coverImage.naturalWidth === 0) showFallback();
      else hideFallback();
    }
  }

  // =========================================================================
  // RENDER UI (Split left/right so 3D flip never flashes prematurely!)
  // =========================================================================

  function renderLeftPage() {
    const vol = getActiveVolume();
    const vIdx = store.volumes.indexOf(vol);
    const ch = getActiveChapter(vol);

    volIndexEl.textContent = `卷${toChineseNum(vIdx + 1)}`;
    volNameEl.textContent = vol.name;
    btnDeleteVol.hidden = store.volumes.length <= 1;

    volBarEl.innerHTML = '';
    store.volumes.forEach((v) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vol-tab';
      btn.role = 'tab';
      btn.textContent = `《${v.name}》`;
      btn.setAttribute('aria-selected', String(v.id === vol.id));
      btn.addEventListener('click', () => {
        if (v.id === store.activeVolumeId) return;
        const targetIdx = store.volumes.indexOf(v);
        const dir = targetIdx > vIdx ? 'next' : 'prev';
        const nextChId = v.chapters.length ? v.chapters[0].id : null;
        flipToState(dir, () => {
          store.activeVolumeId = v.id;
          store.activeChapterId = nextChId;
          activeSubPage = 0;
          persistNow();
        });
      });
      volBarEl.appendChild(btn);
    });

    chapterListEl.innerHTML = '';
    if (!vol.chapters.length) {
      const emptyLi = document.createElement('li');
      emptyLi.className = 'chapter-empty';
      emptyLi.textContent = '此卷尚空，点上方「+ 记新篇」即可提笔。';
      chapterListEl.appendChild(emptyLi);
    } else {
      vol.chapters.forEach((item, idx) => {
        const li = document.createElement('li');
        li.className = 'chapter-item' + (ch && item.id === ch.id ? ' is-active' : '');

        const selectBtn = document.createElement('button');
        selectBtn.type = 'button';
        selectBtn.className = 'chapter-btn';
        selectBtn.innerHTML =
          `<span class="chapter-num">${toChineseNum(idx + 1, true)}</span>` +
          `<span class="chapter-title-text">${escapeHtml(item.title.trim() || '无题')}</span>`;
        selectBtn.addEventListener('click', () => {
          const currentIdx = ch ? vol.chapters.indexOf(ch) : -1;
          const isSame = ch && item.id === ch.id;
          if (isSame) {
            if (isMobileLayout() && mobilePane === 'toc') {
              flipMobilePane('writing', 'next');
            }
            return;
          }
          const dir = idx >= currentIdx ? 'next' : 'prev';
          flipToState(
            dir,
            () => {
              store.activeChapterId = item.id;
              activeSubPage = 0;
              if (isMobileLayout()) {
                mobilePane = 'writing';
                stage.dataset.mobilePane = mobilePane;
              }
              persistNow();
            },
            { targetPane: 'writing' }
          );
        });

        const actions = document.createElement('div');
        actions.className = 'chapter-item-actions';

        const renameBtn = document.createElement('button');
        renameBtn.type = 'button';
        renameBtn.className = 'micro-btn';
        renameBtn.textContent = '改';
        renameBtn.title = '重命名此篇';
        renameBtn.setAttribute('aria-label', `重命名${item.title || '无题'}`);
        renameBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          handleRenameChapter(vol, item);
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'micro-btn micro-btn-danger';
        delBtn.textContent = '删';
        delBtn.title = '删去此篇';
        delBtn.setAttribute('aria-label', `删去${item.title || '无题'}`);
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          handleDeleteChapter(vol, item);
        });

        actions.appendChild(renameBtn);
        actions.appendChild(delBtn);

        li.appendChild(selectBtn);
        li.appendChild(actions);
        chapterListEl.appendChild(li);
      });
    }

    if (ch) {
      if (marginaliaInput.value !== (ch.marginalia || '')) {
        marginaliaInput.value = ch.marginalia || '';
      }
    } else {
      marginaliaInput.value = '';
    }
  }

  function renderRightPage({ preserveSelection = false } = {}) {
    const vol = getActiveVolume();
    const vIdx = store.volumes.indexOf(vol);
    const ch = getActiveChapter(vol);

    recomputeCurrentPages(true);
    const pageObj = currentPages[activeSubPage] || { start: 0, end: 0, text: '' };
    const totalSubPages = currentPages.length;

    writingVolTag.textContent = `卷${toChineseNum(vIdx + 1)} · ${vol.name}`;

    if (ch) {
      const cIdx = vol.chapters.indexOf(ch);
      writingPageNum.textContent = `第${toChineseNum(cIdx + 1)}篇`;
      if (chapterTitleInput.value !== ch.title) chapterTitleInput.value = ch.title;

      if (!preserveSelection && chapterBodyInput.value !== pageObj.text) {
        chapterBodyInput.value = pageObj.text;
      }

      wordCountEl.textContent = `${countWords(ch.body)} 字`;
      footerPageFolio.textContent =
        totalSubPages > 1
          ? `第${toChineseNum(vIdx + 1)}卷 · 页${toChineseNum(activeSubPage + 1)} / ${toChineseNum(totalSubPages)}`
          : `第${toChineseNum(vIdx + 1)}卷 · 页一`;
    } else {
      writingPageNum.textContent = '空卷';
      chapterTitleInput.value = '';
      if (!preserveSelection) chapterBodyInput.value = '';
      wordCountEl.textContent = '0 字';
      footerPageFolio.textContent = `第${toChineseNum(vIdx + 1)}卷 · 页一`;
    }
  }

  function renderAll() {
    renderLeftPage();
    renderRightPage();
    updateControlBar();
  }

  function updateControlBar() {
    const entries = getBookEntries();
    const curIdx = getCurrentEntryIndex(entries);
    const isFirstEntry = curIdx <= 0;
    const isLastEntry = curIdx >= entries.length - 1;
    const hasPrevSubPage = activeSubPage > 0;
    const hasNextSubPage = activeSubPage < currentPages.length - 1;

    if (isMobileLayout()) {
      // Mobile single-page linear reading order:
      // [Vol 1 TOC] <-> [Vol 1 Ch 1 P1] <-> ... <-> [Last Vol Last Ch Last Page]
      const canPrev =
        mobilePane === 'toc'
          ? !isFirstEntry
          : hasPrevSubPage || !isFirstEntry || true;
      // On writing pane: even on Vol 1 Ch 1 P1, Prev can still flip back to TOC;
      // on TOC of Vol 1, Prev is dimmed (nothing before TOC).
      // Wait: if user is on Vol 1 Ch 1 P1, let's check both Prev->TOC and Next->next chapter/vol!
      const canNext =
        mobilePane === 'toc'
          ? true
          : hasNextSubPage || !isLastEntry;

      btnPrev.disabled = !canPrev;
      btnNext.disabled = !canNext;
      btnToc.textContent = mobilePane === 'toc' ? '正文' : '卷目·眉批';
      btnToc.classList.toggle('is-active', mobilePane === 'toc');
    } else {
      btnPrev.disabled = !hasPrevSubPage && isFirstEntry;
      btnNext.disabled = !hasNextSubPage && isLastEntry;
      btnToc.textContent = '卷目';
      btnToc.classList.remove('is-active');
    }
  }

  // =========================================================================
  // 3D BOOK OPEN / CLOSE TRANSITIONS
  // =========================================================================

  function openBook() {
    if (bookState !== 'closed') return;
    clearTimeout(stateTimer);
    bookState = 'opening';
    stage.dataset.state = 'opening';
    stage.dataset.mobilePane = mobilePane;
    bookShell.classList.remove('is-hovering');
    resetTilt();
    bookSpread.setAttribute('aria-hidden', 'false');
    updateControlBar();

    const duration = prefersReducedMotion() ? 320 : isMobileLayout() ? 840 : 900;
    stateTimer = setTimeout(() => {
      if (bookState === 'opening') {
        bookState = 'open';
        stage.dataset.state = 'open';
        // Re-measure strict pagination once open book layout settles at full size
        renderRightPage();
        updateControlBar();
      }
    }, duration);
  }

  function closeBook() {
    if (bookState !== 'open' || isFlipping) return;
    clearTimeout(stateTimer);
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    bookState = 'closing';
    stage.dataset.state = 'closing';

    const duration = prefersReducedMotion() ? 320 : isMobileLayout() ? 840 : 900;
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

  // =========================================================================
  // 3D DOUBLE-SIDED PAGE FLIP (440–460ms, Sweeping Shadow, Zero Mirroring)
  // =========================================================================

  function buildPageSnapshotHtml(vol, ch, kind, subPageIdx = 0) {
    const vIdx = Math.max(0, store.volumes.indexOf(vol));
    const volTag = `卷${toChineseNum(vIdx + 1)} · ${escapeHtml(vol.name)}`;

    if (kind === 'toc') {
      const items = vol.chapters
        .slice(0, 6)
        .map((c, i) => `${toChineseNum(i + 1, true)}　${escapeHtml(c.title.trim() || '无题')}`)
        .join('\n');
      const margin = ch && ch.marginalia ? escapeHtml(ch.marginalia) : '一念起灭，落笔于此……';
      return `
        <div class="flip-preview-meta">${volTag}</div>
        <h3 class="flip-preview-title">卷目 · 篇次</h3>
        <div class="flip-preview-body">${items || '此卷尚空'}</div>
        <div class="flip-preview-marginalia">心法：${margin}</div>
      `;
    }

    const pages = paginateText(ch ? ch.body : '');
    const safeIdx = Math.min(Math.max(0, subPageIdx), pages.length - 1);
    const pageText = pages[safeIdx] ? pages[safeIdx].text : '';
    const title = ch ? escapeHtml(ch.title.trim() || '无题') : '空卷';
    const folio =
      pages.length > 1
        ? ` · 页${toChineseNum(safeIdx + 1)} / ${toChineseNum(pages.length)}`
        : '';

    return `
      <div class="flip-preview-meta">${volTag}${folio}</div>
      <h3 class="flip-preview-title">${title}</h3>
      <div class="flip-preview-body">${escapeHtml(pageText || '提笔落墨，记一段江湖冷暖……')}</div>
    `;
  }

  function flipToState(direction, mutateState, options = {}) {
    if (isFlipping) return;
    isFlipping = true;

    const mobile = isMobileLayout();
    const oldVol = getActiveVolume();
    const oldCh = getActiveChapter(oldVol);
    const oldSubPage = activeSubPage;
    const oldPane = mobilePane;

    // Capture OLD page snapshots BEFORE mutating state
    const oldRightSnap = buildPageSnapshotHtml(oldVol, oldCh, 'writing', oldSubPage);
    const oldLeftSnap = buildPageSnapshotHtml(oldVol, oldCh, 'toc', oldSubPage);
    const oldMobileSnap = buildPageSnapshotHtml(oldVol, oldCh, oldPane, oldSubPage);

    // Apply state mutation
    mutateState();

    const newVol = getActiveVolume();
    const newCh = getActiveChapter(newVol);
    const newSubPage = activeSubPage;
    const newPane = options.targetPane || mobilePane;

    const newRightSnap = buildPageSnapshotHtml(newVol, newCh, 'writing', newSubPage);
    const newLeftSnap = buildPageSnapshotHtml(newVol, newCh, 'toc', newSubPage);
    const newMobileSnap = buildPageSnapshotHtml(newVol, newCh, newPane, newSubPage);

    if (mobile) {
      if (direction === 'next') {
        // Old page lifts away from 0deg -> -168deg; new page sits ready underneath immediately
        flipFrontContent.innerHTML = oldMobileSnap;
        flipBackContent.innerHTML = newMobileSnap;
        renderAll();
      } else {
        // New page sweeps in from -155deg -> 0deg over the old page; commit DOM right on landing
        flipFrontContent.innerHTML = newMobileSnap;
        flipBackContent.innerHTML = oldMobileSnap;
      }
    } else {
      if (direction === 'next') {
        // Right side updates immediately underneath the lifting leaf; left side waits until leaf lands at -180deg
        flipFrontContent.innerHTML = oldRightSnap;
        flipBackContent.innerHTML = newLeftSnap;
        renderRightPage();
        updateControlBar();
      } else {
        // Left side updates immediately underneath the lifting leaf; right side waits until leaf lands at 0deg
        flipBackContent.innerHTML = oldLeftSnap;
        flipFrontContent.innerHTML = newRightSnap;
        renderLeftPage();
        updateControlBar();
      }
    }

    const animClass = direction === 'next' ? 'anim-next' : 'anim-prev';
    flipLeaf.classList.remove('anim-next', 'anim-prev', 'is-visible');
    flipCastShadow.classList.remove('anim-next', 'anim-prev', 'is-visible');
    void flipLeaf.offsetWidth;

    flipLeaf.classList.add('is-visible', animClass);
    flipCastShadow.classList.add('is-visible', animClass);

    let settled = false;
    const finishFlip = () => {
      if (settled) return;
      settled = true;
      flipLeaf.classList.remove('anim-next', 'anim-prev', 'is-visible');
      flipCastShadow.classList.remove('anim-next', 'anim-prev', 'is-visible');
      renderAll();
      isFlipping = false;
      if (typeof options.onComplete === 'function') {
        options.onComplete();
      }
    };

    const anims = flipLeaf.getAnimations();
    if (anims.length === 0) {
      finishFlip();
      return;
    }

    // Safety fallback timer in case animation is interrupted
    const fallbackTimer = setTimeout(finishFlip, 650);
    Promise.allSettled(anims.map((a) => a.finished)).then(() => {
      clearTimeout(fallbackTimer);
      finishFlip();
    });
  }

  function flipMobilePane(targetPane, dir) {
    if (!isMobileLayout() || mobilePane === targetPane) return;
    flipToState(
      dir,
      () => {
        mobilePane = targetPane;
        stage.dataset.mobilePane = mobilePane;
      },
      { targetPane }
    );
  }

  // =========================================================================
  // PHYSICAL PAGE-BY-PAGE NAVIGATION (Sub-pages -> Adjacent Chapters)
  // =========================================================================

  function goPrevPage() {
    if (bookState !== 'open' || isFlipping) return;

    // 1. Inside a multi-page chapter: flip to previous sub-page first
    if (activeSubPage > 0 && (!isMobileLayout() || mobilePane === 'writing')) {
      flipToState(
        'prev',
        () => {
          activeSubPage -= 1;
        },
        { targetPane: 'writing' }
      );
      return;
    }

    const entries = getBookEntries();
    const curIdx = getCurrentEntryIndex(entries);

    // 2. If there is a previous chapter / previous volume, flow smoothly to its last page!
    if (curIdx > 0) {
      const prev = entries[curIdx - 1];
      const prevPages = paginateText(prev.ch ? prev.ch.body : '');
      flipToState(
        'prev',
        () => {
          store.activeVolumeId = prev.vol.id;
          store.activeChapterId = prev.ch ? prev.ch.id : null;
          activeSubPage = Math.max(0, prevPages.length - 1);
          if (isMobileLayout()) {
            mobilePane = 'writing';
            stage.dataset.mobilePane = mobilePane;
          }
          persistNow();
        },
        { targetPane: 'writing' }
      );
      return;
    }

    // 3. On mobile Vol 1 Ch 1 Page 1: flipping backward reveals the front TOC/marginalia page
    if (isMobileLayout() && mobilePane === 'writing') {
      flipMobilePane('toc', 'prev');
    }
  }

  function goNextPage() {
    if (bookState !== 'open' || isFlipping) return;

    // 1. On mobile TOC pane: flip forward into the writing page
    if (isMobileLayout() && mobilePane === 'toc') {
      flipMobilePane('writing', 'next');
      return;
    }

    // 2. Inside a multi-page chapter: flip to next sub-page first
    if (activeSubPage < currentPages.length - 1) {
      flipToState(
        'next',
        () => {
          activeSubPage += 1;
        },
        { targetPane: 'writing' }
      );
      return;
    }

    // 3. Otherwise advance seamlessly to the first page of the next chapter (or next volume)
    const entries = getBookEntries();
    const curIdx = getCurrentEntryIndex(entries);

    if (curIdx >= 0 && curIdx < entries.length - 1) {
      const next = entries[curIdx + 1];
      flipToState(
        'next',
        () => {
          store.activeVolumeId = next.vol.id;
          store.activeChapterId = next.ch ? next.ch.id : null;
          activeSubPage = 0;
          if (isMobileLayout()) {
            mobilePane = 'writing';
            stage.dataset.mobilePane = mobilePane;
          }
          persistNow();
        },
        { targetPane: 'writing' }
      );
    }
  }

  // =========================================================================
  // REAL-TIME EDITING WITH STRICT AUTO-PAGINATION (ZERO SCROLLBAR)
  // =========================================================================

  function ensureEditableChapter() {
    const vol = getActiveVolume();
    let ch = getActiveChapter(vol);
    if (!ch) {
      ch = {
        id: uid('ch'),
        title: '',
        body: '',
        marginalia: '',
        updatedAt: Date.now()
      };
      vol.chapters.push(ch);
      store.activeChapterId = ch.id;
      activeSubPage = 0;
      renderLeftPage();
    }
    return ch;
  }

  chapterTitleInput.addEventListener('input', () => {
    const ch = ensureEditableChapter();
    ch.title = chapterTitleInput.value;
    ch.updatedAt = Date.now();
    const activeText = chapterListEl.querySelector('.chapter-item.is-active .chapter-title-text');
    if (activeText) {
      activeText.textContent = ch.title.trim() || '无题';
    }
    schedulePersist();
  });

  // IME-safe Enter on title jumps smoothly to writing body
  chapterTitleInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      if (event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      chapterBodyInput.focus();
    }
  });

  function syncBodyEdit({ allowPageFlip = true } = {}) {
    const ch = ensureEditableChapter();
    const curPage = currentPages[activeSubPage] || { start: 0, end: ch.body.length, text: '' };
    const newPageText = chapterBodyInput.value;
    const localCaret = chapterBodyInput.selectionStart ?? newPageText.length;

    // Splice edited page text back into full chapter text
    const before = ch.body.slice(0, curPage.start);
    const after = ch.body.slice(curPage.end);
    ch.body = before + newPageText + after;
    ch.updatedAt = Date.now();

    const absCaret = before.length + localCaret;
    wordCountEl.textContent = `${countWords(ch.body)} 字`;
    schedulePersist();

    // During active IME composition, don't slice/move the textarea text until the candidate commits
    if (bodyImeComposing) return;

    const newPages = paginateText(ch.body);
    const totalPagesChanged = newPages.length !== currentPages.length;
    const kbOpen = document.documentElement.dataset.keyboard === 'open';
    const metrics = syncMirrorMetrics({ useRestingHeight: true });
    const didOverflowCurrentPage = kbOpen
      ? !!metrics && measureTextHeight(newPageText) > metrics.maxHeight
      : chapterBodyInput.scrollHeight > chapterBodyInput.clientHeight + 1;

    // Locate which page now holds the caret
    let targetPageIdx = newPages.length - 1;
    for (let i = 0; i < newPages.length; i++) {
      const p = newPages[i];
      if (absCaret <= p.end) {
        // Prefer next page only if caret moved past current page's end
        if (absCaret === p.end && i < newPages.length - 1 && i < activeSubPage) {
          continue;
        }
        targetPageIdx = i;
        break;
      }
    }

    currentPages = newPages;

    if (targetPageIdx !== activeSubPage && allowPageFlip && !isFlipping) {
      const dir = targetPageIdx > activeSubPage ? 'next' : 'prev';
      const destPage = newPages[targetPageIdx];
      const nextCaret = Math.max(0, Math.min(destPage.text.length, absCaret - destPage.start));

      flipToState(
        dir,
        () => {
          activeSubPage = targetPageIdx;
        },
        {
          targetPane: 'writing',
          onComplete: () => {
            chapterBodyInput.focus();
            chapterBodyInput.setSelectionRange(nextCaret, nextCaret);
          }
        }
      );
      return;
    }

    if (didOverflowCurrentPage || totalPagesChanged) {
      activeSubPage = Math.min(targetPageIdx, newPages.length - 1);
      const destPage = newPages[activeSubPage];
      const nextCaret = Math.max(0, Math.min(destPage.text.length, absCaret - destPage.start));
      chapterBodyInput.value = destPage.text;
      chapterBodyInput.setSelectionRange(nextCaret, nextCaret);
    } else {
      // Update slice boundaries smoothly without touching textarea selection
      const delta = newPageText.length - (curPage.end - curPage.start);
      if (delta !== 0) {
        currentPages[activeSubPage] = {
          start: curPage.start,
          end: curPage.end + delta,
          text: newPageText
        };
        for (let i = activeSubPage + 1; i < currentPages.length; i++) {
          currentPages[i].start += delta;
          currentPages[i].end += delta;
        }
      }
    }

    // Refresh footer folio and prev/next button states
    const vol = getActiveVolume();
    const vIdx = store.volumes.indexOf(vol);
    footerPageFolio.textContent =
      currentPages.length > 1
        ? `第${toChineseNum(vIdx + 1)}卷 · 页${toChineseNum(activeSubPage + 1)} / ${toChineseNum(currentPages.length)}`
        : `第${toChineseNum(vIdx + 1)}卷 · 页一`;
    updateControlBar();
  }

  chapterBodyInput.addEventListener('compositionstart', () => {
    bodyImeComposing = true;
  });

  chapterBodyInput.addEventListener('compositionend', () => {
    bodyImeComposing = false;
    syncBodyEdit({ allowPageFlip: true });
  });

  chapterBodyInput.addEventListener('input', () => {
    syncBodyEdit({ allowPageFlip: true });
  });

  // Seamless Backspace at start of Page 2+ flips back to previous page
  chapterBodyInput.addEventListener('keydown', (event) => {
    if (
      event.key === 'Backspace' &&
      !bodyImeComposing &&
      !event.isComposing &&
      activeSubPage > 0 &&
      chapterBodyInput.selectionStart === 0 &&
      chapterBodyInput.selectionEnd === 0
    ) {
      event.preventDefault();
      flipToState(
        'prev',
        () => {
          activeSubPage -= 1;
        },
        {
          targetPane: 'writing',
          onComplete: () => {
            chapterBodyInput.focus();
            const len = chapterBodyInput.value.length;
            chapterBodyInput.setSelectionRange(len, len);
          }
        }
      );
    }
  });

  marginaliaInput.addEventListener('input', () => {
    const ch = ensureEditableChapter();
    ch.marginalia = marginaliaInput.value;
    ch.updatedAt = Date.now();
    schedulePersist();
  });

  // =========================================================================
  // NATIVE DIALOGS WITH ROCK-SOLID CHINESE IME SUBMISSION FIX
  // =========================================================================

  function setupDialogLightDismissFallback() {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, dialog)) dialog.close();
      });
    });
  }

  // Explicit IME composition state machine for #dialogTextInput
  let dialogImeComposing = false;
  let pendingDialogSubmittedValue = null;

  dialogTextInput.addEventListener('compositionstart', () => {
    dialogImeComposing = true;
    dialogErrorHint.textContent = '';
  });

  dialogTextInput.addEventListener('compositionend', () => {
    dialogImeComposing = false;
  });

  dialogTextInput.addEventListener('input', () => {
    dialogErrorHint.textContent = '';
  });

  function commitInputDialog() {
    const finalize = () => {
      const val = dialogTextInput.value.trim();
      const allowEmpty = inputDialog.dataset.allowEmpty === 'true';
      if (!val && !allowEmpty) {
        dialogErrorHint.textContent = '请先落下一二字名号。';
        dialogTextInput.focus();
        return;
      }
      pendingDialogSubmittedValue = val;
      // Close on next macrotask so an Enter keyup/keypress never re-activates the invoker button
      setTimeout(() => {
        if (inputDialog.open) {
          inputDialog.close('confirm');
        }
      }, 0);
    };

    if (dialogImeComposing) {
      // Blur commits active Chinese IME candidate text into input.value before reading
      dialogTextInput.blur();
      setTimeout(finalize, 24);
    } else {
      finalize();
    }
  }

  dialogTextInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;

    // Strategy 1 (IME-safe): ignore Enter while composing or Safari's out-of-order keyCode 229
    if (dialogImeComposing || event.isComposing || event.keyCode === 229) {
      return;
    }

    // Confirmed Enter outside IME: prevent native implicit form submit and commit cleanly
    event.preventDefault();
    event.stopPropagation();
    commitInputDialog();
  });

  btnCancelInputDialog.addEventListener('click', () => {
    pendingDialogSubmittedValue = null;
    inputDialog.close('cancel');
  });

  btnCancelConfirmDialog.addEventListener('click', () => {
    confirmDialog.close('cancel');
  });

  // Intercept form submit (e.g. clicking "落定" button) cleanly
  inputDialogForm.addEventListener('submit', (event) => {
    event.preventDefault();
    commitInputDialog();
  });

  function openInputModal({ title, desc, placeholder, initialValue = '', allowEmpty = false }) {
    return new Promise((resolve) => {
      if (inputDialog.open) {
        inputDialog.close('cancel');
      }
      dialogImeComposing = false;
      pendingDialogSubmittedValue = null;
      dialogErrorHint.textContent = '';
      inputDialog.dataset.allowEmpty = String(allowEmpty);
      inputDialogTitle.textContent = title;
      inputDialogDesc.textContent = desc;
      dialogTextInput.placeholder = placeholder;
      dialogTextInput.value = initialValue;

      const onClose = () => {
        const result = inputDialog.returnValue;
        inputDialog.returnValue = '';
        inputDialog.removeEventListener('close', onClose);
        if (result === 'confirm') {
          const val =
            pendingDialogSubmittedValue !== null
              ? pendingDialogSubmittedValue
              : dialogTextInput.value.trim();
          pendingDialogSubmittedValue = null;
          resolve(val);
        } else {
          pendingDialogSubmittedValue = null;
          resolve(null);
        }
      };

      inputDialog.addEventListener('close', onClose);
      inputDialog.showModal();
      dialogTextInput.focus();
      if (initialValue) dialogTextInput.select();
    });
  }

  const btnConfirmConfirmDialog = document.getElementById('btnConfirmConfirmDialog');

  function openConfirmModal({ title, desc, confirmText = '抹去', cancelText = '留存' }) {
    return new Promise((resolve) => {
      confirmDialogTitle.textContent = title;
      confirmDialogDesc.textContent = desc;
      btnConfirmConfirmDialog.textContent = confirmText;
      btnCancelConfirmDialog.textContent = cancelText;

      const onClose = () => {
        const result = confirmDialog.returnValue;
        confirmDialog.returnValue = '';
        confirmDialog.removeEventListener('close', onClose);
        resolve(result === 'confirm');
      };

      confirmDialog.addEventListener('close', onClose);
      confirmDialog.showModal();
    });
  }

  function openTocOverviewDialog() {
    tocOverviewList.innerHTML = '';
    store.volumes.forEach((v, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'toc-vol-card' + (v.id === store.activeVolumeId ? ' is-current' : '');
      card.innerHTML =
        `<span class="toc-vol-card-name">卷${toChineseNum(idx + 1)} · 《${escapeHtml(v.name)}》</span>` +
        `<span class="toc-vol-card-meta">${v.chapters.length} 篇</span>`;
      card.addEventListener('click', () => {
        tocDialog.close();
        if (v.id === store.activeVolumeId) return;
        const curIdx = store.volumes.findIndex((x) => x.id === store.activeVolumeId);
        const dir = idx > curIdx ? 'next' : 'prev';
        flipToState(dir, () => {
          store.activeVolumeId = v.id;
          store.activeChapterId = v.chapters.length ? v.chapters[0].id : null;
          activeSubPage = 0;
          persistNow();
        });
      });
      tocOverviewList.appendChild(card);
    });
    tocDialog.showModal();
  }

  // =========================================================================
  // MINIMAL LOCAL BACKUP & RESTORE ("藏卷")
  // =========================================================================

  function dateStamp() {
    // e.g. 2026-11-26_1430 — date + time so phone/PC backups never overwrite each other
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
  }

  function formatBackupTime(iso) {
    if (!iso) return '未注明';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '未注明';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function countChapters(data) {
    return data.volumes.reduce((sum, v) => sum + v.chapters.length, 0);
  }

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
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

  function exportBookJson() {
    persistNow();
    const payload = {
      book: '武林风云录',
      author: '匪刺',
      version: 1,
      exportedAt: new Date().toISOString(),
      ...store
    };
    const filename = `武林风云录_${dateStamp()}.json`;
    triggerDownload(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    setBackupStatus(`已导出备份：${filename}`);
  }

  function exportBookMarkdown() {
    persistNow();
    const lines = ['# 《武林风云录》', '', '> 武林第一 · 匪刺', ''];
    store.volumes.forEach((v, vIdx) => {
      lines.push(`## 卷${toChineseNum(vIdx + 1)} · 《${v.name}》`, '');
      if (!v.chapters.length) {
        lines.push('_此卷尚空_', '');
        return;
      }
      v.chapters.forEach((c, cIdx) => {
        lines.push(`### ${toChineseNum(cIdx + 1, true)} · ${c.title.trim() || '无题'}`, '');
        if (c.body && c.body.trim()) {
          lines.push(c.body.trim(), '');
        }
        if (c.marginalia && c.marginalia.trim()) {
          lines.push(`> **心法 · 眉批**：${c.marginalia.trim()}`, '');
        }
      });
    });
    const filename = `武林风云录_${dateStamp()}.md`;
    triggerDownload(filename, lines.join('\n'), 'text/markdown;charset=utf-8');
    setBackupStatus(`已导出书稿：${filename}`);
  }

  function handleImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      let parsed;
      let restored;
      try {
        parsed = JSON.parse(String(reader.result || ''));
        restored = sanitizeStore(parsed);
      } catch {
        setBackupStatus('文件解析失败，请确认选择的是有效的 .json 备份文件。', true);
        return;
      }
      if (!restored) {
        setBackupStatus('文件格式不符，未能识别为《武林风云录》藏卷。', true);
        return;
      }

      // Preview first, overwrite only after explicit confirmation
      const ok = await openConfirmModal({
        title: '复原此藏卷？',
        desc:
          `备份内容：${restored.volumes.length} 卷 · ${countChapters(restored)} 篇\n` +
          `备份时间：${formatBackupTime(parsed.exportedAt)}\n` +
          `当前书册：${store.volumes.length} 卷 · ${countChapters(store)} 篇（将被覆盖）`,
        confirmText: '覆盖复原',
        cancelText: '暂不'
      });
      if (!ok) {
        setBackupStatus('已取消复原，当前书册未改动。');
        return;
      }

      store = restored;
      activeSubPage = 0;
      persistNow();
      renderAll();
      setBackupStatus(`藏卷已复原：共 ${store.volumes.length} 卷 ${countChapters(store)} 篇。`);
    };
    reader.onerror = () => {
      setBackupStatus('读取文件失败，请重试。', true);
    };
    reader.readAsText(file, 'utf-8');
  }

  btnBackup.addEventListener('click', () => {
    if (bookState !== 'open') return;
    setBackupStatus('');
    backupDialog.showModal();
  });

  btnCloseBackupDialog.addEventListener('click', () => backupDialog.close());
  btnExportJson.addEventListener('click', exportBookJson);
  btnExportMd.addEventListener('click', exportBookMarkdown);
  btnImportJson.addEventListener('click', () => {
    importFileInput.value = '';
    importFileInput.click();
  });
  importFileInput.addEventListener('change', () => {
    const file = importFileInput.files && importFileInput.files[0];
    if (file) handleImportFile(file);
  });

  // =========================================================================
  // CRUD ACTIONS (Volumes & Chapters)
  // =========================================================================

  async function handleAddVolume() {
    const name = await openInputModal({
      title: '添新卷',
      desc: '取一二雅字，立新卷之名。',
      placeholder: '如：听雨、问道、归鞘'
    });
    if (!name) return;

    const newVol = {
      id: uid('vol'),
      name,
      chapters: []
    };

    flipToState('next', () => {
      store.volumes.push(newVol);
      store.activeVolumeId = newVol.id;
      store.activeChapterId = null;
      activeSubPage = 0;
      persistNow();
    });
  }

  async function handleRenameVolume() {
    const vol = getActiveVolume();
    const name = await openInputModal({
      title: '改卷名',
      desc: `为《${vol.name}》另题卷名。`,
      placeholder: '输入新卷名',
      initialValue: vol.name
    });
    if (!name || name === vol.name) return;
    vol.name = name;
    persistNow();
    renderAll();
  }

  async function handleDeleteVolume() {
    if (store.volumes.length <= 1) return;
    const vol = getActiveVolume();
    const ok = await openConfirmModal({
      title: `删去《${vol.name}》`,
      desc: `此卷内共 ${vol.chapters.length} 篇，删去后墨迹不复存，是否执意抹去？`
    });
    if (!ok) return;

    const idx = store.volumes.indexOf(vol);
    store.volumes.splice(idx, 1);
    const fallbackVol = store.volumes[Math.max(0, idx - 1)];
    store.activeVolumeId = fallbackVol.id;
    store.activeChapterId = fallbackVol.chapters.length ? fallbackVol.chapters[0].id : null;
    activeSubPage = 0;
    persistNow();
    renderAll();
  }

  function handleAddChapter() {
    const vol = getActiveVolume();
    const newCh = {
      id: uid('ch'),
      title: '',
      body: '',
      marginalia: '',
      updatedAt: Date.now()
    };

    flipToState(
      'next',
      () => {
        vol.chapters.push(newCh);
        store.activeChapterId = newCh.id;
        activeSubPage = 0;
        if (isMobileLayout()) {
          mobilePane = 'writing';
          stage.dataset.mobilePane = mobilePane;
        }
        persistNow();
      },
      {
        targetPane: 'writing',
        onComplete: () => {
          chapterTitleInput.focus();
        }
      }
    );
  }

  async function handleRenameChapter(vol, ch) {
    const title = await openInputModal({
      title: '改篇名',
      desc: '为此篇另拟标题。',
      placeholder: '输入篇名',
      initialValue: ch.title,
      allowEmpty: true
    });
    if (title === null) return;
    ch.title = title;
    ch.updatedAt = Date.now();
    persistNow();
    renderAll();
  }

  async function handleDeleteChapter(vol, ch) {
    const ok = await openConfirmModal({
      title: `删去「${ch.title.trim() || '无题'}」`,
      desc: '删去后墨迹不复存，是否执意抹去？'
    });
    if (!ok) return;

    const idx = vol.chapters.indexOf(ch);
    vol.chapters.splice(idx, 1);
    if (store.activeChapterId === ch.id) {
      const next = vol.chapters[Math.min(idx, vol.chapters.length - 1)] || null;
      store.activeChapterId = next ? next.id : null;
      activeSubPage = 0;
    }
    persistNow();
    renderAll();
  }

  // =========================================================================
  // SUBTLE 3D TILT ON DESKTOP HOVER (Restrained ±5deg)
  // =========================================================================

  function resetTilt() {
    document.documentElement.style.setProperty('--tilt-x', '0deg');
    document.documentElement.style.setProperty('--tilt-y', '0deg');
    document.documentElement.style.setProperty('--sheen-x', '34%');
    document.documentElement.style.setProperty('--sheen-y', '26%');
  }

  function initCoverHoverTilt() {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    coverLeaf.addEventListener('pointerenter', () => {
      if (bookState === 'closed') bookShell.classList.add('is-hovering');
    });

    coverLeaf.addEventListener('pointermove', (e) => {
      if (bookState !== 'closed' || prefersReducedMotion()) return;
      const rect = coverLeaf.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      const tiltY = (nx * 10).toFixed(2);
      const tiltX = (-ny * 7).toFixed(2);

      document.documentElement.style.setProperty('--tilt-y', `${tiltY}deg`);
      document.documentElement.style.setProperty('--tilt-x', `${tiltX}deg`);
      document.documentElement.style.setProperty('--sheen-x', `${(nx + 0.5) * 100}%`);
      document.documentElement.style.setProperty('--sheen-y', `${(ny + 0.5) * 100}%`);
    });

    coverLeaf.addEventListener('pointerleave', () => {
      bookShell.classList.remove('is-hovering');
      resetTilt();
    });
  }

  // =========================================================================
  // MOBILE TOUCH SWIPE GESTURES (Open Cover + Turn Pages)
  // =========================================================================

  function initTouchGestures() {
    let startX = 0;
    let startY = 0;
    let tracking = false;

    bookScene.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        tracking = true;
      },
      { passive: true }
    );

    bookScene.addEventListener(
      'touchend',
      (e) => {
        if (!tracking || e.changedTouches.length !== 1) return;
        tracking = false;

        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;

        if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
        // Never flip pages by accident while the soft keyboard is up (user is typing)
        if (document.documentElement.dataset.keyboard === 'open') return;

        const sel = window.getSelection();
        if (sel && sel.toString().length > 0) return;

        if (bookState === 'closed') {
          if (dx < -52) openBook();
          return;
        }

        if (bookState === 'open' && !isFlipping) {
          if (dx < -52) goNextPage();
          else if (dx > 52) goPrevPage();
        }
      },
      { passive: true }
    );
  }

  // =========================================================================
  // EVENT WIRING & KEYBOARD SHORTCUTS
  // =========================================================================

  coverLeaf.addEventListener('click', () => {
    if (bookState === 'closed') openBook();
  });

  coverLeaf.addEventListener('keydown', (e) => {
    if (bookState === 'closed' && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openBook();
    }
  });

  btnPrev.addEventListener('click', goPrevPage);
  btnNext.addEventListener('click', goNextPage);
  btnClose.addEventListener('click', closeBook);

  btnToc.addEventListener('click', () => {
    if (bookState !== 'open') return;
    if (isMobileLayout()) {
      const target = mobilePane === 'toc' ? 'writing' : 'toc';
      flipMobilePane(target, target === 'toc' ? 'prev' : 'next');
    } else {
      openTocOverviewDialog();
    }
  });

  metaVolLink.addEventListener('click', () => {
    if (bookState !== 'open') return;
    if (isMobileLayout()) {
      flipMobilePane('toc', 'prev');
    } else {
      openTocOverviewDialog();
    }
  });

  btnAddVol.addEventListener('click', handleAddVolume);
  btnRenameVol.addEventListener('click', handleRenameVolume);
  btnDeleteVol.addEventListener('click', handleDeleteVolume);
  btnAddChapter.addEventListener('click', handleAddChapter);

  btnCloseTocDialog.addEventListener('click', () => tocDialog.close());
  btnTocAddVol.addEventListener('click', () => {
    tocDialog.close();
    handleAddVolume();
  });

  document.addEventListener('keydown', (e) => {
    const active = document.activeElement;
    const isTyping =
      active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.isContentEditable);

    if (document.querySelector('dialog[open]')) return;

    if (!isTyping) {
      if (e.key === 'h' || e.key === 'H') {
        const nextHidden = stage.dataset.uiHidden !== 'true';
        stage.dataset.uiHidden = String(nextHidden);
        return;
      }

      if (bookState === 'open') {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          goNextPage();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goPrevPage();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          closeBook();
        }
      }
    }
  });

  // =========================================================================
  // STABLE APP HEIGHT + SOFT-KEYBOARD TOP-ALIGNED AVOIDANCE (Android & iOS)
  // Detects BOTH resizes-visual (visualViewport.height < innerHeight) AND
  // resizes-content (innerHeight shrinks while editing). Releases center-lock,
  // anchors the book near the top with safe inset, adapts book height cleanly,
  // and keeps both the title and current caret line visibly inside the viewport.
  // =========================================================================

  let lastViewportW = window.innerWidth;
  let basePortraitHeight = window.innerHeight;
  let kbRaf = 0;

  function isTextField(el) {
    return !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type === 'text'));
  }

  function setAppHeight(force = false) {
    if (force || !isTextField(document.activeElement)) {
      if (window.innerHeight >= basePortraitHeight || force) {
        basePortraitHeight = window.innerHeight;
      }
      document.documentElement.style.setProperty('--app-h', `${basePortraitHeight}px`);
    }
  }

  function ensureCaretVisibleInTextarea(el) {
    if (!el || el.tagName !== 'TEXTAREA') return;
    const clientH = el.clientHeight;
    if (clientH <= 0 || el.scrollHeight <= clientH + 1) {
      el.scrollTop = 0;
      return;
    }

    if (el === chapterBodyInput && syncMirrorMetrics({ useRestingHeight: false })) {
      const lh = parseFloat(getComputedStyle(el).lineHeight) || 30;
      const caret = el.selectionStart ?? el.value.length;
      const caretBottom = measureTextHeight(el.value.slice(0, caret) || '\u200b');
      const caretTop = Math.max(0, caretBottom - lh);
      const pad = 12;

      if (caretBottom + pad > el.scrollTop + clientH) {
        el.scrollTop = caretBottom + pad - clientH;
      } else if (caretTop - pad < el.scrollTop) {
        el.scrollTop = Math.max(0, caretTop - pad);
      }
    }
  }

  function applyKeyboardLayout() {
    kbRaf = 0;
    const vv = window.visualViewport;
    const root = document.documentElement;
    const active = document.activeElement;
    const editing = isTextField(active);

    const vvHeight = vv ? vv.height : window.innerHeight;
    const vvTop = vv ? vv.offsetTop : 0;
    const effectiveH = Math.min(vvHeight, window.innerHeight);

    // Update resting baseline height when not editing
    if (!editing && effectiveH > basePortraitHeight) {
      basePortraitHeight = effectiveH;
      root.style.setProperty('--app-h', `${basePortraitHeight}px`);
    }

    const visualShrink = vv ? window.innerHeight - vv.height : 0;
    const layoutShrink = basePortraitHeight - effectiveH;
    const kbOpen =
      isMobileLayout() &&
      editing &&
      (visualShrink > 100 || layoutShrink > 100);

    const prevOpen = root.dataset.keyboard === 'open';
    root.dataset.keyboard = kbOpen ? 'open' : 'closed';
    stage.dataset.keyboard = kbOpen ? 'open' : 'closed';

    root.style.setProperty('--vv-top', `${Math.max(0, Math.round(vvTop))}px`);
    root.style.setProperty('--vv-h', `${Math.round(effectiveH)}px`);

    if (kbOpen && bookState === 'open' && stage.contains(active)) {
      // Wait a tick for the adapted book height to lay out, then align caret inside the page
      requestAnimationFrame(() => {
        ensureCaretVisibleInTextarea(active);
      });
    } else if (prevOpen && !kbOpen) {
      // Keyboard dismissed: restore clean zero-scroll resting state
      chapterBodyInput.scrollTop = 0;
      if (bookState === 'open') {
        requestAnimationFrame(() => {
          renderRightPage({ preserveSelection: true });
          updateControlBar();
        });
      }
    }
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
    document.addEventListener('selectionchange', () => {
      if (document.documentElement.dataset.keyboard === 'open') scheduleKeyboardLayout();
    });
    chapterBodyInput.addEventListener('input', scheduleKeyboardLayout);
  }

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const widthChanged = window.innerWidth !== lastViewportW;
      lastViewportW = window.innerWidth;
      if (widthChanged) {
        basePortraitHeight = window.innerHeight;
        restingBodyMetrics = null;
      }
      setAppHeight(widthChanged);
      // Height-only changes while typing (Android keyboard resizes-content) must NOT re-paginate
      if (bookState === 'open' && (widthChanged || !isTextField(document.activeElement))) {
        renderRightPage();
      }
      updateControlBar();
      scheduleKeyboardLayout();
    }, 90);
  });

  // Wait for custom serif font metrics before finalizing initial pagination
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (bookState === 'open') {
        renderRightPage();
        updateControlBar();
      }
    });
  }

  // =========================================================================
  // BOOTSTRAP
  // =========================================================================

  initCoverFallback();
  setupDialogLightDismissFallback();
  initCoverHoverTilt();
  initTouchGestures();
  initKeyboardAvoidance();
  renderAll();
})();
