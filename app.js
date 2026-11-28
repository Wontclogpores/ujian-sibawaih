(function () {
  "use strict";

  const DATA = window.SIBAWAIH_DATA;
  const EXTRAS = window.SIBAWAIH_EXTRAS;
  if (!DATA || !EXTRAS) {
    console.error("SIBAWAIH_DATA or SIBAWAIH_EXTRAS not loaded.");
    return;
  }

  const AR_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  function toArNum(n) {
    return String(n).replace(/\d/g, (d) => AR_DIGITS[Number(d)]);
  }

  function escHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function icon(name, cls = "ui-icon") {
    return `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="#ic-${name}"/></svg>`;
  }

  const DIACRITICS_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;

  function normalizeChar(ch) {
    if (DIACRITICS_RE.test(ch)) return "";
    if (ch === "أ" || ch === "إ" || ch === "آ" || ch === "ٱ") return "ا";
    if (ch === "ة") return "ه";
    if (ch === "ى") return "ي";
    if (/\s/.test(ch)) return " ";
    return ch.toLowerCase();
  }

  function normalizeWithMap(text) {
    const str = String(text || "");
    let norm = "";
    const map = [];
    let prevSpace = false;
    for (let i = 0; i < str.length; i++) {
      const nc = normalizeChar(str[i]);
      if (!nc) continue;
      if (nc === " ") {
        if (prevSpace || norm.length === 0) continue;
        prevSpace = true;
      } else {
        prevSpace = false;
      }
      norm += nc;
      map.push(i);
    }
    return { norm: norm.trimEnd(), map };
  }

  function normalizeAr(text) {
    return normalizeWithMap(text).norm;
  }

  function highlightArMatch(vocalizedText, rawQuery) {
    const text = String(vocalizedText || "");
    const qNorm = normalizeAr(rawQuery);
    if (!qNorm || qNorm.length < 2) return escHtml(text);

    const { norm, map } = normalizeWithMap(text);
    const matches = [];
    let pos = 0;
    while (pos < norm.length) {
      const idx = norm.indexOf(qNorm, pos);
      if (idx === -1) break;
      const startOrig = map[idx];
      const lastNormIdx = idx + qNorm.length - 1;
      let endOrig = map[lastNormIdx] + 1;
      while (endOrig < text.length && DIACRITICS_RE.test(text[endOrig])) {
        endOrig++;
      }
      matches.push([startOrig, endOrig]);
      pos = idx + qNorm.length;
      if (matches.length >= 12) break;
    }

    if (!matches.length) return escHtml(text);
    let out = "";
    let cursor = 0;
    for (const [s, e] of matches) {
      if (s < cursor) continue;
      out += escHtml(text.slice(cursor, s));
      out += `<mark class="search-mark">${escHtml(text.slice(s, e))}</mark>`;
      cursor = e;
    }
    out += escHtml(text.slice(cursor));
    return out;
  }

  function showToast(msg) {
    const box = document.getElementById("toast-box");
    box.textContent = msg;
    box.classList.add("show");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => box.classList.remove("show"), 2300);
  }

  // ==================== BUILD DERIVED INDEXES ====================
  const allPassages = [];
  const allQ1 = [];
  const allQ2 = [];
  const allTables = [];
  const allScholars = [];
  const allGlossary = [];
  const allExamples = [];

  DATA.chapters.forEach((ch) => {
    ch.master_glossary.forEach((g, idx) => {
      allGlossary.push({
        id: `${ch.chapter_id}_g_${idx}`,
        chId: ch.chapter_id,
        chNum: ch.chapter_num,
        chTitle: ch.chapter_title,
        ...g
      });
    });

    ch.passages.forEach((p, idx) => {
      allPassages.push({
        ...p,
        chId: ch.chapter_id,
        chNum: ch.chapter_num,
        chTitle: ch.chapter_title,
        orderInCh: idx + 1
      });

      (p.scholars_corner || []).forEach((sc, scIdx) => {
        allScholars.push({
          id: `${p.id}_sc_${scIdx}`,
          chId: ch.chapter_id,
          chNum: ch.chapter_num,
          pId: p.id,
          pTitle: p.title,
          page_ref: p.page_ref,
          ...sc
        });
      });

      (p.examples || []).forEach((ex, exIdx) => {
        allExamples.push({
          id: `${p.id}_ex_${exIdx}`,
          chId: ch.chapter_id,
          chNum: ch.chapter_num,
          pId: p.id,
          pTitle: p.title,
          page_ref: p.page_ref,
          ...ex
        });
      });

      if (p.passage_taqsim) {
        allTables.push({
          id: `tbl_p_${p.id}`,
          kind: "مَقْطَعٌ",
          chId: ch.chapter_id,
          chNum: ch.chapter_num,
          pId: p.id,
          title: p.passage_taqsim.title,
          headers: p.passage_taqsim.headers,
          rows: p.passage_taqsim.rows
        });
      }
    });

    ch.master_taqsimat.forEach((t, idx) => {
      allTables.push({
        id: `tbl_m_${ch.chapter_id}_${idx}`,
        kind: "خَرِيطَةُ البَابِ",
        chId: ch.chapter_id,
        chNum: ch.chapter_num,
        pId: null,
        title: t.title,
        headers: t.headers,
        rows: t.rows
      });
    });

    ch.exam_bank.type_1_explain_quote.forEach((q, idx) => {
      const pMatch = findPassageForPageRef(ch, q.page_ref, q.quote);
      allQ1.push({
        id: `${ch.chapter_id}_q1_${idx + 1}`,
        chId: ch.chapter_id,
        chNum: ch.chapter_num,
        chTitle: ch.chapter_title,
        numInCh: idx + 1,
        targetPId: pMatch ? pMatch.id : ch.passages[0]?.id || null,
        ...q
      });
    });

    ch.exam_bank.type_2_divisions.forEach((q, idx) => {
      allQ2.push({
        id: `${ch.chapter_id}_q2_${idx + 1}`,
        chId: ch.chapter_id,
        chNum: ch.chapter_num,
        chTitle: ch.chapter_title,
        numInCh: idx + 1,
        ...q
      });
    });
  });

  DATA.closing.tables.forEach((t, idx) => {
    allTables.push({
      id: `tbl_closing_${idx}`,
      kind: "الخَاتِمَةُ الجَامِعَةُ",
      chId: "closing",
      chNum: 9,
      pId: null,
      title: t.title,
      headers: t.headers,
      rows: t.rows
    });
  });

  // 25 Shawahid from Closing Table 4
  const shawahidRows = (DATA.closing.tables[3] && DATA.closing.tables[3].rows) || [];
  const allShawahid = shawahidRows.map((row, idx) => {
    const loc = row[0] || "";
    const text = row[1] || "";
    const source = row[2] || "";
    const point = row[3] || "";
    const isQuran = loc.includes("قُرْآنِيّ");
    let chNum = 1;
    const m = loc.match(/البَابُ\s*([١٢٣٤٥٦٧٨])/);
    if (m) {
      chNum = AR_DIGITS.indexOf(m[1]);
    }
    return {
      id: `sh_${idx + 1}`,
      num: idx + 1,
      loc,
      text,
      source,
      point,
      isQuran,
      chId: `ch-${chNum}`,
      chNum
    };
  });

  function findPassageForPageRef(ch, pageRef, quote) {
    if (!ch || !ch.passages.length) return null;
    const qClean = normalizeAr((quote || "").slice(0, 28));
    if (qClean.length >= 6) {
      const byQuote = ch.passages.find((p) => normalizeAr(p.matan).includes(qClean));
      if (byQuote) return byQuote;
    }
    const nums = (pageRef || "").match(/[٠-٩]+/g);
    if (nums && nums.length) {
      const lastNum = nums[nums.length - 1];
      const byRef = ch.passages.find((p) => (p.page_ref || "").includes(lastNum));
      if (byRef) return byRef;
    }
    return ch.passages[0];
  }

  // ==================== PERSISTENT STATE ====================
  const STORAGE_KEY = "sibawaih_nafy_v1";
  const DEFAULT_STORE = {
    theme: "dark",
    fontScale: 1,
    masteredPassages: [],
    masteredQ1: [],
    masteredQ2: [],
    masteredFc: []
  };

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_STORE };
      return { ...DEFAULT_STORE, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_STORE };
    }
  }

  const store = loadStore();
  function saveStore() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // ignore storage quota errors
    }
  }

  const state = {
    activeTab: "map",
    principlesOpen: true,
    // Mindmap
    mmExpanded: new Set(["mm-root"]),
    mmSelectedId: "mm-root",
    mmZoom: 1,
    mmMode: window.innerWidth < 768 ? "outline" : "tree", // 'tree' | 'outline'
    mmSearch: "",
    // Reader
    readerCh: "ch-1",
    readerSec: "all", // 'all' | 'glossary' | 'passages' | 'taqsimat' | 'exam'
    readerScholar: "all",
    readerTestMode: false,
    coverOpen: false,
    // Q1
    q1Ch: "all",
    q1Blind: false,
    q1OnlyUnmastered: false,
    // Taqsimat
    taqSub: "type2", // 'type2' | 'atlas'
    q2Ch: "all",
    q2OnlyUnmastered: false,
    atlasCh: "all",
    atlasCloze: false,
    atlasSearch: "",
    // Shawahid & Scholars
    shSub: "shawahid", // 'shawahid' | 'scholars'
    shFilter: "all", // 'all' | 'quran' | 'poetry' | 'examples'
    shDrill: false,
    shSearch: "",
    scholarFilter: "all",
    scholarSearch: "",
    // Flashcards & Quiz
    qzSub: "flashcards", // 'flashcards' | 'exam'
    fcDeck: "glossary", // 'glossary' | 'shawahid' | 'quotes'
    fcIndex: 0,
    fcOnlyUnmastered: false,
    fcFlipped: false,
    fcOrder: null,
    // Mock exam
    examState: null,
    // Global search
    searchQuery: "",
    searchCat: "all",
    // Study plan lang
    spLang: "ar"
  };

  // ==================== THEME & FONT ====================
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", store.theme);
    document.getElementById("theme-icon").innerHTML = icon(store.theme === "dark" ? "sun" : "moon");
    document.getElementById("theme-label").textContent = store.theme === "dark" ? "النَّهَارِيُّ" : "اللَّيْلِيُّ";
  }

  function applyFontScale() {
    document.documentElement.style.setProperty("--font-scale", String(store.fontScale));
  }

  function updateGlobalProgress() {
    const total = allPassages.length + allQ1.length + allQ2.length; // 39 + 58 + 37 = 134
    const done = store.masteredPassages.length + store.masteredQ1.length + store.masteredQ2.length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    document.getElementById("global-progress-bar").style.width = `${pct}%`;
    document.getElementById("global-progress-text").textContent = `${toArNum(pct)}٪`;
  }

  function toggleSetItem(arr, id) {
    const idx = arr.indexOf(id);
    if (idx === -1) arr.push(id);
    else arr.splice(idx, 1);
    saveStore();
    updateGlobalProgress();
  }

  // ==================== NAVIGATION ====================
  const TAB_IDS = ["map", "reader", "quotes", "taqsim", "shawahid", "quiz", "search"];

  function switchTab(tabId) {
    if (!TAB_IDS.includes(tabId)) return;
    state.activeTab = tabId;
    document.querySelectorAll("#main-nav .nav-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabId);
    });
    TAB_IDS.forEach((id) => {
      const sec = document.getElementById(`view-${id}`);
      if (sec) sec.classList.toggle("hidden", id !== tabId);
    });

    if (tabId === "map") renderMapTab();
    if (tabId === "reader") renderReader();
    if (tabId === "quotes") renderQ1();
    if (tabId === "taqsim") renderTaqsimTab();
    if (tabId === "shawahid") renderShawahidTab();
    if (tabId === "quiz") renderQuizTab();
    if (tabId === "search") {
      renderGlobalSearch();
      setTimeout(() => document.getElementById("global-search-input")?.focus(), 40);
    }
  }

  function navigateToPassage(chId, pId) {
    state.readerCh = chId || "ch-1";
    state.readerSec = "all";
    switchTab("reader");
    setTimeout(() => {
      const targetId = pId ? `passage-${pId}` : chId === "closing" ? "closing-unit" : "reader-mount";
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        el.classList.remove("jump-highlight");
        void el.offsetWidth;
        el.classList.add("jump-highlight");
      }
    }, 60);
  }

  // ==================== TAB 1: MAP & SIMULATORS ====================
  function renderMapKpiStrip() {
    const kpis = [
      { label: "أَبْوَابُ سِيبَوَيْهِ", val: toArNum(DATA.chapters.length), sub: "ص ٢٧٤–٣٠٠ كَامِلَةً", tab: "reader", accentSub: false },
      { label: "مَقَاطِعُ المَتْنِ", val: toArNum(allPassages.length), sub: `مُتْقَنٌ: ${toArNum(store.masteredPassages.length)}`, tab: "reader", accentSub: true },
      { label: "أَسْئِلَةُ العِبَارَاتِ", val: toArNum(allQ1.length), sub: `مُتْقَنٌ: ${toArNum(store.masteredQ1.length)}`, tab: "quotes", accentSub: true },
      { label: "أَسْئِلَةُ التَّقْسِيمَاتِ", val: toArNum(allQ2.length), sub: `مُتْقَنٌ: ${toArNum(store.masteredQ2.length)}`, tab: "taqsim", accentSub: true },
      { label: "الجَدَاوِلُ المُيَسَّرَةُ", val: toArNum(allTables.length), sub: "مَعَ وَضْعِ التَّسْمِيعِ", tab: "taqsim", accentSub: false },
      { label: "الشَّوَاهِدُ وَالنُّحَاةُ", val: `${toArNum(allShawahid.length)} + ${toArNum(allScholars.length)}`, sub: "قُرْآنٌ وَشِعْرٌ وَشُرَّاحٌ", tab: "shawahid", accentSub: false }
    ];
    const mount = document.getElementById("map-kpi-strip");
    mount.innerHTML = kpis
      .map(
        (k) => `
      <button type="button" data-kpi-tab="${k.tab}" class="kpi-cell">
        <div class="text-[11.5px] font-semibold" style="color: var(--text-muted);">${k.label}</div>
        <div class="kpi-numeral mt-1" style="color: var(--gold);">${k.val}</div>
        <div class="text-xs font-semibold mt-0.5" style="color: ${k.accentSub ? "var(--accent)" : "var(--text-secondary)"};">${k.sub}</div>
      </button>`
      )
      .join("");
    mount.querySelectorAll("[data-kpi-tab]").forEach((b) => {
      b.addEventListener("click", () => {
        if (b.dataset.kpiTab === "taqsim" && b.textContent.includes("الجَدَاوِلُ")) {
          state.taqSub = "atlas";
        }
        switchTab(b.dataset.kpiTab);
      });
    });
  }

  function renderCorePrinciples() {
    const grid = document.getElementById("core-principles-grid");
    const toggleBtn = document.getElementById("toggle-principles-btn");
    if (toggleBtn) toggleBtn.setAttribute("aria-expanded", String(state.principlesOpen));
    grid.classList.toggle("hidden", !state.principlesOpen);
    if (!state.principlesOpen) return;
    grid.innerHTML = EXTRAS.corePrinciples
      .map(
        (cp) => `
      <div class="principle-card">
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="principle-num" aria-hidden="true">${cp.num}</span>
            <span class="ui-badge badge-brass">${escHtml(cp.chapters)}</span>
          </div>
          <h3 class="ui-heading text-[0.95rem] font-bold">${escHtml(cp.title)}</h3>
          <p class="font-classical-sm" style="color: var(--text-secondary);">${escHtml(cp.rule)}</p>
        </div>
        <div class="pt-3 border-t space-y-2.5" style="border-color: var(--border-subtle);">
          <div class="font-classical-sm" style="color: var(--navy);"><strong style="color: var(--gold);">أَمْثِلَةٌ:</strong> ${escHtml(cp.examples)}</div>
          <button type="button" data-cp-ch="${cp.targetPassage.ch}" data-cp-p="${cp.targetPassage.p}" class="btn-ghost btn-compact w-full" style="color: var(--accent);">
            ${icon("book-open")}
            <span>افْتَحْ فِي المَتْنِ</span>
          </button>
        </div>
      </div>`
      )
      .join("");
    grid.querySelectorAll("[data-cp-ch]").forEach((btn) => {
      btn.addEventListener("click", () => navigateToPassage(btn.dataset.cpCh, btn.dataset.cpP));
    });
  }

  function findMmNode(node, id) {
    if (node.id === id) return node;
    for (const ch of node.children || []) {
      const f = findMmNode(ch, id);
      if (f) return f;
    }
    return null;
  }

  function collectMmIds(node, out = []) {
    out.push(node.id);
    (node.children || []).forEach((c) => collectMmIds(c, out));
    return out;
  }

  function renderMindmap() {
    const root = EXTRAS.mindmap;
    const qNorm = normalizeAr(state.mmSearch);

    const canvas = document.getElementById("mm-canvas-container");
    const treeMount = document.getElementById("mm-tree-mount");
    const outlineMount = document.getElementById("mm-outline-mount");
    const modeBtn = document.getElementById("mm-mode-toggle");
    if (modeBtn) {
      modeBtn.textContent = state.mmMode === "tree" ? "عَرْضٌ هَرَمِيٌّ" : "عَرْضُ الشَّجَرَةِ";
    }
    const treeCtrls = document.getElementById("mm-tree-controls");
    if (treeCtrls) {
      treeCtrls.classList.toggle("hidden", state.mmMode !== "tree");
    }

    if (state.mmMode === "tree") {
      canvas.classList.remove("hidden");
      outlineMount.classList.add("hidden");
      treeMount.style.transform = `scale(${state.mmZoom})`;

      function buildBranch(node, depth) {
        const hasKids = node.children && node.children.length > 0;
        const expanded = state.mmExpanded.has(node.id) || (qNorm.length >= 2 && hasKids);
        const hit =
          qNorm.length >= 2 &&
          (normalizeAr(node.title).includes(qNorm) ||
            normalizeAr(node.detail).includes(qNorm) ||
            normalizeAr(node.examples).includes(qNorm));

        const branch = document.createElement("div");
        branch.className = "mm-branch";

        const card = document.createElement("div");
        card.className = `mm-node-card depth-${depth} ${state.mmSelectedId === node.id ? "selected" : ""} ${hit ? "search-hit" : ""}`;
        card.innerHTML = `
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              ${node.badge ? `<div class="text-[11px] font-semibold opacity-85 mb-0.5">${escHtml(node.badge)}</div>` : ""}
              <div class="ui-heading text-xs sm:text-sm font-bold">${escHtml(node.title)}</div>
            </div>
            ${
              hasKids
                ? `<button type="button" class="mm-toggle-btn" title="توسيع/طي" aria-label="توسيع أو طي">${expanded ? "−" : "+"}</button>`
                : ""
            }
          </div>
        `;
        card.addEventListener("click", (e) => {
          if (e.target.closest(".mm-toggle-btn")) {
            e.stopPropagation();
            if (state.mmExpanded.has(node.id)) state.mmExpanded.delete(node.id);
            else state.mmExpanded.add(node.id);
            renderMindmap();
            return;
          }
          state.mmSelectedId = node.id;
          renderMindmap();
        });
        branch.appendChild(card);

        if (hasKids && expanded) {
          const kidsWrap = document.createElement("div");
          kidsWrap.className = "mm-children";
          node.children.forEach((child) => {
            const cw = document.createElement("div");
            cw.className = "mm-child-wrap";
            cw.appendChild(buildBranch(child, depth + 1));
            kidsWrap.appendChild(cw);
          });
          branch.appendChild(kidsWrap);
        }
        return branch;
      }

      treeMount.innerHTML = "";
      treeMount.appendChild(buildBranch(root, 0));
    } else {
      canvas.classList.add("hidden");
      outlineMount.classList.remove("hidden");
      outlineMount.innerHTML = "";

      function buildOutline(node, depth) {
        const hit =
          qNorm.length >= 2 &&
          (normalizeAr(node.title).includes(qNorm) ||
            normalizeAr(node.detail).includes(qNorm) ||
            normalizeAr(node.examples).includes(qNorm));
        const row = document.createElement("div");
        row.className = `mm-outline-row p-3.5 rounded-xl card-surface cursor-pointer ${state.mmSelectedId === node.id ? "selected" : ""} ${hit ? "search-hit" : ""}`;
        row.style.marginRight = `${Math.min(depth * 14, 42)}px`;
        row.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="ui-heading font-bold text-sm">${escHtml(node.title)}</span>
            ${node.badge ? `<span class="ui-badge badge-brass">${escHtml(node.badge)}</span>` : ""}
          </div>
          <p class="font-classical-sm mt-1" style="color: var(--text-muted);">${escHtml(node.detail)}</p>
        `;
        row.addEventListener("click", () => {
          state.mmSelectedId = node.id;
          renderMindmap();
        });
        outlineMount.appendChild(row);
        (node.children || []).forEach((c) => buildOutline(c, depth + 1));
      }
      buildOutline(root, 0);
    }

    // Update Inspector
    const sel = findMmNode(root, state.mmSelectedId) || root;
    document.getElementById("mm-insp-badge").textContent = sel.badge || "تَفَاصِيلُ العُقْدَةِ";
    document.getElementById("mm-insp-title").textContent = sel.title;
    document.getElementById("mm-insp-detail").textContent = sel.detail;
    document.getElementById("mm-insp-examples").textContent = sel.examples || "";
    const jumpBtn = document.getElementById("mm-jump-btn");
    jumpBtn.onclick = () => {
      if (sel.jump) navigateToPassage(sel.jump.ch, sel.jump.p);
    };
  }

  function renderSimulators() {
    const ismSel = document.getElementById("sim-ism-select");
    if (!ismSel.options.length) {
      EXTRAS.simulatorRules.ismOptions.forEach((opt) => {
        const o = document.createElement("option");
        o.value = opt.id;
        o.textContent = opt.label;
        ismSel.appendChild(o);
      });
    }
    const ismRule =
      EXTRAS.simulatorRules.ismOptions.find((x) => x.id === ismSel.value) ||
      EXTRAS.simulatorRules.ismOptions[0];
    document.getElementById("sim-ism-output").innerHTML = `
      <div class="matan-box space-y-2.5">
        <div class="text-xs font-bold" style="color: var(--gold);">الصُّورَةُ الصَّحِيحَةُ:</div>
        <div class="font-classical-lg font-bold" style="color: var(--text-main);">${escHtml(ismRule.output)}</div>
        <div class="ui-badge badge-emerald-soft">${escHtml(ismRule.ruling)}</div>
      </div>
      <div class="subtle-surface rounded-xl p-4 space-y-2.5">
        <p class="font-classical-sm"><strong style="color: var(--gold);">العِلَّةُ عِنْدَ سِيبَوَيْهِ:</strong> ${escHtml(ismRule.cause)}</p>
        <p class="font-classical-sm" style="color: var(--navy);"><strong>أَقْوَالُ النُّحَاةِ:</strong> ${escHtml(ismRule.scholars)}</p>
        <button type="button" id="sim-ism-jump" class="btn-primary btn-compact">
          ${icon("book-open")}
          <span>رَاجِعْ المَقْطَعَ فِي المَتْنِ</span>
        </button>
      </div>
    `;
    document.getElementById("sim-ism-jump").onclick = () =>
      navigateToPassage(ismRule.jump.ch, ismRule.jump.p);

    const tawSel = document.getElementById("sim-tawabi-select");
    if (!tawSel.options.length) {
      EXTRAS.simulatorRules.tawabiOptions.forEach((opt) => {
        const o = document.createElement("option");
        o.value = opt.id;
        o.textContent = opt.label;
        tawSel.appendChild(o);
      });
    }
    const tawRule =
      EXTRAS.simulatorRules.tawabiOptions.find((x) => x.id === tawSel.value) ||
      EXTRAS.simulatorRules.tawabiOptions[0];
    document.getElementById("sim-tawabi-output").innerHTML = `
      <div class="matan-box space-y-2.5">
        <div class="text-xs font-bold" style="color: var(--gold);">الأَمْثِلَةُ المِفْتَاحِيَّةُ:</div>
        <div class="font-classical-lg font-bold">${escHtml(tawRule.example)}</div>
        <div class="ui-badge badge-lapis-soft">${escHtml(tawRule.ruling)}</div>
      </div>
      <div class="subtle-surface rounded-xl p-4 space-y-2.5">
        <p class="font-classical-sm"><strong style="color: var(--gold);">التَّوْجِيهُ وَالتَّعْلِيلُ:</strong> ${escHtml(tawRule.detail)}</p>
        <button type="button" id="sim-taw-jump" class="btn-lapis btn-compact">
          ${icon("book-open")}
          <span>رَاجِعْ البَابَ فِي المَتْنِ</span>
        </button>
      </div>
    `;
    document.getElementById("sim-taw-jump").onclick = () =>
      navigateToPassage(tawRule.jump.ch, tawRule.jump.p);
  }

  function renderMapTab() {
    renderMapKpiStrip();
    renderCorePrinciples();
    renderMindmap();
    renderSimulators();
  }

  // ==================== TAB 2: FULL READER ====================
  function renderCoverSection() {
    document.getElementById("cover-badge").textContent = DATA.cover.series_badge;
    document.getElementById("cover-title").textContent = DATA.cover.title;
    const toggleBtn = document.getElementById("toggle-cover-btn");
    if (toggleBtn) toggleBtn.setAttribute("aria-expanded", String(state.coverOpen));
    const det = document.getElementById("cover-details");
    det.classList.toggle("hidden", !state.coverOpen);
    if (!state.coverOpen) return;

    det.innerHTML = `
      <p class="font-classical" style="color: var(--text-secondary);">${escHtml(DATA.cover.subtitle)}</p>
      <div class="callout-gold p-3.5 rounded-xl text-xs sm:text-sm font-bold">${escHtml(DATA.cover.scope)}</div>
      <div class="callout-accent p-4 rounded-xl space-y-1.5">
        <div class="ui-heading font-bold text-sm" style="color: var(--accent);">${escHtml(DATA.cover.method_title)}</div>
        <p class="font-classical">${escHtml(DATA.cover.method_body)}</p>
      </div>
      <div class="subtle-surface p-4 rounded-xl space-y-2">
        <div class="ui-heading font-bold text-sm" style="color: var(--gold);">${escHtml(DATA.cover.sources_title)}</div>
        <ul class="list-disc pr-5 space-y-1.5 font-classical-sm">
          ${DATA.cover.sources.map((s) => `<li>${escHtml(s)}</li>`).join("")}
        </ul>
      </div>
    `;
  }

  function renderTableHtml(headers, rows, extraCls = "") {
    return `
      <div class="sib-table-wrap ${extraCls}">
        <table class="sib-table">
          <thead><tr>${headers.map((h) => `<th>${escHtml(h)}</th>`).join("")}</tr></thead>
          <tbody>
            ${rows
              .map(
                (r) =>
                  `<tr>${r
                    .map(
                      (cell, cIdx) =>
                        `<td class="${cIdx > 0 ? "cloze-target font-classical" : "font-bold"}">${escHtml(cell)}</td>`
                    )
                    .join("")}</tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderReader() {
    renderCoverSection();

    // Chapter pills
    const chPills = document.getElementById("reader-chapter-pills");
    const items = DATA.chapters.map((c) => ({
      id: c.chapter_id,
      label: `البَابُ ${toArNum(c.chapter_num)}`,
      sub: c.chapter_page_ref
    }));
    items.push({ id: "closing", label: "الخَاتِمَةُ الجَامِعَةُ", sub: "[٢/ ٢٧٤–٣٠٠]" });

    chPills.innerHTML = items
      .map(
        (it) => `
      <button type="button" data-r-ch="${it.id}" class="pill-btn ${state.readerCh === it.id ? "active" : ""}">
        ${escHtml(it.label)}
      </button>`
      )
      .join("");
    chPills.querySelectorAll("[data-r-ch]").forEach((b) => {
      b.addEventListener("click", () => {
        state.readerCh = b.dataset.rCh;
        renderReader();
      });
    });

    // Section pills
    const secPills = document.getElementById("reader-section-pills");
    const secs = [
      { id: "all", label: "الكُلُّ" },
      { id: "glossary", label: "أَوَّلًا: المُعْجَمُ" },
      { id: "passages", label: "ثَانِيًا: المَتْنُ وَالشَّرْحُ" },
      { id: "taqsimat", label: "ثَالِثًا: التَّقْسِيمَاتُ" },
      { id: "exam", label: "رَابِعًا: بَنْكُ الأَسْئِلَةِ" }
    ];
    secPills.innerHTML =
      state.readerCh === "closing"
        ? `<span class="ui-badge badge-brass">أَرْبَعَةُ جَدَاوِلَ خِتَامِيَّةٍ جَامِعَةٍ</span>`
        : secs
            .map(
              (s) =>
                `<button type="button" data-r-sec="${s.id}" class="pill-btn ${state.readerSec === s.id ? "active" : ""}">${s.label}</button>`
            )
            .join("");
    secPills.querySelectorAll("[data-r-sec]").forEach((b) => {
      b.addEventListener("click", () => {
        state.readerSec = b.dataset.rSec;
        renderReader();
      });
    });

    const mount = document.getElementById("reader-mount");

    if (state.readerCh === "closing") {
      const cl = DATA.closing;
      mount.innerHTML = `
        <div id="closing-unit" class="card-surface panel-brass-top rounded-2xl p-5 sm:p-6 space-y-5">
          <div class="border-b pb-4 space-y-2" style="border-color: var(--border-subtle);">
            <span class="ui-badge badge-lapis">الخِتَامُ الجَامِعُ</span>
            <h2 class="section-heading">${escHtml(cl.title)}</h2>
            <p class="font-classical" style="color: var(--text-secondary);">${escHtml(cl.intro)}</p>
          </div>
          ${cl.tables
            .map(
              (t, i) => `
            <div class="space-y-2.5">
              <h3 class="ui-heading text-base sm:text-lg font-bold" style="color: var(--gold);">${toArNum(i + 1)}. ${escHtml(t.title)}</h3>
              ${renderTableHtml(t.headers, t.rows)}
            </div>`
            )
            .join("")}
        </div>
      `;
      return;
    }

    const ch = DATA.chapters.find((c) => c.chapter_id === state.readerCh) || DATA.chapters[0];
    const htmlParts = [];

    // Chapter Header + Quick Anchor Nav
    const chMasteredP = ch.passages.filter((p) => store.masteredPassages.includes(p.id)).length;
    htmlParts.push(`
      <div class="card-surface rounded-2xl p-5 sm:p-6 space-y-3.5" style="border-right: 4px solid var(--gold);">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="ui-badge badge-emerald">البَابُ ${toArNum(ch.chapter_num)}</span>
            <span class="ui-badge badge-brass">${escHtml(ch.chapter_page_ref)}</span>
          </div>
          <span class="text-xs font-bold" style="color: var(--accent);">إِتْقَانُ المَقَاطِعِ: ${toArNum(chMasteredP)} / ${toArNum(ch.passages.length)}</span>
        </div>
        <h2 class="section-heading">${escHtml(ch.chapter_title)}</h2>
        <div class="flex flex-wrap gap-1.5 pt-1">
          ${ch.passages
            .map(
              (p, idx) =>
                `<a href="#passage-${escHtml(p.id)}" class="btn-ghost btn-compact text-xs">${
                  store.masteredPassages.includes(p.id) ? `${icon("check")} ` : ""
                }<span>المَقْطَعُ ${toArNum(idx + 1)}</span></a>`
            )
            .join("")}
        </div>
      </div>
    `);

    // 1. Glossary
    if (state.readerSec === "all" || state.readerSec === "glossary") {
      htmlParts.push(`
        <div class="card-surface rounded-2xl p-4 sm:p-6 space-y-3.5">
          <h3 class="section-heading" style="color: var(--accent);">أَوَّلًا: مُعْجَمُ مُصْطَلَحَاتِ سِيبَوَيْهِ فِي البَابِ ${toArNum(ch.chapter_num)} (${toArNum(ch.master_glossary.length)})</h3>
          ${renderTableHtml(
            ["مُصْطَلَحُ سِيبَوَيْهِ", "المَعْنَى المُيَسَّرُ", "المِثَالُ التَّوْضِيحِيُّ"],
            ch.master_glossary.map((g) => [g.term, g.meaning, g.example])
          )}
        </div>
      `);
    }

    // 2. Passages
    if (state.readerSec === "all" || state.readerSec === "passages") {
      ch.passages.forEach((p, idx) => {
        const isMastered = store.masteredPassages.includes(p.id);
        const matanParas = p.matan
          .split("\n")
          .filter((l) => l.trim())
          .map((l) => `<p class="my-1.5">${escHtml(l)}</p>`)
          .join("");
        const footnoteHtml = p.footnote
          ? `<div class="mt-3.5 pt-3 border-t font-classical-sm" style="border-color: var(--border-brass); border-top-style: dashed; color: var(--text-muted);">${escHtml(p.footnote)}</div>`
          : "";
        const shamelaHtml = p.shamela_url
          ? `<a href="${escHtml(p.shamela_url)}" target="_blank" rel="noopener" class="btn-ghost btn-compact text-xs">${icon("external-link")}<span>الشَّامِلَةُ</span></a>`
          : "";

        const scholarsHtml = (p.scholars_corner || [])
          .map((sc) => {
            const hl =
              state.readerScholar !== "all" && sc.scholar.includes(state.readerScholar)
                ? "scholar-match"
                : "";
            const dim =
              state.readerScholar !== "all" && !sc.scholar.includes(state.readerScholar)
                ? "scholar-dim"
                : "";
            return `
            <div class="p-3.5 rounded-xl card-surface ${hl} ${dim} space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="ui-badge badge-emerald">${escHtml(sc.scholar)}</span>
                <span class="text-xs font-semibold" style="color: var(--gold);">(${escHtml(sc.source_title)})</span>
              </div>
              <p class="font-classical">${escHtml(sc.explanation)}</p>
            </div>`;
          })
          .join("");

        const examplesHtml =
          p.examples && p.examples.length
            ? `
            <div class="space-y-2.5">
              <h4 class="ui-heading text-sm font-bold" style="color: var(--navy);">الشَّوَاهِدُ وَالنَّظَائِرُ فِي هَذَا المَقْطَعِ</h4>
              ${renderTableHtml(
                ["النَّصُّ أَوِ المِثَالُ", "المَعْنَى المُيَسَّرُ", "وَجْهُ الدَّلَالَةِ"],
                p.examples.map((ex) => [ex.text, ex.meaning, ex.dalalah])
              )}
            </div>`
            : "";

        const taqsimHtml = p.passage_taqsim
          ? `
            <div class="space-y-2.5">
              <h4 class="ui-heading text-sm font-bold" style="color: var(--accent);">${escHtml(p.passage_taqsim.title)}</h4>
              ${renderTableHtml(p.passage_taqsim.headers, p.passage_taqsim.rows)}
            </div>`
          : "";

        const explanationBlock = `
          <div class="reader-exp-block ${state.readerTestMode ? "hidden" : ""} space-y-4">
            <div class="callout-gold rounded-xl p-4 space-y-2">
              <h4 class="ui-heading text-sm font-bold flex items-center gap-2" style="color: var(--gold);">
                ${icon("key", "ui-icon-md")}
                <span>مَفَاتِيحُ الأَلْفَاظِ فِي المَقْطَعِ</span>
              </h4>
              <ul class="space-y-2 font-classical pr-5 list-disc">
                ${(p.key_terms || [])
                  .map(
                    (t) =>
                      `<li><strong style="color: var(--danger);">${escHtml(t.term)}:</strong> ${escHtml(t.meaning)}</li>`
                  )
                  .join("")}
              </ul>
            </div>

            <div class="callout-accent rounded-xl p-4 space-y-2">
              <h4 class="ui-heading text-sm font-bold flex items-center gap-2" style="color: var(--accent);">
                ${icon("lightbulb", "ui-icon-md")}
                <span>الشَّرْحُ المُيَسَّرُ جُمْلَةً جُمْلَةً</span>
              </h4>
              <ol class="space-y-2.5 font-classical pr-5 list-decimal">
                ${(p.simple_sharh || []).map((s) => `<li>${escHtml(s)}</li>`).join("")}
              </ol>
            </div>

            <div class="callout-navy rounded-xl p-4 space-y-3">
              <h4 class="ui-heading text-sm font-bold flex items-center gap-2" style="color: var(--navy);">
                ${icon("landmark", "ui-icon-md")}
                <span>إِضَاءَاتُ الشُّرَّاحِ الكِبَارِ</span>
              </h4>
              <div class="space-y-2.5">${scholarsHtml}</div>
            </div>

            ${examplesHtml}
            ${taqsimHtml}
          </div>
        `;

        htmlParts.push(`
          <article id="passage-${escHtml(p.id)}" class="card-surface rounded-2xl p-4 sm:p-6 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b" style="border-color: var(--border-subtle);">
              <div class="flex flex-wrap items-center gap-2">
                <span class="ui-badge badge-brass-solid">المَقْطَعُ ${toArNum(idx + 1)}</span>
                <h3 class="ui-heading text-base sm:text-lg font-bold">${escHtml(p.title)}</h3>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-xs font-semibold" style="color: var(--text-muted);">${escHtml(p.page_ref)}</span>
                ${shamelaHtml}
                <button type="button" data-master-p="${escHtml(p.id)}" class="pill-btn ${isMastered ? "active" : ""}">
                  ${isMastered ? `${icon("check")}<span>أُتْقِنَ</span>` : "تَعْلِيمٌ كَمُتْقَنٍ"}
                </button>
              </div>
            </div>

            <div class="matan-box">
              <div class="text-xs font-bold mb-2" style="color: var(--gold);">نَصُّ المَتْنِ مَشْكُولًا (بِالكَامِلِ)</div>
              <div class="font-classical-lg matan-prose">${matanParas}</div>
              ${footnoteHtml}
            </div>

            ${
              state.readerTestMode
                ? `<button type="button" data-reveal-p-exp="${escHtml(p.id)}" class="btn-lapis w-full">${icon("eye")}<span>اكْشِفِ الشَّرْحَ وَأَقْوَالَ الشُّرَّاحِ لِهَذَا المَقْطَعِ</span></button>`
                : ""
            }
            ${explanationBlock}
          </article>
        `);
      });
    }

    // 3. Master Taqsimat
    if (state.readerSec === "all" || state.readerSec === "taqsimat") {
      htmlParts.push(`
        <div class="card-surface rounded-2xl p-4 sm:p-6 space-y-4">
          <h3 class="section-heading" style="color: var(--accent);">ثَالِثًا: خَرِيطَةُ التَّقْسِيمَاتِ الشَّامِلَةِ لِلْبَابِ ${toArNum(ch.chapter_num)} (${toArNum(ch.master_taqsimat.length)})</h3>
          ${ch.master_taqsimat
            .map(
              (t, i) => `
            <div class="space-y-2.5">
              <h4 class="ui-heading text-sm sm:text-base font-bold">${toArNum(i + 1)}. ${escHtml(t.title)}</h4>
              ${renderTableHtml(t.headers, t.rows)}
            </div>`
            )
            .join("")}
        </div>
      `);
    }

    // 4. Chapter Exam Bank
    if (state.readerSec === "all" || state.readerSec === "exam") {
      const q1List = ch.exam_bank.type_1_explain_quote;
      const q2List = ch.exam_bank.type_2_divisions;
      htmlParts.push(`
        <div class="card-surface rounded-2xl p-4 sm:p-6 space-y-4">
          <h3 class="section-heading" style="color: var(--navy);">رَابِعًا: بَنْكُ الأَسْئِلَةِ الامْتِحَانِيَّةِ لِلْبَابِ ${toArNum(ch.chapter_num)}</h3>
          <div class="badge-lapis text-sm font-bold px-4 py-2.5 rounded-xl">النَّوْعُ الأَوَّلُ: أَسْئِلَةُ شَرْحِ عِبَارَاتِ المَتْنِ (${toArNum(q1List.length)})</div>
          ${q1List
            .map(
              (q, i) => `
            <div class="subtle-surface rounded-xl p-4 space-y-2.5">
              <div class="flex items-center justify-between text-xs font-bold">
                <span style="color: var(--navy);">السُّؤَالُ ${toArNum(i + 1)}</span>
                <span style="color: var(--text-muted);">${escHtml(q.page_ref)}</span>
              </div>
              <div class="ui-heading font-bold text-sm sm:text-base">${escHtml(q.question)}</div>
              <div class="matan-box p-3.5 font-classical">«${escHtml(q.quote)}»</div>
              <div class="p-4 rounded-xl card-surface font-classical space-y-1.5">
                <div><strong style="color: var(--accent);">المُرَادُ الإِجْمَالِيُّ:</strong> ${escHtml(q.answer_summary)}</div>
                <div><strong style="color: var(--navy);">التَّفْصِيلُ وَالتَّمْثِيلُ:</strong> ${escHtml(q.answer_detail)}</div>
              </div>
            </div>`
            )
            .join("")}

          <div class="badge-emerald text-sm font-bold px-4 py-2.5 rounded-xl">النَّوْعُ الثَّانِي: أَسْئِلَةُ التَّقْسِيمَاتِ وَالأَحْكَامِ وَالتَّعْلِيلِ (${toArNum(q2List.length)})</div>
          ${q2List
            .map(
              (q, i) => `
            <div class="subtle-surface rounded-xl p-4 space-y-2.5">
              <div class="ui-heading font-bold text-sm sm:text-base" style="color: var(--accent);">السُّؤَالُ ${toArNum(i + 1)}: ${escHtml(q.question)}</div>
              <ol class="list-decimal pr-6 space-y-1.5 font-classical card-surface p-4 rounded-xl">
                ${q.answer_points.map((pt) => `<li>${escHtml(pt)}</li>`).join("")}
              </ol>
            </div>`
            )
            .join("")}
        </div>
      `);
    }

    mount.innerHTML = htmlParts.join("");

    // Bind passage mastery & test-mode reveals
    mount.querySelectorAll("[data-master-p]").forEach((btn) => {
      btn.addEventListener("click", () => {
        toggleSetItem(store.masteredPassages, btn.dataset.masterP);
        renderReader();
      });
    });
    mount.querySelectorAll("[data-reveal-p-exp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const art = btn.closest("article");
        const blk = art?.querySelector(".reader-exp-block");
        if (blk) {
          blk.classList.toggle("hidden");
          btn.innerHTML = blk.classList.contains("hidden")
            ? `${icon("eye")}<span>اكْشِفِ الشَّرْحَ وَأَقْوَالَ الشُّرَّاحِ لِهَذَا المَقْطَعِ</span>`
            : `${icon("eye-off")}<span>إِخْفَاءُ الشَّرْحِ</span>`;
        }
      });
    });
  }

  // ==================== TAB 3: TYPE-1 QUOTE TRAINER ====================
  function renderChapterFilterPills(containerId, activeVal, onSelect) {
    const el = document.getElementById(containerId);
    const pills = [{ id: "all", label: "الكُلُّ" }].concat(
      DATA.chapters.map((c) => ({ id: c.chapter_id, label: `البَابُ ${toArNum(c.chapter_num)}` }))
    );
    el.innerHTML = pills
      .map(
        (p) =>
          `<button type="button" data-cpill="${p.id}" class="pill-btn text-xs ${activeVal === p.id ? "active" : ""}">${p.label}</button>`
      )
      .join("");
    el.querySelectorAll("[data-cpill]").forEach((b) => {
      b.addEventListener("click", () => onSelect(b.dataset.cpill));
    });
  }

  function renderQ1() {
    renderChapterFilterPills("q1-chapter-pills", state.q1Ch, (v) => {
      state.q1Ch = v;
      renderQ1();
    });
    document.getElementById("q1-blind-btn").classList.toggle("active", state.q1Blind);
    document.getElementById("q1-unmastered-btn").classList.toggle("active", state.q1OnlyUnmastered);

    const list = allQ1.filter((q) => {
      if (state.q1Ch !== "all" && q.chId !== state.q1Ch) return false;
      if (state.q1OnlyUnmastered && store.masteredQ1.includes(q.id)) return false;
      return true;
    });

    document.getElementById("q1-stats").textContent =
      `المَعْرُوضُ: ${toArNum(list.length)} | المُتْقَنُ: ${toArNum(store.masteredQ1.length)} / ${toArNum(allQ1.length)}`;

    const mount = document.getElementById("q1-list");
    if (!list.length) {
      mount.innerHTML = `<div class="card-surface rounded-2xl p-8 text-center"><div class="award-medallion">${icon("award", "ui-icon-lg")}</div><div class="font-bold text-base">أَتْقَنْتَ جَمِيعَ الأَسْئِلَةِ فِي هَذَا النِّطَاقِ!</div></div>`;
      return;
    }

    mount.innerHTML = list
      .map((q) => {
        const mastered = store.masteredQ1.includes(q.id);
        return `
        <article class="card-surface rounded-2xl p-4 sm:p-6 space-y-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="ui-badge badge-lapis">
                ${state.q1Blind ? "عِبَارَةٌ امْتِحَانِيَّةٌ" : `البَابُ ${toArNum(q.chNum)} — سُؤَالُ ${toArNum(q.numInCh)}`}
              </span>
              ${
                state.q1Blind
                  ? ""
                  : `<span class="ui-badge badge-brass">${escHtml(q.page_ref)}</span>`
              }
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" data-q1-jump="${escHtml(q.chId)}|${escHtml(q.targetPId)}" class="pill-btn">${icon("book-open")}<span>المَتْنُ</span></button>
              <button type="button" data-q1-master="${escHtml(q.id)}" class="pill-btn ${mastered ? "active" : ""}">
                ${mastered ? `${icon("check")}<span>أُتْقِنَ</span>` : "تَعْلِيمٌ كَمُتْقَنٍ"}
              </button>
            </div>
          </div>

          <div class="ui-heading font-bold text-sm sm:text-base">${escHtml(q.question)}</div>
          <blockquote class="matan-box font-classical-lg">«${escHtml(q.quote)}»</blockquote>

          <textarea rows="2" placeholder="اكْتُبْ مُحَاوَلَتَكَ فِي المُرَادِ وَالعِلَّةِ هُنَا (اخْتِيَارِيٌّ لِتَثْبِيتِ الحِفْظِ)..." class="studio-textarea"></textarea>

          <div class="flex flex-wrap gap-2">
            <button type="button" data-q1-step1="${escHtml(q.id)}" class="btn-primary btn-compact">
              ١. اكْشِفِ المُرَادَ الإِجْمَالِيَّ
            </button>
            <button type="button" data-q1-step2="${escHtml(q.id)}" class="btn-lapis btn-compact">
              ٢. اكْشِفِ التَّفْصِيلَ وَالتَّمْثِيلَ
            </button>
          </div>

          <div id="q1-s1-${escHtml(q.id)}" class="hidden callout-accent rounded-xl p-4 font-classical">
            <strong style="color: var(--accent);">المُرَادُ الإِجْمَالِيُّ:</strong> ${escHtml(q.answer_summary)}
          </div>
          <div id="q1-s2-${escHtml(q.id)}" class="hidden callout-navy rounded-xl p-4 font-classical">
            <strong style="color: var(--navy);">التَّفْصِيلُ وَالتَّمْثِيلُ:</strong> ${escHtml(q.answer_detail)}
          </div>
        </article>`;
      })
      .join("");

    mount.querySelectorAll("[data-q1-step1]").forEach((b) => {
      b.addEventListener("click", () => {
        document.getElementById(`q1-s1-${b.dataset.q1Step1}`)?.classList.toggle("hidden");
      });
    });
    mount.querySelectorAll("[data-q1-step2]").forEach((b) => {
      b.addEventListener("click", () => {
        document.getElementById(`q1-s2-${b.dataset.q1Step2}`)?.classList.toggle("hidden");
      });
    });
    mount.querySelectorAll("[data-q1-master]").forEach((b) => {
      b.addEventListener("click", () => {
        toggleSetItem(store.masteredQ1, b.dataset.q1Master);
        renderQ1();
      });
    });
    mount.querySelectorAll("[data-q1-jump]").forEach((b) => {
      b.addEventListener("click", () => {
        const [c, p] = b.dataset.q1Jump.split("|");
        navigateToPassage(c, p);
      });
    });
  }

  // ==================== TAB 4: TAQSIMAT & TYPE-2 ====================
  function renderTaqsimTab() {
    document.querySelectorAll("[data-taq-sub]").forEach((b) => {
      b.classList.toggle("active", b.dataset.taqSub === state.taqSub);
    });
    document.getElementById("taq-sub-type2").classList.toggle("hidden", state.taqSub !== "type2");
    document.getElementById("taq-sub-atlas").classList.toggle("hidden", state.taqSub !== "atlas");

    if (state.taqSub === "type2") {
      renderQ2();
    } else {
      renderAtlas();
    }
  }

  function renderQ2() {
    renderChapterFilterPills("q2-chapter-pills", state.q2Ch, (v) => {
      state.q2Ch = v;
      renderQ2();
    });
    document.getElementById("q2-unmastered-btn").classList.toggle("active", state.q2OnlyUnmastered);

    const list = allQ2.filter((q) => {
      if (state.q2Ch !== "all" && q.chId !== state.q2Ch) return false;
      if (state.q2OnlyUnmastered && store.masteredQ2.includes(q.id)) return false;
      return true;
    });

    document.getElementById("taq-stats").textContent =
      `المُتْقَنُ: ${toArNum(store.masteredQ2.length)} / ${toArNum(allQ2.length)}`;

    const mount = document.getElementById("q2-list");
    if (!list.length) {
      mount.innerHTML = `<div class="card-surface rounded-2xl p-8 text-center"><div class="award-medallion">${icon("award", "ui-icon-lg")}</div><div class="font-bold text-base">أَتْقَنْتَ جَمِيعَ أَسْئِلَةِ التَّقْسِيمَاتِ فِي هَذَا النِّطَاقِ!</div></div>`;
      return;
    }

    mount.innerHTML = list
      .map((q) => {
        const mastered = store.masteredQ2.includes(q.id);
        return `
        <article class="card-surface rounded-2xl p-4 sm:p-6 space-y-3.5" data-q2-card="${escHtml(q.id)}">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="ui-badge badge-emerald">
              البَابُ ${toArNum(q.chNum)} — تَقْسِيمٌ ${toArNum(q.numInCh)} (${toArNum(q.answer_points.length)} نِقَاطٍ)
            </span>
            <button type="button" data-q2-master="${escHtml(q.id)}" class="pill-btn ${mastered ? "active" : ""}">
              ${mastered ? `${icon("check")}<span>أُتْقِنَ</span>` : "تَعْلِيمٌ كَمُتْقَنٍ"}
            </button>
          </div>
          <h3 class="ui-heading font-bold text-sm sm:text-base">${escHtml(q.question)}</h3>
          <textarea rows="2" placeholder="سَجِّلِ النِّقَاطَ الَّتِي تَتَذَكَّرُهَا قَبْلَ الكَشْفِ..." class="studio-textarea"></textarea>
          <div class="flex flex-wrap gap-2">
            <button type="button" data-q2-nextpt="${escHtml(q.id)}" class="btn-lapis btn-compact">
              ${icon("plus")}
              <span>اكْشِفِ النُّقْطَةَ التَّالِيَةَ</span>
            </button>
            <button type="button" data-q2-allpts="${escHtml(q.id)}" class="pill-btn">
              ${icon("eye")}
              <span>اكْشِفْ / أَخْفِ كُلَّ النِّقَاطِ</span>
            </button>
          </div>
          <ol id="q2-pts-${escHtml(q.id)}" class="list-decimal pr-6 space-y-2 font-classical">
            ${q.answer_points
              .map(
                (pt, i) =>
                  `<li class="hidden p-3 rounded-xl subtle-surface" data-pt-idx="${i}">${escHtml(pt)}</li>`
              )
              .join("")}
          </ol>
        </article>`;
      })
      .join("");

    mount.querySelectorAll("[data-q2-nextpt]").forEach((b) => {
      b.addEventListener("click", () => {
        const ol = document.getElementById(`q2-pts-${b.dataset.q2Nextpt}`);
        const nextHidden = ol?.querySelector("li.hidden");
        if (nextHidden) nextHidden.classList.remove("hidden");
        else showToast("تَمَّ كَشْفُ جَمِيعِ نِقَاطِ الإِجَابَةِ");
      });
    });

    mount.querySelectorAll("[data-q2-allpts]").forEach((b) => {
      b.addEventListener("click", () => {
        const ol = document.getElementById(`q2-pts-${b.dataset.q2Allpts}`);
        if (!ol) return;
        const anyHidden = ol.querySelector("li.hidden");
        ol.querySelectorAll("li").forEach((li) => li.classList.toggle("hidden", !anyHidden));
      });
    });

    mount.querySelectorAll("[data-q2-master]").forEach((b) => {
      b.addEventListener("click", () => {
        toggleSetItem(store.masteredQ2, b.dataset.q2Master);
        renderQ2();
      });
    });
  }

  function renderAtlas() {
    const pillsEl = document.getElementById("atlas-chapter-pills");
    const chOpts = [{ id: "all", label: `الكُلُّ (${toArNum(allTables.length)})` }]
      .concat(DATA.chapters.map((c) => ({ id: c.chapter_id, label: `البَابُ ${toArNum(c.chapter_num)}` })))
      .concat([{ id: "closing", label: "الخَاتِمَةُ (٤)" }]);

    pillsEl.innerHTML = chOpts
      .map(
        (o) =>
          `<button type="button" data-atl-ch="${o.id}" class="pill-btn text-xs ${state.atlasCh === o.id ? "active" : ""}">${o.label}</button>`
      )
      .join("");
    pillsEl.querySelectorAll("[data-atl-ch]").forEach((b) => {
      b.addEventListener("click", () => {
        state.atlasCh = b.dataset.atlCh;
        renderAtlas();
      });
    });

    const clozeBtn = document.getElementById("atlas-cloze-btn");
    const revealAllBtn = document.getElementById("atlas-reveal-all-btn");
    clozeBtn.classList.toggle("active", state.atlasCloze);
    revealAllBtn.classList.toggle("hidden", !state.atlasCloze);

    const qNorm = normalizeAr(state.atlasSearch);
    const list = allTables.filter((t) => {
      if (state.atlasCh !== "all" && t.chId !== state.atlasCh) return false;
      if (qNorm.length >= 2) {
        const hay = normalizeAr(t.title + " " + t.headers.join(" ") + " " + t.rows.flat().join(" "));
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    });

    document.getElementById("taq-stats").textContent = `الجَدَاوِلُ المَعْرُوضَةُ: ${toArNum(list.length)} / ${toArNum(allTables.length)}`;

    const mount = document.getElementById("atlas-list");
    if (!list.length) {
      mount.innerHTML = `<div class="card-surface rounded-2xl p-6 text-center font-bold">لَا تُوجَدُ جَدَاوِلُ مُطَابِقَةٌ لِلْبَحْثِ.</div>`;
      return;
    }

    mount.innerHTML = list
      .map(
        (t) => `
      <div class="card-surface rounded-2xl p-4 sm:p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="ui-badge badge-brass">
              ${t.chId === "closing" ? "الخَاتِمَةُ" : `البَابُ ${toArNum(t.chNum)}`} · ${escHtml(t.kind)}
            </span>
            <h3 class="ui-heading text-sm sm:text-base font-bold">${escHtml(t.title)}</h3>
          </div>
          ${
            t.pId
              ? `<button type="button" data-atl-jump="${escHtml(t.chId)}|${escHtml(t.pId)}" class="pill-btn">${icon("book-open")}<span>المَقْطَعُ</span></button>`
              : ""
          }
        </div>
        ${renderTableHtml(t.headers, t.rows, state.atlasCloze ? "cloze-active" : "")}
      </div>`
      )
      .join("");

    mount.querySelectorAll("[data-atl-jump]").forEach((b) => {
      b.addEventListener("click", () => {
        const [c, p] = b.dataset.atlJump.split("|");
        navigateToPassage(c, p);
      });
    });

    if (state.atlasCloze) {
      mount.querySelectorAll("td.cloze-target").forEach((td) => {
        td.setAttribute("tabindex", "0");
        td.setAttribute("role", "button");
        td.setAttribute("aria-label", "اكشف الخلية");
        const toggleReveal = () => td.classList.toggle("revealed");
        td.addEventListener("click", toggleReveal);
        td.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggleReveal();
          }
        });
      });
    }
  }

  // ==================== TAB 5: SHAWAHID & SCHOLARS ====================
  function renderShawahidTab() {
    document.querySelectorAll("[data-sh-sub]").forEach((b) => {
      b.classList.toggle("active", b.dataset.shSub === state.shSub);
    });
    document.getElementById("sh-sub-shawahid").classList.toggle("hidden", state.shSub !== "shawahid");
    document.getElementById("sh-sub-scholars").classList.toggle("hidden", state.shSub !== "scholars");

    if (state.shSub === "shawahid") {
      renderShawahidGrid();
    } else {
      renderScholarsGrid();
    }
  }

  function renderShawahidGrid() {
    document.querySelectorAll("[data-sh-filter]").forEach((b) => {
      b.classList.toggle("active", b.dataset.shFilter === state.shFilter);
    });
    document.getElementById("sh-drill-btn").classList.toggle("active", state.shDrill);

    const qNorm = normalizeAr(state.shSearch);
    const grid = document.getElementById("shawahid-grid");

    if (state.shFilter === "examples") {
      const exList = allExamples.filter((ex) => {
        if (qNorm.length < 2) return true;
        return (
          normalizeAr(ex.text).includes(qNorm) ||
          normalizeAr(ex.meaning).includes(qNorm) ||
          normalizeAr(ex.dalalah).includes(qNorm)
        );
      });
      grid.innerHTML = exList
        .map(
          (ex) => `
        <div class="card-surface panel-brass-top rounded-2xl p-4 sm:p-5 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span class="ui-badge badge-brass">البَابُ ${toArNum(ex.chNum)} · ${escHtml(ex.page_ref)}</span>
            <button type="button" data-sh-jump="${escHtml(ex.chId)}|${escHtml(ex.pId)}" class="pill-btn">${icon("book-open")}<span>المَقْطَعُ</span></button>
          </div>
          <blockquote class="matan-box poetry-folio font-classical font-bold">${escHtml(ex.text)}</blockquote>
          <div class="sh-detail ${state.shDrill ? "hidden" : ""} space-y-1.5 font-classical-sm">
            <div><strong style="color: var(--gold);">المَعْنَى:</strong> ${escHtml(ex.meaning)}</div>
            <div><strong style="color: var(--accent);">وَجْهُ الدَّلَالَةِ:</strong> ${escHtml(ex.dalalah)}</div>
          </div>
          ${
            state.shDrill
              ? `<button type="button" class="sh-reveal-one btn-lapis btn-compact w-full">${icon("eye")}<span>اكْشِفِ المَعْنَى وَالدَّلَالَةَ</span></button>`
              : ""
          }
        </div>`
        )
        .join("");
    } else {
      const shList = allShawahid.filter((sh) => {
        if (state.shFilter === "quran" && !sh.isQuran) return false;
        if (state.shFilter === "poetry" && sh.isQuran) return false;
        if (qNorm.length >= 2) {
          const hay = normalizeAr(sh.loc + " " + sh.text + " " + sh.source + " " + sh.point);
          if (!hay.includes(qNorm)) return false;
        }
        return true;
      });

      grid.innerHTML = shList
        .map(
          (sh) => `
        <div class="card-surface ${sh.isQuran ? "panel-emerald-top" : "panel-brass-top"} rounded-2xl p-4 sm:p-5 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span class="ui-badge ${sh.isQuran ? "badge-emerald-soft" : "badge-brass"}">
              ${escHtml(sh.loc)}
            </span>
            <button type="button" data-sh-jump="${escHtml(sh.chId)}|" class="pill-btn">${icon("book-open")}<span>البَابُ ${toArNum(sh.chNum)}</span></button>
          </div>
          <blockquote class="matan-box poetry-folio font-classical-lg font-bold">${escHtml(sh.text)}</blockquote>
          <div class="sh-detail ${state.shDrill ? "hidden" : ""} space-y-1.5 font-classical">
            <div><strong style="color: var(--navy);">${sh.isQuran ? "السُّورَةُ:" : "القَائِلُ:"}</strong> ${escHtml(sh.source)}</div>
            <div><strong style="color: var(--accent);">مَوْضِعُ الشَّاهِدِ وَالحُكْمُ:</strong> ${escHtml(sh.point)}</div>
          </div>
          ${
            state.shDrill
              ? `<button type="button" class="sh-reveal-one btn-lapis btn-compact w-full">${icon("eye")}<span>اكْشِفِ القَائِلَ وَالحُكْمَ</span></button>`
              : ""
          }
        </div>`
        )
        .join("");
    }

    grid.querySelectorAll("[data-sh-jump]").forEach((b) => {
      b.addEventListener("click", () => {
        const [c, p] = b.dataset.shJump.split("|");
        navigateToPassage(c, p || null);
      });
    });
    grid.querySelectorAll(".sh-reveal-one").forEach((b) => {
      b.addEventListener("click", () => {
        const det = b.parentElement.querySelector(".sh-detail");
        if (det) {
          det.classList.toggle("hidden");
          b.innerHTML = det.classList.contains("hidden")
            ? `${icon("eye")}<span>اكْشِفِ المَعْلُومَاتِ</span>`
            : `${icon("eye-off")}<span>إِخْفَاءٌ</span>`;
        }
      });
    });
  }

  function renderScholarsGrid() {
    const scholarsPills = [
      { id: "all", label: `الجَمِيعُ (${toArNum(allScholars.length)})` },
      { id: "السِّيرَافِي", label: "السِّيرَافِيُّ" },
      { id: "الفَارِسِي", label: "أَبُو عَلِيٍّ الفَارِسِيُّ" },
      { id: "الرُّمَّانِي", label: "الرُّمَّانِيُّ" },
      { id: "الشَّنْتَمَرِي", label: "الأَعْلَمُ الشَّنْتَمَرِيُّ" },
      { id: "أَبُو مُحَمَّد", label: "أَبُو مُحَمَّدٍ السِّيرَافِيُّ" }
    ];
    const pillsEl = document.getElementById("scholar-pills");
    pillsEl.innerHTML = scholarsPills
      .map(
        (p) =>
          `<button type="button" data-sc-f="${p.id}" class="pill-btn ${state.scholarFilter === p.id ? "active" : ""}">${p.label}</button>`
      )
      .join("");
    pillsEl.querySelectorAll("[data-sc-f]").forEach((b) => {
      b.addEventListener("click", () => {
        state.scholarFilter = b.dataset.scF;
        renderScholarsGrid();
      });
    });

    const qNorm = normalizeAr(state.scholarSearch);
    const list = allScholars.filter((sc) => {
      if (state.scholarFilter !== "all" && !sc.scholar.includes(state.scholarFilter)) return false;
      if (qNorm.length >= 2) {
        const hay = normalizeAr(sc.scholar + " " + sc.source_title + " " + sc.explanation + " " + sc.pTitle);
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    });

    const grid = document.getElementById("scholars-grid");
    grid.innerHTML = list
      .map(
        (sc) => `
      <div class="card-surface rounded-2xl p-4 sm:p-5 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="ui-badge badge-emerald">${escHtml(sc.scholar)}</span>
            <span class="text-xs font-semibold" style="color: var(--gold);">(${escHtml(sc.source_title)})</span>
          </div>
          <button type="button" data-sc-jump="${escHtml(sc.chId)}|${escHtml(sc.pId)}" class="pill-btn">
            ${icon("book-open")}
            <span>البَابُ ${toArNum(sc.chNum)} · ${escHtml(sc.page_ref)}</span>
          </button>
        </div>
        <div class="text-xs font-bold" style="color: var(--text-muted);">${escHtml(sc.pTitle)}</div>
        <p class="font-classical">${escHtml(sc.explanation)}</p>
      </div>`
      )
      .join("");

    grid.querySelectorAll("[data-sc-jump]").forEach((b) => {
      b.addEventListener("click", () => {
        const [c, p] = b.dataset.scJump.split("|");
        navigateToPassage(c, p);
      });
    });
  }

  // ==================== TAB 6: FLASHCARDS & MOCK EXAM ====================
  function getFlashcardsForDeck() {
    let raw = [];
    if (state.fcDeck === "glossary") {
      raw = allGlossary.map((g) => ({
        id: `fc_${g.id}`,
        frontTag: `مُصْطَلَحُ سِيبَوَيْهِ — البَابُ ${toArNum(g.chNum)}`,
        front: g.term,
        backTag: "المَعْنَى المُيَسَّرُ",
        back: g.meaning,
        sub: `المِثَالُ: ${g.example}`
      }));
    } else if (state.fcDeck === "shawahid") {
      raw = allShawahid.map((s) => ({
        id: `fc_${s.id}`,
        frontTag: s.loc,
        front: s.text,
        backTag: s.source,
        back: s.point,
        sub: `البَابُ ${toArNum(s.chNum)}`
      }));
    } else {
      raw = allQ1.map((q) => ({
        id: `fc_${q.id}`,
        frontTag: `عِبَارَةٌ مِنْ مَتْنِ سِيبَوَيْهِ — البَابُ ${toArNum(q.chNum)} (${q.page_ref})`,
        front: `«${q.quote}»`,
        backTag: "المُرَادُ الإِجْمَالِيُّ",
        back: q.answer_summary,
        sub: q.answer_detail
      }));
    }

    if (state.fcOnlyUnmastered) {
      raw = raw.filter((c) => !store.masteredFc.includes(c.id));
    }
    return raw;
  }

  function renderQuizTab() {
    document.querySelectorAll("[data-qz-sub]").forEach((b) => {
      b.classList.toggle("active", b.dataset.qzSub === state.qzSub);
    });
    document.getElementById("qz-sub-flashcards").classList.toggle("hidden", state.qzSub !== "flashcards");
    document.getElementById("qz-sub-exam").classList.toggle("hidden", state.qzSub !== "exam");

    if (state.qzSub === "flashcards") {
      renderFlashcards();
    }
  }

  function renderFlashcards() {
    document.querySelectorAll("[data-deck]").forEach((b) => {
      b.classList.toggle("active", b.dataset.deck === state.fcDeck);
    });
    document.getElementById("fc-unmastered-btn").classList.toggle("active", state.fcOnlyUnmastered);

    let cards = getFlashcardsForDeck();
    if (state.fcOrder && state.fcOrder.length === cards.length) {
      const byId = Object.fromEntries(cards.map((c) => [c.id, c]));
      const ordered = state.fcOrder.map((id) => byId[id]).filter(Boolean);
      if (ordered.length === cards.length) cards = ordered;
    }

    const cardEl = document.getElementById("fc-card-el");
    cardEl.classList.toggle("is-flipped", state.fcFlipped);

    if (!cards.length) {
      document.getElementById("fc-counter").textContent = "٠ / ٠";
      document.getElementById("fc-mastered-count").textContent = toArNum(store.masteredFc.length);
      document.getElementById("fc-front-tag").textContent = "تَهَانِينَا";
      document.getElementById("fc-front-text").textContent = "أَتْقَنْتَ جَمِيعَ بِطَاقَاتِ هَذِهِ المَجْمُوعَةِ!";
      document.getElementById("fc-back-tag").textContent = "";
      document.getElementById("fc-back-text").textContent = "";
      document.getElementById("fc-back-sub").textContent = "";
      return;
    }

    if (state.fcIndex >= cards.length) state.fcIndex = 0;
    if (state.fcIndex < 0) state.fcIndex = cards.length - 1;

    const cur = cards[state.fcIndex];
    document.getElementById("fc-counter").textContent = `${toArNum(state.fcIndex + 1)} / ${toArNum(cards.length)}`;
    document.getElementById("fc-mastered-count").textContent = toArNum(store.masteredFc.length);
    document.getElementById("fc-front-tag").textContent = cur.frontTag;
    document.getElementById("fc-front-text").textContent = cur.front;
    document.getElementById("fc-back-tag").textContent = cur.backTag;
    document.getElementById("fc-back-text").textContent = cur.back;
    document.getElementById("fc-back-sub").textContent = cur.sub;
    cardEl.dataset.curId = cur.id;
  }

  function shuffleArr(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function startMockExam() {
    const chFilter = document.getElementById("exam-chapter-select").value;
    const mode = document.getElementById("exam-mode-select").value;
    const count = Number(document.getElementById("exam-count-select").value);

    const mcqs = EXTRAS.mcqBank
      .filter((m) => chFilter === "all" || m.ch === chFilter)
      .map((m) => ({ kind: "mcq", ...m }));
    const q1s = allQ1
      .filter((q) => chFilter === "all" || q.chId === chFilter)
      .map((q) => ({ kind: "q1", ...q }));
    const q2s = allQ2
      .filter((q) => chFilter === "all" || q.chId === chFilter)
      .map((q) => ({ kind: "q2", ...q }));

    let pool = [];
    if (mode === "mcq") {
      pool = shuffleArr(mcqs);
    } else if (mode === "q1") {
      pool = shuffleArr(q1s);
    } else if (mode === "q2") {
      pool = shuffleArr(q2s);
    } else {
      const nMcq = Math.max(1, Math.round(count * 0.5));
      const nQ1 = Math.max(1, Math.round(count * 0.25));
      const nQ2 = Math.max(1, count - nMcq - nQ1);
      pool = shuffleArr([
        ...shuffleArr(mcqs).slice(0, nMcq),
        ...shuffleArr(q1s).slice(0, nQ1),
        ...shuffleArr(q2s).slice(0, nQ2)
      ]);
    }

    pool = pool.slice(0, Math.min(count, pool.length));
    if (!pool.length) {
      showToast("لَا تُوجَدُ أَسْئِلَةٌ كَافِيَةٌ فِي هَذَا النِّطَاقِ");
      return;
    }

    state.examState = {
      items: pool,
      idx: 0,
      score: 0,
      totalGradable: pool.length,
      results: [] // { item, passed, chosenIdx, essayText }
    };

    document.getElementById("exam-setup").classList.add("hidden");
    document.getElementById("exam-summary").classList.add("hidden");
    document.getElementById("exam-active").classList.remove("hidden");
    renderExamQuestion();
  }

  function renderExamQuestion() {
    const es = state.examState;
    if (!es) return;
    if (es.idx >= es.items.length) {
      renderExamSummary();
      return;
    }

    const item = es.items[es.idx];
    document.getElementById("exam-progress-text").textContent =
      `السُّؤَالُ ${toArNum(es.idx + 1)} مِنْ ${toArNum(es.items.length)}`;
    document.getElementById("exam-score-live").textContent =
      `النَّتِيجَةُ الحَالِيَّةُ: ${toArNum(es.score)} / ${toArNum(es.idx)}`;

    const card = document.getElementById("exam-question-card");

    if (item.kind === "mcq") {
      card.dataset.answered = "0";
      card.innerHTML = `
        <div class="flex items-center justify-between text-xs font-bold">
          <span class="ui-badge badge-emerald">اخْتِيَارٌ مِنْ مُتَعَدِّدٍ — البَابُ ${toArNum(item.ch.replace("ch-", ""))}</span>
        </div>
        <h4 class="ui-heading text-base sm:text-lg font-bold">${escHtml(item.q)}</h4>
        <div id="ex-mcq-opts" class="space-y-2.5">
          ${item.options
            .map(
              (opt, idx) => `
            <button type="button" data-opt-idx="${idx}" class="mcq-opt-btn font-classical font-bold">
              <span class="mcq-opt-num">${toArNum(idx + 1)}</span>
              <span>${escHtml(opt)}</span>
            </button>`
            )
            .join("")}
        </div>
        <div id="ex-mcq-feedback" class="hidden space-y-3 pt-2"></div>
      `;

      card.querySelectorAll("[data-opt-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (card.dataset.answered === "1") return;
          card.dataset.answered = "1";
          const chosen = Number(btn.dataset.optIdx);
          const ok = chosen === item.correct;
          if (ok) es.score++;
          es.results.push({ item, passed: ok, chosenIdx: chosen });

          card.querySelectorAll("[data-opt-idx]").forEach((b, bIdx) => {
            b.disabled = true;
            if (bIdx === item.correct) {
              b.style.background = "var(--accent-soft)";
              b.style.borderColor = "var(--accent)";
            } else if (bIdx === chosen && !ok) {
              b.style.background = "var(--danger-soft)";
              b.style.borderColor = "var(--danger)";
            } else {
              b.classList.add("mcq-muted");
            }
          });

          const fb = document.getElementById("ex-mcq-feedback");
          fb.classList.remove("hidden");
          fb.innerHTML = `
            <div class="p-4 rounded-xl font-classical ${ok ? "callout-accent" : "callout-gold"}">
              <div class="ui-heading text-sm font-bold flex items-center gap-2 mb-1.5" style="color: ${ok ? "var(--accent)" : "var(--gold)"};">
                ${icon(ok ? "check" : "x-circle", "ui-icon-md")}
                <span>${ok ? "إِجَابَةٌ صَحِيحَةٌ!" : "إِجَابَةٌ غَيْرُ دَقِيقَةٍ"}</span>
              </div>
              <div>${escHtml(item.explain)}</div>
            </div>
            <button type="button" id="ex-next-btn" class="btn-lapis px-5">
              <span>${es.idx + 1 < es.items.length ? "السُّؤَالُ التَّالِي" : "عَرْضُ النَّتِيجَةِ النِّهَائِيَّةِ"}</span>
              ${es.idx + 1 < es.items.length ? icon("arrow-left") : ""}
            </button>
          `;
          document.getElementById("ex-next-btn").addEventListener("click", () => {
            es.idx++;
            renderExamQuestion();
          });
        });
      });
    } else {
      // Essay Q1 or Q2 self-evaluated
      const isQ1 = item.kind === "q1";
      card.innerHTML = `
        <div class="flex items-center justify-between text-xs font-bold">
          <span class="ui-badge badge-lapis">
            ${isQ1 ? "شَرْحُ عِبَارَةٍ (النَّوْعُ ١)" : "تَقْسِيمَاتٌ وَعِلَلٌ (النَّوْعُ ٢)"} — البَابُ ${toArNum(item.chNum)}
          </span>
        </div>
        <div class="ui-heading font-bold text-base">${escHtml(item.question)}</div>
        ${isQ1 ? `<blockquote class="matan-box font-classical-lg">«${escHtml(item.quote)}»</blockquote>` : ""}
        <textarea id="ex-essay-input" rows="3" placeholder="اكْتُبْ إِجَابَتَكَ أَوْ رُؤُوسَ الأَقْلَامِ هُنَا ثُمَّ قَارِنْ بِالحَلِّ النَّمُوذَجِيِّ..." class="studio-textarea"></textarea>
        <button type="button" id="ex-essay-reveal" class="btn-primary">
          ${icon("eye")}
          <span>اعْرِضِ الإِجَابَةَ النَّمُوذَجِيَّةَ لِلتَّقْيِيمِ</span>
        </button>
        <div id="ex-essay-model" class="hidden space-y-3">
          <div class="callout-accent rounded-xl p-4 font-classical space-y-2">
            ${
              isQ1
                ? `<div><strong style="color: var(--accent);">المُرَادُ الإِجْمَالِيُّ:</strong> ${escHtml(item.answer_summary)}</div>
                   <div><strong style="color: var(--navy);">التَّفْصِيلُ وَالتَّمْثِيلُ:</strong> ${escHtml(item.answer_detail)}</div>`
                : `<ol class="list-decimal pr-6 space-y-1.5">${item.answer_points.map((pt) => `<li>${escHtml(pt)}</li>`).join("")}</ol>`
            }
          </div>
          <div class="flex flex-wrap gap-2 items-center">
            <span class="text-xs font-bold" style="color: var(--text-muted);">قَيِّمْ إِجَابَتَكَ:</span>
            <button type="button" id="ex-self-ok" class="btn-primary btn-compact">${icon("check")}<span>أَجَبْتُ صَحِيحًا</span></button>
            <button type="button" id="ex-self-miss" class="btn-danger-soft btn-compact">${icon("rotate-ccw")}<span>أَحْتَاجُ مُرَاجَعَةً</span></button>
          </div>
        </div>
      `;

      document.getElementById("ex-essay-reveal").addEventListener("click", () => {
        document.getElementById("ex-essay-model").classList.remove("hidden");
      });
      const finishEssay = (passed) => {
        if (passed) es.score++;
        es.results.push({
          item,
          passed,
          essayText: document.getElementById("ex-essay-input").value
        });
        es.idx++;
        renderExamQuestion();
      };
      document.getElementById("ex-self-ok").addEventListener("click", () => finishEssay(true));
      document.getElementById("ex-self-miss").addEventListener("click", () => finishEssay(false));
    }
  }

  function renderExamSummary() {
    const es = state.examState;
    document.getElementById("exam-active").classList.add("hidden");
    const sum = document.getElementById("exam-summary");
    sum.classList.remove("hidden");
    const pct = Math.round((es.score / es.totalGradable) * 100);
    const missed = es.results.filter((r) => !r.passed);

    sum.innerHTML = `
      <div class="text-center space-y-2.5 pb-5 border-b" style="border-color: var(--border-subtle);">
        <div class="kpi-numeral text-5xl" style="color: ${pct >= 85 ? "var(--gold)" : "var(--accent)"};">${toArNum(pct)}٪</div>
        <div class="ui-heading font-bold text-base">حَصَلْتَ عَلَى ${toArNum(es.score)} مِنْ ${toArNum(es.totalGradable)}</div>
        <p class="text-xs sm:text-sm" style="color: var(--text-muted);">
          ${pct >= 85 ? "مُمْتَازٌ! اسْتِيعَابٌ مُتْقَنٌ لِأَبْوَابِ سِيبَوَيْهِ." : "جَيِّدٌ! رَاجِعِ المَسَائِلَ الَّتِي أَخْطَأْتَ فِيهَا أَدْنَاهُ لِتَثْبِيتِهَا."}
        </p>
        <div class="pt-2 flex justify-center gap-2">
          <button type="button" id="ex-restart-btn" class="btn-primary px-5">اخْتِبَارٌ جَدِيدٌ</button>
        </div>
      </div>
      ${
        missed.length
          ? `<div class="space-y-3">
              <h4 class="ui-heading font-bold text-sm" style="color: var(--danger);">مُرَاجَعَةُ النِّقَاطِ الَّتِي تَحْتَاجُ تَثْبِيتًا (${toArNum(missed.length)}):</h4>
              ${missed
                .map((m) => {
                  const it = m.item;
                  return `
                  <div class="subtle-surface rounded-xl p-4 space-y-1.5">
                    <div class="ui-heading font-bold text-sm">${escHtml(it.kind === "mcq" ? it.q : it.question)}</div>
                    <div class="font-classical" style="color: var(--accent);">
                      ${
                        it.kind === "mcq"
                          ? `الصَّوَابُ: ${escHtml(it.options[it.correct])} — ${escHtml(it.explain)}`
                          : it.kind === "q1"
                          ? escHtml(it.answer_summary)
                          : escHtml(it.answer_points.join(" · "))
                      }
                    </div>
                  </div>`;
                })
                .join("")}
            </div>`
          : ""
      }
    `;
    document.getElementById("ex-restart-btn").addEventListener("click", () => {
      sum.classList.add("hidden");
      document.getElementById("exam-setup").classList.remove("hidden");
    });
  }

  // ==================== TAB 7: GLOBAL SEARCH ====================
  function renderGlobalSearch() {
    const rawQ = state.searchQuery.trim();
    const qNorm = normalizeAr(rawQ);
    const countsEl = document.getElementById("global-search-counts");
    const resEl = document.getElementById("global-search-results");

    if (qNorm.length < 2) {
      countsEl.innerHTML = "";
      resEl.innerHTML = `<p class="text-sm font-bold" style="color: var(--text-muted);">اكْتُبْ حَرْفَيْنِ أَوْ أَكْثَرَ لِلْبَحْثِ الفَوْرِيِّ فِي المَتْنِ وَالشَّرْحِ وَالشُّرَّاحِ وَالجَدَاوِلِ وَالشَّوَاهِدِ وَالأَسْئِلَةِ (دُونَ حَاجَةٍ لِلتَّشْكِيلِ).</p>`;
      return;
    }

    const hits = [];

    allPassages.forEach((p) => {
      const joined = [p.title, p.matan, ...(p.simple_sharh || []), p.footnote || ""].join(" ");
      if (normalizeAr(joined).includes(qNorm)) {
        const snippet = [p.matan, ...(p.simple_sharh || [])].find((s) => normalizeAr(s).includes(qNorm)) || p.title;
        hits.push({
          cat: "passages",
          badge: `مَقْطَعٌ — البَابُ ${toArNum(p.chNum)}`,
          title: p.title,
          snippet,
          action: () => navigateToPassage(p.chId, p.id)
        });
      }
    });

    allGlossary.forEach((g) => {
      if (normalizeAr(g.term + " " + g.meaning + " " + g.example).includes(qNorm)) {
        hits.push({
          cat: "glossary",
          badge: `مُصْطَلَحٌ — البَابُ ${toArNum(g.chNum)}`,
          title: g.term,
          snippet: `${g.meaning} (${g.example})`,
          action: () => {
            state.readerCh = g.chId;
            state.readerSec = "glossary";
            switchTab("reader");
          }
        });
      }
    });

    allScholars.forEach((sc) => {
      if (normalizeAr(sc.scholar + " " + sc.explanation).includes(qNorm)) {
        hits.push({
          cat: "scholars",
          badge: `${sc.scholar} — البَابُ ${toArNum(sc.chNum)}`,
          title: sc.pTitle,
          snippet: sc.explanation,
          action: () => navigateToPassage(sc.chId, sc.pId)
        });
      }
    });

    allTables.forEach((t) => {
      const rowHit = t.rows.find((r) => normalizeAr(r.join(" ")).includes(qNorm));
      if (rowHit || normalizeAr(t.title).includes(qNorm)) {
        hits.push({
          cat: "tables",
          badge: `جَدْوَلٌ — ${t.chId === "closing" ? "الخَاتِمَةُ" : `البَابُ ${toArNum(t.chNum)}`}`,
          title: t.title,
          snippet: rowHit ? rowHit.join(" | ") : t.headers.join(" | "),
          action: () => {
            if (t.pId) navigateToPassage(t.chId, t.pId);
            else {
              state.taqSub = "atlas";
              state.atlasCh = t.chId;
              state.atlasSearch = rawQ;
              document.getElementById("atlas-search-input").value = rawQ;
              switchTab("taqsim");
            }
          }
        });
      }
    });

    allShawahid.forEach((sh) => {
      if (normalizeAr(sh.text + " " + sh.source + " " + sh.point).includes(qNorm)) {
        hits.push({
          cat: "shawahid",
          badge: `شَاهِدٌ — ${sh.loc}`,
          title: sh.text,
          snippet: `${sh.source} — ${sh.point}`,
          action: () => {
            state.shSub = "shawahid";
            state.shFilter = "all";
            state.shSearch = rawQ;
            document.getElementById("sh-search-input").value = rawQ;
            switchTab("shawahid");
          }
        });
      }
    });

    allQ1.forEach((q) => {
      if (normalizeAr(q.quote + " " + q.answer_summary + " " + q.answer_detail).includes(qNorm)) {
        hits.push({
          cat: "exam",
          badge: `سُؤَالُ عِبَارَةٍ — البَابُ ${toArNum(q.chNum)}`,
          title: q.quote,
          snippet: q.answer_summary,
          action: () => {
            state.q1Ch = q.chId;
            switchTab("quotes");
          }
        });
      }
    });

    allQ2.forEach((q) => {
      if (normalizeAr(q.question + " " + q.answer_points.join(" ")).includes(qNorm)) {
        hits.push({
          cat: "exam",
          badge: `سُؤَالُ تَقْسِيمٍ — البَابُ ${toArNum(q.chNum)}`,
          title: q.question,
          snippet: q.answer_points[0] || "",
          action: () => {
            state.taqSub = "type2";
            state.q2Ch = q.chId;
            switchTab("taqsim");
          }
        });
      }
    });

    const cats = [
      { id: "all", label: `الكُلُّ (${toArNum(hits.length)})` },
      { id: "passages", label: `المَقَاطِعُ (${toArNum(hits.filter((h) => h.cat === "passages").length)})` },
      { id: "glossary", label: `المُصْطَلَحَاتُ (${toArNum(hits.filter((h) => h.cat === "glossary").length)})` },
      { id: "scholars", label: `الشُّرَّاحُ (${toArNum(hits.filter((h) => h.cat === "scholars").length)})` },
      { id: "tables", label: `الجَدَاوِلُ (${toArNum(hits.filter((h) => h.cat === "tables").length)})` },
      { id: "shawahid", label: `الشَّوَاهِدُ (${toArNum(hits.filter((h) => h.cat === "shawahid").length)})` },
      { id: "exam", label: `الأَسْئِلَةُ (${toArNum(hits.filter((h) => h.cat === "exam").length)})` }
    ];

    countsEl.innerHTML = cats
      .map(
        (c) =>
          `<button type="button" data-sc="${c.id}" class="pill-btn text-xs ${state.searchCat === c.id ? "active" : ""}">${c.label}</button>`
      )
      .join("");
    countsEl.querySelectorAll("[data-sc]").forEach((b) => {
      b.addEventListener("click", () => {
        state.searchCat = b.dataset.sc;
        renderGlobalSearch();
      });
    });

    const filtered = state.searchCat === "all" ? hits : hits.filter((h) => h.cat === state.searchCat);
    if (!filtered.length) {
      resEl.innerHTML = `<p class="text-sm font-bold" style="color: var(--danger);">لَمْ يُعْثَرْ عَلَى نَتَائِجَ مُطَابِقَةٍ. جَرِّبْ كَلِمَةً أَقْصَرَ.</p>`;
      return;
    }

    resEl.innerHTML = "";
    filtered.slice(0, 45).forEach((h) => {
      const card = document.createElement("div");
      card.className = "search-result-card space-y-1.5";
      card.setAttribute("tabindex", "0");
      card.setAttribute("role", "button");
      card.innerHTML = `
        <div class="text-xs font-bold" style="color: var(--gold);">${escHtml(h.badge)}</div>
        <div class="ui-heading font-bold text-sm sm:text-base">${highlightArMatch(h.title, rawQ)}</div>
        <p class="font-classical-sm" style="color: var(--text-secondary);">${highlightArMatch(h.snippet, rawQ)}</p>
      `;
      card.addEventListener("click", h.action);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          h.action();
        }
      });
      resEl.appendChild(card);
    });
  }

  // ==================== MODALS ====================
  function renderStudyPlanModal() {
    const sp = EXTRAS.studyPlan;
    const isId = state.spLang === "id";
    document.getElementById("sp-title").textContent = isId ? sp.titleId : sp.titleAr;
    document.getElementById("sp-subtitle").textContent = isId ? sp.subtitleId : sp.subtitleAr;
    document.getElementById("sp-lang-toggle").innerHTML = `${icon("globe")}<span>${isId ? "العربية" : "Bahasa Indonesia"}</span>`;
    document.getElementById("sp-phases").innerHTML = sp.phases
      .map(
        (ph) => `
      <div class="subtle-surface rounded-xl p-4 space-y-1.5" dir="${isId ? "ltr" : "rtl"}">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <span class="ui-heading" style="color: var(--accent);">${isId ? ph.titleId : ph.titleAr}</span>
          <span class="ui-badge badge-brass">${escHtml(ph.time)}</span>
        </div>
        <p class="${isId ? "text-xs sm:text-sm leading-relaxed" : "font-classical-sm"}" style="color: var(--text-secondary);">
          ${escHtml(isId ? ph.descId : ph.descAr)}
        </p>
      </div>`
      )
      .join("");
  }

  function renderReadinessModal() {
    const pDone = store.masteredPassages.length;
    const q1Done = store.masteredQ1.length;
    const q2Done = store.masteredQ2.length;
    const fcDone = store.masteredFc.length;
    const fcTotal = allGlossary.length + allShawahid.length + allQ1.length;
    const bar = (done, total, color) => {
      const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
      return `<div class="w-full h-1.5 rounded-full overflow-hidden mt-2" style="background: var(--border-color);"><div class="h-full transition-all duration-300" style="width: ${pct}%; background: ${color};"></div></div>`;
    };
    document.getElementById("rd-body").innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="subtle-surface rounded-xl p-3.5">
          <div class="text-xs font-semibold" style="color: var(--text-muted);">مَقَاطِعُ المَتْنِ</div>
          <div class="kpi-numeral mt-0.5" style="color: var(--accent);">${toArNum(pDone)} / ${toArNum(allPassages.length)}</div>
          ${bar(pDone, allPassages.length, "var(--accent)")}
        </div>
        <div class="subtle-surface rounded-xl p-3.5">
          <div class="text-xs font-semibold" style="color: var(--text-muted);">عِبَارَاتُ المَتْنِ (النَّوْعُ ١)</div>
          <div class="kpi-numeral mt-0.5" style="color: var(--navy);">${toArNum(q1Done)} / ${toArNum(allQ1.length)}</div>
          ${bar(q1Done, allQ1.length, "var(--navy)")}
        </div>
        <div class="subtle-surface rounded-xl p-3.5">
          <div class="text-xs font-semibold" style="color: var(--text-muted);">أَسْئِلَةُ التَّقْسِيمَاتِ (النَّوْعُ ٢)</div>
          <div class="kpi-numeral mt-0.5" style="color: var(--gold);">${toArNum(q2Done)} / ${toArNum(allQ2.length)}</div>
          ${bar(q2Done, allQ2.length, "var(--gold)")}
        </div>
        <div class="subtle-surface rounded-xl p-3.5">
          <div class="text-xs font-semibold" style="color: var(--text-muted);">بِطَاقَاتُ الحِفْظِ</div>
          <div class="kpi-numeral mt-0.5" style="color: var(--accent);">${toArNum(fcDone)} / ${toArNum(fcTotal)}</div>
          ${bar(fcDone, fcTotal, "var(--accent)")}
        </div>
      </div>
    `;
  }

  // ==================== EVENT WIRING ====================
  document.querySelectorAll("#main-nav .nav-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  document.getElementById("theme-toggle-btn").addEventListener("click", () => {
    store.theme = store.theme === "dark" ? "light" : "dark";
    saveStore();
    applyTheme();
  });

  document.getElementById("font-inc-btn").addEventListener("click", () => {
    store.fontScale = Math.min(1.3, Number((store.fontScale + 0.08).toFixed(2)));
    saveStore();
    applyFontScale();
  });
  document.getElementById("font-dec-btn").addEventListener("click", () => {
    store.fontScale = Math.max(0.85, Number((store.fontScale - 0.08).toFixed(2)));
    saveStore();
    applyFontScale();
  });

  document.getElementById("quick-search-btn").addEventListener("click", () => switchTab("search"));

  function closeModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.add("hidden");
    m.classList.remove("flex");
  }

  let rdResetArmed = false;
  let rdResetTimer = null;
  function disarmRdReset() {
    rdResetArmed = false;
    clearTimeout(rdResetTimer);
    const btn = document.getElementById("rd-reset-btn");
    if (btn) btn.textContent = "إِعَادَةُ تَعْيِينِ التَّقَدُّمِ";
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal("study-plan-modal");
      closeModal("readiness-modal");
      disarmRdReset();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      switchTab("search");
    }
    if (state.activeTab === "quiz" && state.qzSub === "flashcards") {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        state.fcFlipped = !state.fcFlipped;
        renderFlashcards();
      } else if (e.key === "ArrowLeft") {
        state.fcIndex++;
        state.fcFlipped = false;
        renderFlashcards();
      } else if (e.key === "ArrowRight") {
        state.fcIndex--;
        state.fcFlipped = false;
        renderFlashcards();
      }
    }
  });

  // Modals
  document.getElementById("study-plan-btn").addEventListener("click", () => {
    renderStudyPlanModal();
    const m = document.getElementById("study-plan-modal");
    m.classList.remove("hidden");
    m.classList.add("flex");
  });
  document.getElementById("sp-close-btn").addEventListener("click", () => closeModal("study-plan-modal"));
  document.getElementById("study-plan-modal").addEventListener("click", (e) => {
    if (e.target.id === "study-plan-modal") closeModal("study-plan-modal");
  });
  document.getElementById("sp-lang-toggle").addEventListener("click", () => {
    state.spLang = state.spLang === "ar" ? "id" : "ar";
    renderStudyPlanModal();
  });

  document.getElementById("readiness-btn").addEventListener("click", () => {
    disarmRdReset();
    renderReadinessModal();
    const m = document.getElementById("readiness-modal");
    m.classList.remove("hidden");
    m.classList.add("flex");
  });
  document.getElementById("rd-close-btn").addEventListener("click", () => {
    disarmRdReset();
    closeModal("readiness-modal");
  });
  document.getElementById("readiness-modal").addEventListener("click", (e) => {
    if (e.target.id === "readiness-modal") {
      disarmRdReset();
      closeModal("readiness-modal");
    }
  });
  document.getElementById("rd-reset-btn").addEventListener("click", () => {
    const btn = document.getElementById("rd-reset-btn");
    if (!rdResetArmed) {
      rdResetArmed = true;
      btn.textContent = "اضْغَطْ مَرَّةً أُخْرَى لِتَأْكِيدِ إِعَادَةِ التَّعْيِينِ";
      clearTimeout(rdResetTimer);
      rdResetTimer = setTimeout(disarmRdReset, 4000);
      return;
    }
    disarmRdReset();
    store.masteredPassages = [];
    store.masteredQ1 = [];
    store.masteredQ2 = [];
    store.masteredFc = [];
    saveStore();
    updateGlobalProgress();
    renderReadinessModal();
    showToast("تَمَّتْ إِعَادَةُ تَعْيِينِ التَّقَدُّمِ");
  });

  // Map Tab listeners
  document.getElementById("toggle-principles-btn").addEventListener("click", () => {
    state.principlesOpen = !state.principlesOpen;
    renderCorePrinciples();
  });
  document.getElementById("mm-expand-all").addEventListener("click", () => {
    state.mmExpanded = new Set(collectMmIds(EXTRAS.mindmap));
    renderMindmap();
  });
  document.getElementById("mm-collapse-all").addEventListener("click", () => {
    state.mmExpanded = new Set(["mm-root"]);
    renderMindmap();
  });
  document.getElementById("mm-zoom-in").addEventListener("click", () => {
    state.mmZoom = Math.min(1.35, Number((state.mmZoom + 0.1).toFixed(2)));
    renderMindmap();
  });
  document.getElementById("mm-zoom-out").addEventListener("click", () => {
    state.mmZoom = Math.max(0.65, Number((state.mmZoom - 0.1).toFixed(2)));
    renderMindmap();
  });
  document.getElementById("mm-zoom-reset").addEventListener("click", () => {
    state.mmZoom = 1;
    renderMindmap();
  });
  document.getElementById("mm-mode-toggle").addEventListener("click", () => {
    state.mmMode = state.mmMode === "tree" ? "outline" : "tree";
    document.getElementById("mm-mode-toggle").textContent =
      state.mmMode === "tree" ? "عَرْضٌ هَرَمِيٌّ" : "عَرْضُ الشَّجَرَةِ";
    renderMindmap();
  });
  document.getElementById("mm-search-input").addEventListener("input", (e) => {
    state.mmSearch = e.target.value;
    renderMindmap();
  });
  document.getElementById("sim-ism-select").addEventListener("change", renderSimulators);
  document.getElementById("sim-tawabi-select").addEventListener("change", renderSimulators);

  // Reader listeners
  document.getElementById("toggle-cover-btn").addEventListener("click", () => {
    state.coverOpen = !state.coverOpen;
    renderCoverSection();
  });
  document.getElementById("reader-scholar-filter").addEventListener("change", (e) => {
    state.readerScholar = e.target.value;
    renderReader();
  });
  document.getElementById("reader-test-mode-btn").addEventListener("click", () => {
    state.readerTestMode = !state.readerTestMode;
    document.getElementById("reader-test-mode-btn").classList.toggle("active", state.readerTestMode);
    renderReader();
  });

  // Q1 listeners
  document.getElementById("q1-blind-btn").addEventListener("click", () => {
    state.q1Blind = !state.q1Blind;
    renderQ1();
  });
  document.getElementById("q1-unmastered-btn").addEventListener("click", () => {
    state.q1OnlyUnmastered = !state.q1OnlyUnmastered;
    renderQ1();
  });

  // Taqsimat listeners
  document.querySelectorAll("[data-taq-sub]").forEach((b) => {
    b.addEventListener("click", () => {
      state.taqSub = b.dataset.taqSub;
      renderTaqsimTab();
    });
  });
  document.getElementById("q2-unmastered-btn").addEventListener("click", () => {
    state.q2OnlyUnmastered = !state.q2OnlyUnmastered;
    renderQ2();
  });
  document.getElementById("atlas-cloze-btn").addEventListener("click", () => {
    state.atlasCloze = !state.atlasCloze;
    renderAtlas();
  });
  document.getElementById("atlas-reveal-all-btn").addEventListener("click", () => {
    document.querySelectorAll("#atlas-list td.cloze-target").forEach((td) => td.classList.add("revealed"));
  });
  document.getElementById("atlas-search-input").addEventListener("input", (e) => {
    state.atlasSearch = e.target.value;
    renderAtlas();
  });

  // Shawahid & Scholars listeners
  document.querySelectorAll("[data-sh-sub]").forEach((b) => {
    b.addEventListener("click", () => {
      state.shSub = b.dataset.shSub;
      renderShawahidTab();
    });
  });
  document.querySelectorAll("[data-sh-filter]").forEach((b) => {
    b.addEventListener("click", () => {
      state.shFilter = b.dataset.shFilter;
      renderShawahidGrid();
    });
  });
  document.getElementById("sh-drill-btn").addEventListener("click", () => {
    state.shDrill = !state.shDrill;
    renderShawahidGrid();
  });
  document.getElementById("sh-search-input").addEventListener("input", (e) => {
    state.shSearch = e.target.value;
    renderShawahidGrid();
  });
  document.getElementById("scholar-search-input").addEventListener("input", (e) => {
    state.scholarSearch = e.target.value;
    renderScholarsGrid();
  });

  // Quiz & Flashcards listeners
  document.querySelectorAll("[data-qz-sub]").forEach((b) => {
    b.addEventListener("click", () => {
      state.qzSub = b.dataset.qzSub;
      renderQuizTab();
    });
  });
  document.querySelectorAll("[data-deck]").forEach((b) => {
    b.addEventListener("click", () => {
      state.fcDeck = b.dataset.deck;
      state.fcIndex = 0;
      state.fcOrder = null;
      state.fcFlipped = false;
      renderFlashcards();
    });
  });
  document.getElementById("fc-unmastered-btn").addEventListener("click", () => {
    state.fcOnlyUnmastered = !state.fcOnlyUnmastered;
    state.fcIndex = 0;
    state.fcOrder = null;
    state.fcFlipped = false;
    renderFlashcards();
  });
  document.getElementById("fc-shuffle-btn").addEventListener("click", () => {
    const cards = getFlashcardsForDeck();
    state.fcOrder = shuffleArr(cards.map((c) => c.id));
    state.fcIndex = 0;
    state.fcFlipped = false;
    renderFlashcards();
    showToast("تَمَّ خَلْطُ البِطَاقَاتِ");
  });
  document.getElementById("fc-card-el").addEventListener("click", () => {
    state.fcFlipped = !state.fcFlipped;
    renderFlashcards();
  });
  document.getElementById("fc-card-el").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      state.fcFlipped = !state.fcFlipped;
      renderFlashcards();
    }
  });
  document.getElementById("fc-prev-btn").addEventListener("click", () => {
    state.fcIndex--;
    state.fcFlipped = false;
    renderFlashcards();
  });
  document.getElementById("fc-next-btn").addEventListener("click", () => {
    state.fcIndex++;
    state.fcFlipped = false;
    renderFlashcards();
  });
  document.getElementById("fc-master-btn").addEventListener("click", () => {
    const id = document.getElementById("fc-card-el").dataset.curId;
    if (id && !store.masteredFc.includes(id)) {
      store.masteredFc.push(id);
      saveStore();
    }
    state.fcIndex++;
    state.fcFlipped = false;
    renderFlashcards();
  });
  document.getElementById("fc-review-btn").addEventListener("click", () => {
    const id = document.getElementById("fc-card-el").dataset.curId;
    if (id) {
      const idx = store.masteredFc.indexOf(id);
      if (idx !== -1) {
        store.masteredFc.splice(idx, 1);
        saveStore();
      }
    }
    state.fcIndex++;
    state.fcFlipped = false;
    renderFlashcards();
  });

  document.getElementById("exam-start-btn").addEventListener("click", startMockExam);
  document.getElementById("exam-quit-btn").addEventListener("click", () => {
    document.getElementById("exam-active").classList.add("hidden");
    document.getElementById("exam-summary").classList.add("hidden");
    document.getElementById("exam-setup").classList.remove("hidden");
  });

  // Global search
  document.getElementById("global-search-input").addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderGlobalSearch();
  });

  // ==================== INITIALIZE ====================
  function syncHeaderOffset() {
    const hdr = document.querySelector("header.sticky-nav");
    if (hdr) {
      document.documentElement.style.setProperty("--header-offset", `${hdr.offsetHeight + 14}px`);
    }
  }
  syncHeaderOffset();
  window.addEventListener("resize", syncHeaderOffset);

  applyTheme();
  applyFontScale();
  updateGlobalProgress();
  renderMapTab();
})();
