/**
 * Synk.paper v2.0 - 5-Page Multi-View & Interactive E-Paper Engine
 * 100% Vanilla JS · Zero External Dependencies · Offline Web Audio Haptics
 */

(function () {
  'use strict';

  const STORAGE_KEY = 'synk_paper_v7_multipage';

  const DEFAULT_STATE = {
    cms: {
      tag: "",
      announcement: ""
    },
    teamBlocks: [],
    customQuestions: [],
    displaySettings: {
      publicVisible: true,
      chartStyle: 'bar',
      sortOrder: 'default',
      showTotalCount: true,
      showCount: true,
      showPercent: true,
      hiddenQuestionIds: []
    },
    surveyResponses: [],
    sim: {
      status: "focus",
      badge: "DO NOT DISTURB",
      title: "線上專案研討中",
      desc: "預計 17:30 結束，路過請放輕腳步",
      battery: 20
    },
    notes: [
      { id: 1, author: "室友 A", text: "明天早上 9 點有房東檢查，客廳衣服記得收！", color: "white", time: "14:20" },
      { id: 2, author: "室友 B", text: "洗碗精快見底了，下班路過全聯的人順便買一罐～", color: "red", time: "12:05" }
    ]
  };

  let state = JSON.parse(JSON.stringify(DEFAULT_STATE));

  function loadSavedState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        state = {
          ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
          ...parsed,
          cms: { ...DEFAULT_STATE.cms, ...(parsed.cms || {}) },
          sim: { ...DEFAULT_STATE.sim, ...(parsed.sim || {}) },
          teamBlocks: Array.isArray(parsed.teamBlocks) ? parsed.teamBlocks : [],
          customQuestions: Array.isArray(parsed.customQuestions) ? parsed.customQuestions : [],
          displaySettings: {
            ...DEFAULT_STATE.displaySettings,
            ...(parsed.displaySettings || {}),
            hiddenQuestionIds: Array.isArray(parsed.displaySettings && parsed.displaySettings.hiddenQuestionIds)
              ? parsed.displaySettings.hiddenQuestionIds
              : []
          },
          surveyResponses: Array.isArray(parsed.surveyResponses) ? parsed.surveyResponses : [],
          notes: Array.isArray(parsed.notes) ? parsed.notes : DEFAULT_STATE.notes
        };
      }
    } catch (e) {
      console.warn('Using clean default state:', e);
    }
  }

  function saveCurrentState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Storage save failed:', e);
    }
  }

  // ==========================================
  // 0. Firebase Firestore 雲端即時資料庫引擎
  // ==========================================
  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyD48sOe1Y2QQ90UxeO293ePso8z8yGN7F4",
    authDomain: "synkpaper-40997.firebaseapp.com",
    projectId: "synkpaper-40997",
    storageBucket: "synkpaper-40997.firebasestorage.app",
    messagingSenderId: "930019221167",
    appId: "1:930019221167:web:05ab62232db77ad81bbe5a"
  };

  let db = null;
  let firebaseConnected = false;

  function initFirebaseCloud() {
    try {
      if (typeof window.firebase === 'undefined' || !window.firebase.firestore) {
        return;
      }
      if (!window.firebase.apps.length) {
        window.firebase.initializeApp(FIREBASE_CONFIG);
      }
      db = window.firebase.firestore();

      // 即時監聽 1：所有訪客的表單回饋數據 (survey_responses)
      db.collection('survey_responses')
        .orderBy('createdAtMs', 'desc')
        .onSnapshot(
          (snapshot) => {
            firebaseConnected = true;
            const remoteList = [];
            snapshot.forEach((doc) => {
              const d = doc.data();
              remoteList.push({
                id: doc.id,
                living: d.living || '',
                age: d.age || '',
                gender: d.gender || '',
                troubles: Array.isArray(d.troubles) ? d.troubles : [],
                troubleOther: d.troubleOther || '',
                customAnswers: Array.isArray(d.customAnswers) ? d.customAnswers : [],
                comment: d.comment || '',
                timestamp: d.timestamp || ''
              });
            });
            state.surveyResponses = remoteList;
            saveCurrentState();
            renderAnalytics();
          },
          (err) => {
            console.warn('Firestore survey listener error:', err);
          }
        );

      // 即時監聽 2：微後台公告與團隊介紹內容 (site_config/main)
      db.collection('site_config')
        .doc('main')
        .onSnapshot(
          (doc) => {
            if (doc.exists) {
              const data = doc.data();
              if (data.cms) {
                state.cms = {
                  tag: data.cms.tag || '',
                  announcement: data.cms.announcement || ''
                };
              }
              if (Array.isArray(data.teamBlocks)) {
                state.teamBlocks = data.teamBlocks;
              }
              if (Array.isArray(data.customQuestions)) {
                state.customQuestions = data.customQuestions;
              }
              if (data.displaySettings && typeof data.displaySettings === 'object') {
                state.displaySettings = {
                  ...DEFAULT_STATE.displaySettings,
                  ...data.displaySettings,
                  hiddenQuestionIds: Array.isArray(data.displaySettings.hiddenQuestionIds)
                    ? data.displaySettings.hiddenQuestionIds
                    : []
                };
              }
              saveCurrentState();
              renderCmsView();
              renderTeamPage();
              renderSurveyCustomQuestions();
              renderAnalytics();
            }
          },
          (err) => {
            console.warn('Firestore site_config listener error:', err);
          }
        );
    } catch (e) {
      console.warn('Firebase init fallback to local:', e);
    }
  }

  // ==========================================
  // 1. Web Audio API 實體微音效引擎 (預設靜音)
  // ==========================================
  let soundEnabled = false;
  let audioCtx = null;

  function getAudioContext() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioCtx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  window.toggleSound = function () {
    soundEnabled = !soundEnabled;
    const icon = document.getElementById('sound-icon');
    if (soundEnabled) {
      getAudioContext();
      playClickSound();
      if (icon) icon.setAttribute('data-lucide', 'volume-2');
      showToast('已開啟實體微音效（撕紙聲、水墨微響）');
    } else {
      if (icon) icon.setAttribute('data-lucide', 'volume-x');
      showToast('已關閉音效（靜音模式）');
    }
    if (window.lucide) window.lucide.createIcons();
  };

  function playEinkSound() {
    if (!soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1150, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(280, ctx.currentTime + 0.045);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.045);
    } catch (e) {}
  }

  function playTearSound() {
    if (!soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const bufferSize = ctx.sampleRate * 0.14;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.45));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2400, ctx.currentTime);
      filter.Q.setValueAtTime(1.5, ctx.currentTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start();
    } catch (e) {}
  }

  function playClickSound() {
    if (!soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(540, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.025);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.025);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.025);
    } catch (e) {}
  }

  // ==========================================
  // 2. 五分頁路由切換系統 (Hash Router) 與動態引擎
  // ==========================================
  const VALID_PAGES = ['home', 'interactive', 'analytics', 'team', 'survey'];
  const prefersReducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let currentPage = 'home';

  // 4. 導航朱紅底線滑動追蹤 (桌機頂部 + 手機底部，使用純 GPU transform)
  function updateSlidingNavIndicator() {
    const nav = document.getElementById('desktop-nav');
    const indicator = document.getElementById('nav-sliding-indicator');
    if (nav && indicator) {
      const activeTab = nav.querySelector('.nav-tab.is-active');
      if (activeTab) {
        const navRect = nav.getBoundingClientRect();
        const tabRect = activeTab.getBoundingClientRect();
        if (tabRect.width > 0) {
          const x = tabRect.left - navRect.left;
          indicator.style.transform = `translateX(${x}px) scaleX(${tabRect.width / 100})`;
          indicator.style.opacity = '1';
        }
      } else {
        indicator.style.opacity = '0';
      }
    }

    const mobileNav = document.getElementById('mobile-bottom-nav');
    const mobileIndicator = document.getElementById('mobile-nav-sliding-indicator');
    if (mobileNav && mobileIndicator) {
      const activeMobileTab = mobileNav.querySelector('.mobile-nav-tab.is-active');
      if (activeMobileTab) {
        const navRect = mobileNav.getBoundingClientRect();
        const tabRect = activeMobileTab.getBoundingClientRect();
        if (tabRect.width > 0) {
          const lineW = tabRect.width * 0.5;
          const x = (tabRect.left - navRect.left) + (tabRect.width - lineW) / 2;
          mobileIndicator.style.transform = `translateX(${x}px) scaleX(${lineW / 100})`;
          mobileIndicator.style.opacity = '1';
        }
      } else {
        mobileIndicator.style.opacity = '0';
      }
    }
  }

  // 1. 主標題落紙浮現 (Editorial Mask Reveal)
  function triggerEditorialReveal(pageId) {
    if (prefersReducedMotion()) return;
    const pageEl = document.getElementById(`page-${pageId}`);
    if (!pageEl) return;
    const targets = pageEl.querySelectorAll('.editorial-mask-text');
    if (!targets.length) return;
    targets.forEach(el => el.classList.add('is-pre-reveal'));
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        targets.forEach((el, idx) => {
          setTimeout(() => el.classList.remove('is-pre-reveal'), idx * 100);
        });
      });
    });
  }

  // 2. 卡片依序錯落進場 (以父層群組觸發，確保每張卡片穩定間隔 140ms 依序浮現)
  function initScrollStagger() {
    const items = Array.from(document.querySelectorAll('.scroll-stagger-item'));
    if (!items.length) return;
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      items.forEach(el => el.classList.add('is-revealed'));
      return;
    }

    const groups = new Map();
    items.forEach(el => {
      const parent = el.parentElement;
      if (!groups.has(parent)) groups.set(parent, []);
      groups.get(parent).push(el);
    });

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const groupItems = groups.get(entry.target) || [];
          groupItems.forEach((card, idx) => {
            setTimeout(() => card.classList.add('is-revealed'), idx * 140);
          });
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -30% 0px', threshold: 0.1 });

    groups.forEach((_, parent) => {
      if (parent) observer.observe(parent);
    });
  }

  // 3. 數據平滑計數跳動 (Tabular Count-Up)
  function animateCountUp(el, targetVal, suffix = '', duration = 680) {
    if (!el) return;
    if (prefersReducedMotion() || targetVal === 0) {
      el.textContent = `${targetVal}${suffix}`;
      return;
    }
    const start = performance.now();
    function tick(now) {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = `${Math.round(eased * targetVal)}${suffix}`;
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  window.switchPage = function (pageId, opts) {
    const target = VALID_PAGES.includes(pageId) ? pageId : 'home';
    const skipHash = opts && opts.skipHash;
    const subMode = opts && opts.mode;

    if (!skipHash && window.location.hash !== `#${target}`) {
      window.location.hash = target;
    }

    currentPage = target;

    document.querySelectorAll('.page-view').forEach(sec => {
      sec.classList.toggle('is-active', sec.id === `page-${target}`);
    });

    document.querySelectorAll('[data-page-link]').forEach(link => {
      const active = link.getAttribute('data-page-link') === target;
      link.classList.toggle('is-active', active);
      if (active) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });

    requestAnimationFrame(updateSlidingNavIndicator);
    triggerEditorialReveal(target);

    if (target === 'interactive') {
      if (subMode) {
        switchInteractiveMode(subMode, true);
      } else if (currentInteractiveMode === 'draw') {
        requestAnimationFrame(resizeDrawCanvas);
      }
    }

    if (target === 'analytics') {
      renderAnalytics(true);
    }

    if (target === 'team') {
      renderTeamPage();
    }

    window.scrollTo({ top: 0, behavior: 'instant' });
    if (window.lucide) window.lucide.createIcons();
  };

  function handleHashChange() {
    const raw = (window.location.hash || '#home').replace('#', '').trim();
    const page = VALID_PAGES.includes(raw) ? raw : 'home';
    window.switchPage(page, { skipHash: true });
  }

  // ==========================================
  // 3. 網頁環境光 & 電子紙獨立日夜模式
  // ==========================================
  let isNightAmbient = false;

  window.toggleAmbientLight = function () {
    isNightAmbient = !isNightAmbient;
    playClickSound();
    const html = document.documentElement;
    const icon = document.getElementById('ambient-icon');
    if (isNightAmbient) {
      html.classList.add('night-ambient');
      if (icon) icon.setAttribute('data-lucide', 'sun');
      showToast('已切換至深夜房間環境光');
    } else {
      html.classList.remove('night-ambient');
      if (icon) icon.setAttribute('data-lucide', 'moon');
      showToast('已切換回白天自然光');
    }
    if (window.lucide) window.lucide.createIcons();
  };

  let isEpdNightMode = false;

  window.toggleEpdNightMode = function () {
    isEpdNightMode = !isEpdNightMode;
    playEinkSound();

    const toggleBtn = document.getElementById('epd-theme-toggle');
    if (toggleBtn) {
      toggleBtn.classList.toggle('is-epd-night', isEpdNightMode);
      toggleBtn.setAttribute('aria-pressed', isEpdNightMode ? 'true' : 'false');
    }

    document.querySelectorAll('.epd-screen').forEach(screen => {
      screen.classList.remove('eink-refresh');
      void screen.offsetWidth;
      screen.classList.add('eink-refresh');
      setTimeout(() => {
        screen.classList.toggle('epd-night', isEpdNightMode);
      }, 110);
      setTimeout(() => {
        screen.classList.remove('eink-refresh');
      }, 300);
    });

    showToast(isEpdNightMode ? '電子紙已切換為夜間深色水墨模式' : '電子紙已切換為日間紙白水墨模式');
  };

  // ==========================================
  // 4. 情境預設與電子紙刷新動畫
  // ==========================================
  const SCENARIO_PRESETS = {
    focus: {
      badge: "DO NOT DISTURB",
      title: "線上專案研討中",
      desc: "預計 17:30 結束，路過請放輕腳步",
      battery: 15
    },
    recharge: {
      badge: "SOCIAL RECHARGE",
      title: "今日社交電量已耗盡",
      desc: "只想安靜看書充電，暫時不想講話",
      battery: 20
    },
    away: {
      badge: "AWAY",
      title: "外出上課與圖書館",
      desc: "預計晚間 21:00 返家，包裹請先幫忙收",
      battery: 85
    },
    party: {
      badge: "WELCOME",
      title: "客廳有朋友到訪聚會",
      desc: "正在煮晚餐，歡迎出來一起吃",
      battery: 95
    }
  };

  function triggerEinkRefresh(panelId, callback) {
    const panel = document.getElementById(panelId);
    playEinkSound();
    if (!panel) {
      if (callback) callback();
      return;
    }
    panel.classList.remove('eink-refresh');
    void panel.offsetWidth;
    panel.classList.add('eink-refresh');
    setTimeout(() => {
      if (callback) callback();
    }, 110);
    setTimeout(() => {
      panel.classList.remove('eink-refresh');
    }, 300);
  }

  // ==========================================
  // 5. 第二頁：互動體驗（社交電量 / 留言板 / 塗鴉）
  // ==========================================
  let currentInteractiveMode = 'battery';

  window.switchInteractiveMode = function (mode, silent) {
    if (!['battery', 'notes', 'draw'].includes(mode)) return;
    currentInteractiveMode = mode;
    if (!silent) playEinkSound();

    // 更新三模式按鈕 (精巧單行排列，與電子紙日夜開關並排於 480px 外框上方)
    document.querySelectorAll('.mode-tab-btn').forEach(btn => {
      const active = btn.getAttribute('data-mode') === mode;
      if (active) {
        btn.className = 'mode-tab-btn tactile-btn px-2 sm:px-3 py-1.5 rounded-lg text-xs font-medium bg-stone-900 text-white shadow-xs flex items-center gap-1 whitespace-nowrap';
      } else {
        btn.className = 'mode-tab-btn tactile-btn px-2 sm:px-3 py-1.5 rounded-lg text-xs font-medium text-stone-700 hover:text-stone-900 flex items-center gap-1 whitespace-nowrap';
      }
    });

    // 切換左側控制台
    ['battery', 'notes', 'draw'].forEach(m => {
      const ctrl = document.getElementById(`ctrl-mode-${m}`);
      if (ctrl) ctrl.classList.toggle('hidden', m !== mode);
    });

    // 切換右側 3:2 電子紙螢幕內容（附水墨微刷新）
    const applyScreen = () => {
      ['battery', 'notes', 'draw'].forEach(m => {
        const view = document.getElementById(`epd-mode-${m}`);
        if (view) {
          view.classList.toggle('hidden', m !== mode);
          view.classList.toggle('flex', m === mode);
        }
      });

      const headerLabel = document.getElementById('interactive-hw-header');
      const footerLabel = document.getElementById('interactive-hw-footer');
      if (headerLabel && footerLabel) {
        if (mode === 'battery') {
          headerLabel.textContent = 'ROOM A · SOCIAL BATTERY';
          footerLabel.textContent = '社交電量模式 · 雙色 E-ink 0.28s 局部刷新';
        } else if (mode === 'notes') {
          headerLabel.textContent = 'FRIDGE · MEMO BOARD';
          footerLabel.textContent = '留言板模式 · 磁吸冰箱面板長駐顯示';
        } else {
          headerLabel.textContent = 'STUDIO · INK CANVAS';
          footerLabel.textContent = '塗鴉模式 · 支援滑鼠與觸控雙色水墨手繪';
        }
      }

      if (mode === 'draw') {
        requestAnimationFrame(resizeDrawCanvas);
      }
      if (window.lucide) window.lucide.createIcons();
    };

    if (silent) {
      applyScreen();
    } else {
      triggerEinkRefresh('interactive-epd-screen', applyScreen);
    }
  };

  // --- 模式 A：社交電量 ---
  window.selectScenario = function (key) {
    const preset = SCENARIO_PRESETS[key];
    if (!preset) return;

    document.querySelectorAll('.scenario-btn').forEach(btn => {
      const match = btn.getAttribute('data-scenario') === key;
      if (match) {
        btn.className = 'scenario-btn tactile-btn w-full p-3.5 rounded-xl border-2 border-stone-900 bg-stone-900 text-white font-medium text-left flex items-center justify-between shadow-xs';
      } else {
        btn.className = 'scenario-btn tactile-btn w-full p-3.5 rounded-xl border border-stone-200 bg-white hover:border-stone-400 text-stone-800 font-medium text-left flex items-center justify-between';
      }
    });

    triggerEinkRefresh('interactive-epd-screen', () => {
      state.sim.status = key;
      state.sim.badge = preset.badge;
      state.sim.title = preset.title;
      state.sim.desc = preset.desc;
      state.sim.battery = preset.battery;
      saveCurrentState();
      renderSimulatorDisplay();
    });
  };

  window.updateBatteryFromSlider = function (val) {
    state.sim.battery = parseInt(val, 10);
    renderSimulatorDisplay();
  };

  function renderSimulatorDisplay() {
    const badgeEl = document.getElementById('screen-status-badge');
    const titleEl = document.getElementById('screen-status-title');
    const descEl = document.getElementById('screen-status-desc');
    const batteryNum = document.getElementById('screen-battery-num');
    const batteryBar = document.getElementById('sim-battery-bar');
    const sliderLabel = document.getElementById('battery-val-label');
    const slider = document.getElementById('battery-slider');

    if (badgeEl) badgeEl.textContent = state.sim.badge;
    if (titleEl) titleEl.textContent = state.sim.title;
    if (descEl) descEl.textContent = state.sim.desc;
    if (batteryNum) batteryNum.textContent = `${state.sim.battery}%`;
    if (batteryBar) batteryBar.style.transform = `scaleX(${state.sim.battery / 100})`;
    if (sliderLabel) sliderLabel.textContent = `${state.sim.battery}%`;
    if (slider) {
      slider.value = state.sim.battery;
      slider.style.setProperty('--slider-pct', `${state.sim.battery}%`);
    }
  }

  // --- 模式 B：留言板 ---
  window.selectedNoteColor = 'white';

  window.setNoteColor = function (color) {
    playClickSound();
    window.selectedNoteColor = color;
    document.querySelectorAll('.note-color-btn').forEach(btn => {
      const match = btn.getAttribute('data-color') === color;
      btn.classList.toggle('ring-2', match);
      btn.classList.toggle('ring-stone-900', match);
    });
  };

  window.addNote = function (e) {
    if (e) e.preventDefault();
    const textInput = document.getElementById('note-text-input');
    const authorInput = document.getElementById('note-author-input');
    const text = textInput ? textInput.value.trim() : '';
    const author = authorInput ? authorInput.value.trim() : '室友';
    if (!text) return;

    const newNote = {
      id: Date.now(),
      author: author || '室友',
      text: text,
      color: window.selectedNoteColor || 'white',
      time: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })
    };

    state.notes.unshift(newNote);
    saveCurrentState();
    triggerEinkRefresh('interactive-epd-screen', () => renderNotes(newNote.id));
    if (textInput) textInput.value = '';
    showToast('便條已同步至電子紙留言板');
  };

  window.removeNote = function (id) {
    playTearSound();
    const card = document.getElementById(`note-card-${id}`);
    if (card) {
      card.classList.add('note-tearing');
      setTimeout(() => {
        state.notes = state.notes.filter(n => n.id !== id);
        saveCurrentState();
        triggerEinkRefresh('interactive-epd-screen', () => renderNotes());
        showToast('已撕下便條');
      }, 260);
    } else {
      state.notes = state.notes.filter(n => n.id !== id);
      saveCurrentState();
      renderNotes();
    }
  };

  function renderNotes(justAddedId) {
    const container = document.getElementById('notes-grid');
    const countBadge = document.getElementById('notes-count-badge');
    if (countBadge) countBadge.textContent = `${state.notes.length} 則便條`;
    if (!container) return;

    if (state.notes.length === 0) {
      container.innerHTML = `
        <div class="col-span-full py-12 text-center text-stone-500 text-xs border border-dashed border-stone-300 rounded-xl flex flex-col items-center justify-center gap-1.5">
          <span class="font-mono opacity-75">E-INK STANDBY · 0W</span>
          <span>目前沒有便條，從左側寫一張貼上同步板吧</span>
        </div>
      `;
      return;
    }

    container.innerHTML = state.notes.map(note => {
      const isRed = note.color === 'red';
      const noteVariant = isRed ? 'note-urgent' : '';
      const authorBadge = isRed ? 'bg-[#D93829] text-white' : 'note-author-default bg-stone-200/80 text-stone-800';
      const animClass = (justAddedId && note.id === justAddedId) ? 'note-drop-in' : '';
      return `
        <article id="note-card-${note.id}" class="note-item ${noteVariant} ${animClass} p-3.5 rounded-xl border flex flex-col justify-between space-y-2.5">
          <div class="flex items-center justify-between text-xs">
            <span class="px-2 py-0.5 rounded font-medium ${authorBadge}">${escapeHtml(note.author)}</span>
            <span class="text-stone-500 font-mono">${escapeHtml(note.time)}</span>
          </div>
          <p class="text-xs sm:text-sm leading-relaxed">${escapeHtml(note.text)}</p>
          <div class="flex justify-end pt-1 border-t border-stone-300/60">
            <button type="button" onclick="removeNote(${note.id})" class="text-xs text-stone-500 hover:text-[#D93829] transition-colors">
              撕下完成 ✕
            </button>
          </div>
        </article>
      `;
    }).join('');
  }

  // --- 模式 C：雙色水墨塗鴉板 ---
  let drawTool = 'black'; // 'black' | 'red' | 'eraser'
  let drawWidth = 3;
  let isDrawing = false;
  let drawStrokes = [];
  let currentStroke = null;

  window.setDrawTool = function (tool) {
    playClickSound();
    drawTool = tool;
    document.querySelectorAll('.draw-tool-btn').forEach(btn => {
      const active = btn.getAttribute('data-draw-tool') === tool;
      if (active) {
        btn.className = 'draw-tool-btn tactile-btn px-3 py-2 rounded-lg text-xs font-medium bg-stone-900 text-white border border-stone-900 flex items-center gap-1.5';
      } else {
        btn.className = 'draw-tool-btn tactile-btn px-3 py-2 rounded-lg text-xs font-medium bg-white text-stone-700 border border-stone-200 hover:border-stone-400 flex items-center gap-1.5';
      }
    });
  };

  window.setDrawWidth = function (size) {
    playClickSound();
    drawWidth = size;
    document.querySelectorAll('.draw-size-btn').forEach(btn => {
      const active = parseInt(btn.getAttribute('data-draw-size'), 10) === size;
      btn.classList.toggle('ring-2', active);
      btn.classList.toggle('ring-stone-900', active);
    });
  };

  window.undoDrawStroke = function () {
    if (drawStrokes.length === 0) return;
    playClickSound();
    drawStrokes.pop();
    redrawCanvas();
  };

  window.clearDrawCanvas = function () {
    drawStrokes = [];
    triggerEinkRefresh('interactive-epd-screen', () => {
      redrawCanvas();
      showToast('已清除塗鴉畫布');
    });
  };

  window.syncDrawToEink = function () {
    triggerEinkRefresh('interactive-epd-screen', () => {
      showToast('手繪塗鴉已無聲同步至電子紙看板');
    });
  };

  function resizeDrawCanvas() {
    const canvas = document.getElementById('epd-draw-canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redrawCanvas();
  }

  function redrawCanvas() {
    const canvas = document.getElementById('epd-draw-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);

    const isNight = document.getElementById('interactive-epd-screen')?.classList.contains('epd-night');
    const hint = document.getElementById('draw-empty-hint');
    if (hint) hint.classList.toggle('hidden', drawStrokes.length > 0);

    for (const stroke of drawStrokes) {
      if (stroke.points.length < 2) continue;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = stroke.width;
      if (stroke.tool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
      } else if (stroke.tool === 'red') {
        ctx.strokeStyle = '#D93829';
      } else {
        ctx.strokeStyle = isNight ? '#F2EFE9' : '#191816';
      }
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x * rect.width, stroke.points[0].y * rect.height);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x * rect.width, stroke.points[i].y * rect.height);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  function initDrawCanvas() {
    const canvas = document.getElementById('epd-draw-canvas');
    if (!canvas) return;

    function getPos(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
      };
    }

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      isDrawing = true;
      const pt = getPos(e);
      currentStroke = {
        tool: drawTool,
        width: drawTool === 'eraser' ? drawWidth * 4 : drawWidth,
        points: [pt, { x: pt.x + 0.0005, y: pt.y + 0.0005 }]
      };
      drawStrokes.push(currentStroke);
      redrawCanvas();
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!isDrawing || !currentStroke) return;
      e.preventDefault();
      currentStroke.points.push(getPos(e));
      redrawCanvas();
    });

    const stopDraw = () => {
      isDrawing = false;
      currentStroke = null;
    };
    canvas.addEventListener('pointerup', stopDraw);
    canvas.addEventListener('pointercancel', stopDraw);
    window.addEventListener('resize', () => {
      if (currentPage === 'interactive' && currentInteractiveMode === 'draw') {
        resizeDrawCanvas();
      }
    });
  }

  // ==========================================
  // 6. 第三頁：用戶回饋數據分析 (預設嚴格空白)
  // ==========================================
  function renderAnalytics(animate) {
    const list = state.surveyResponses || [];
    const total = list.length;
    const cfg = { ...DEFAULT_STATE.displaySettings, ...(state.displaySettings || {}) };
    const hiddenSet = new Set(cfg.hiddenQuestionIds || []);

    const placeholder = document.getElementById('analytics-placeholder');
    const placeholderText = placeholder ? placeholder.querySelector('p') : null;
    const wrap = document.getElementById('analytics-dynamic-wrap');
    const totalCard = document.getElementById('stat-total-card');
    const totalEl = document.getElementById('stat-total-count');

    if (cfg.publicVisible === false) {
      if (placeholder) placeholder.classList.remove('hidden');
      if (placeholderText) placeholderText.textContent = '數據統計整理中，敬請期待';
      if (wrap) wrap.classList.add('hidden');
      if (totalCard) totalCard.classList.add('hidden');
      return;
    }

    const chartQuestions = (state.customQuestions || []).filter(
      q => q && q.title && !hiddenSet.has(q.id) && (
        q.type === 'rating' ||
        ((q.type === 'single' || q.type === 'multi') && Array.isArray(q.options) && q.options.length > 0)
      )
    );

    if (total === 0 || chartQuestions.length === 0) {
      if (placeholder) placeholder.classList.remove('hidden');
      if (placeholderText) placeholderText.textContent = '尚無數據';
      if (wrap) wrap.classList.add('hidden');
      if (totalCard) totalCard.classList.add('hidden');
      return;
    }

    if (placeholder) placeholder.classList.add('hidden');
    if (wrap) wrap.classList.remove('hidden');
    if (totalCard) totalCard.classList.toggle('hidden', cfg.showTotalCount === false);

    if (totalEl) {
      if (animate) {
        animateCountUp(totalEl, total, '', 680);
      } else {
        totalEl.textContent = String(total);
      }
    }

    renderCustomAnalyticsCharts(list, animate, cfg, chartQuestions);
  }

  function formatStatMeta(count, pct, cfg, shouldAnim) {
    const parts = [];
    if (cfg.showCount !== false) parts.push(`${count} 人`);
    if (cfg.showPercent !== false) {
      parts.push(`(<span class="analytics-pct-num" data-pct-target="${pct}">${shouldAnim ? 0 : pct}</span>%)`);
    }
    return parts.join(' ');
  }

  function renderPieSvg(items, cfg) {
    const palette = [
      { bg: '#D93829', text: '#FFFFFF' },
      { bg: '#1A1918', text: '#FFFFFF' },
      { bg: '#5E5B55', text: '#FFFFFF' },
      { bg: '#8C857B', text: '#FFFFFF' },
      { bg: '#B5AEA3', text: '#1A1918' },
      { bg: '#D4CFC5', text: '#1A1918' },
      { bg: '#9E3B30', text: '#FFFFFF' },
      { bg: '#3A3732', text: '#FFFFFF' }
    ];
    const sum = items.reduce((a, b) => a + b.count, 0);
    if (sum === 0) return '';

    const cx = 110;
    const cy = 110;
    const r = 90;
    const activeItems = items.map((item, idx) => ({ ...item, origIdx: idx })).filter(it => it.count > 0);

    const shortText = (str, maxLen) => {
      const clean = String(str || '').replace(/（.*?）/g, '').trim();
      const lim = maxLen || 4;
      return clean.length > lim ? clean.slice(0, lim) + '…' : clean;
    };

    const buildTooltipShell = () => `
      <div class="pie-tooltip" aria-live="polite">
        <span class="pie-tooltip-dot"></span>
        <div class="pie-tooltip-body">
          <div class="pie-tooltip-label"></div>
          <div class="pie-tooltip-meta font-mono tabular-nums"></div>
        </div>
      </div>
    `;

    if (activeItems.length === 1) {
      const only = activeItems[0];
      const pal = palette[only.origIdx % palette.length];
      const pct = Math.round((only.count / only.denom) * 100);
      const subTxt = cfg.showPercent !== false ? `${pct}%` : `${only.count} 人`;
      const metaTxt = cfg.showCount !== false
        ? (cfg.showPercent !== false ? `${only.count} 人 (${pct}%)` : `${only.count} 人`)
        : `${pct}%`;
      return `
        <div class="pie-chart-wrap">
          ${buildTooltipShell()}
          <svg viewBox="0 0 220 220" class="w-52 h-52 shrink-0 overflow-visible" role="img" aria-label="互動式圓餅圖">
            <g class="pie-slice-group" tabindex="0" style="--pop-x: 0px; --pop-y: 0px;"
               data-label="${escapeHtml(only.label)}"
               data-meta="${escapeHtml(metaTxt)}"
               data-color="${pal.bg}">
              <circle cx="${cx}" cy="${cy}" r="${r}" fill="${pal.bg}" />
              <text x="${cx}" y="${cy - 6}" text-anchor="middle" fill="${pal.text}" font-size="13" font-weight="600" pointer-events="none">${escapeHtml(shortText(only.label, 5))}</text>
              <text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="${pal.text}" font-size="13" font-family="JetBrains Mono, monospace" pointer-events="none">${escapeHtml(subTxt)}</text>
            </g>
          </svg>
        </div>
      `;
    }

    let startAngle = -Math.PI / 2;
    const groups = [];

    activeItems.forEach((item) => {
      const ratio = item.count / sum;
      const angle = ratio * Math.PI * 2;
      const endAngle = startAngle + angle;
      const mid = startAngle + angle / 2;
      const x1 = cx + r * Math.cos(startAngle);
      const y1 = cy + r * Math.sin(startAngle);
      const x2 = cx + r * Math.cos(endAngle);
      const y2 = cy + r * Math.sin(endAngle);
      const largeArc = angle > Math.PI ? 1 : 0;
      const pal = palette[item.origIdx % palette.length];
      const pct = Math.round((item.count / item.denom) * 100);
      const subTxt = cfg.showPercent !== false ? `${pct}%` : `${item.count} 人`;
      const metaTxt = cfg.showCount !== false
        ? (cfg.showPercent !== false ? `${item.count} 人 (${pct}%)` : `${item.count} 人`)
        : `${pct}%`;

      const popDist = 6;
      const popX = (Math.cos(mid) * popDist).toFixed(1);
      const popY = (Math.sin(mid) * popDist).toFixed(1);

      let labelSvg = '';
      if (ratio >= 0.09) {
        const lr = ratio >= 0.45 ? r * 0.5 : r * 0.6;
        const lx = cx + lr * Math.cos(mid);
        const ly = cy + lr * Math.sin(mid);
        const maxChars = ratio >= 0.4 ? 5 : 4;
        labelSvg = `
          <text x="${lx.toFixed(1)}" y="${(ly - 4).toFixed(1)}" text-anchor="middle" fill="${pal.text}" font-size="11" font-weight="600" pointer-events="none">${escapeHtml(shortText(item.label, maxChars))}</text>
          <text x="${lx.toFixed(1)}" y="${(ly + 11).toFixed(1)}" text-anchor="middle" fill="${pal.text}" font-size="11" font-family="JetBrains Mono, monospace" pointer-events="none">${escapeHtml(subTxt)}</text>
        `;
      }

      groups.push(`
        <g class="pie-slice-group" tabindex="0" style="--pop-x: ${popX}px; --pop-y: ${popY}px;"
           data-label="${escapeHtml(item.label)}"
           data-meta="${escapeHtml(metaTxt)}"
           data-color="${pal.bg}">
          <path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${pal.bg}" stroke="#FFFFFF" stroke-width="1.4" />
          ${labelSvg}
        </g>
      `);
      startAngle = endAngle;
    });

    return `
      <div class="pie-chart-wrap">
        ${buildTooltipShell()}
        <svg viewBox="0 0 220 220" class="w-52 h-52 shrink-0 overflow-visible" role="img" aria-label="互動式圓餅圖">
          ${groups.join('')}
        </svg>
      </div>
    `;
  }

  function bindPieInteractions(container) {
    if (!container) return;
    const wraps = container.querySelectorAll('.pie-chart-wrap');
    wraps.forEach((wrap) => {
      const tooltip = wrap.querySelector('.pie-tooltip');
      const dot = wrap.querySelector('.pie-tooltip-dot');
      const labelEl = wrap.querySelector('.pie-tooltip-label');
      const metaEl = wrap.querySelector('.pie-tooltip-meta');
      const slices = wrap.querySelectorAll('.pie-slice-group');

      const activate = (slice) => {
        wrap.classList.add('has-hover');
        slices.forEach((s) => s.classList.toggle('is-hovered', s === slice));
        if (tooltip && labelEl && metaEl && dot) {
          labelEl.textContent = slice.getAttribute('data-label') || '';
          metaEl.textContent = slice.getAttribute('data-meta') || '';
          dot.style.backgroundColor = slice.getAttribute('data-color') || '#191816';
          tooltip.classList.add('is-visible');
        }
      };

      const clear = () => {
        wrap.classList.remove('has-hover');
        slices.forEach((s) => s.classList.remove('is-hovered'));
        if (tooltip) tooltip.classList.remove('is-visible');
      };

      slices.forEach((slice) => {
        slice.addEventListener('pointerenter', () => activate(slice));
        slice.addEventListener('focus', () => activate(slice));
        slice.addEventListener('click', (e) => {
          e.stopPropagation();
          if (slice.classList.contains('is-hovered')) clear();
          else activate(slice);
        });
      });

      wrap.addEventListener('pointerleave', clear);
      wrap.addEventListener('focusout', (e) => {
        if (!wrap.contains(e.relatedTarget)) clear();
      });
    });
  }

  function renderCustomAnalyticsCharts(responses, animate, cfg, chartQuestions) {
    const container = document.getElementById('analytics-custom-charts');
    if (!container) return;

    if (!chartQuestions || chartQuestions.length === 0) {
      container.innerHTML = '';
      return;
    }

    const shouldAnim = Boolean(animate) && !prefersReducedMotion();
    const style = cfg.chartStyle || 'bar';

    container.className = style === 'donut'
      ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch auto-rows-fr'
      : 'space-y-6';

    container.innerHTML = chartQuestions.map(q => {
      const answered = responses.filter(r => {
        const found = (r.customAnswers || []).find(a => a.qId === q.id);
        if (!found) return false;
        return Array.isArray(found.answer) ? found.answer.length > 0 : Boolean(String(found.answer || '').trim());
      });
      const total = answered.length;

      let items = [];
      let badgeHtml = `<span class="text-xs text-stone-400 shrink-0">${q.type === 'multi' ? '可複選統計' : '單選統計'}</span>`;
      let avgDisplay = '0.0';

      if (q.type === 'rating') {
        const scores = answered.map(r => {
          const found = (r.customAnswers || []).find(a => a.qId === q.id);
          return Math.max(1, Math.min(5, parseInt(found.answer, 10) || 0));
        }).filter(n => n >= 1 && n <= 5);
        avgDisplay = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '0.0';
        badgeHtml = scores.length
          ? `<span class="text-xs font-mono font-bold text-[#D93829] shrink-0">平均 ${avgDisplay} / 5.0 ♥</span>`
          : `<span class="text-xs text-stone-400 shrink-0">1-5 顆紅心</span>`;
        items = [5, 4, 3, 2, 1].map(lv => ({
          label: `${lv} 顆心`,
          labelHtml: `<span class="font-medium text-stone-700 font-mono tabular-nums">${lv} <span class="text-[#D93829]">♥</span></span>`,
          count: scores.filter(s => s === lv).length,
          denom: scores.length || 1
        }));
      } else {
        items = (q.options || []).map(opt => ({
          label: opt,
          labelHtml: `<span class="text-stone-700 font-medium">${escapeHtml(opt)}</span>`,
          count: answered.filter(r => {
            const found = (r.customAnswers || []).find(a => a.qId === q.id);
            if (!found) return false;
            return Array.isArray(found.answer) ? found.answer.includes(opt) : found.answer === opt;
          }).length,
          denom: total || 1
        }));
      }

      if (cfg.sortOrder === 'desc') {
        items = [...items].sort((a, b) => b.count - a.count);
      }

      let bodyHtml = `<div class="py-6 text-center text-xs text-stone-400">尚無回饋資料</div>`;
      if (total > 0) {
        const maxCount = Math.max(...items.map(c => c.count), 1);

        if (q.type === 'rating') {
          const avgNum = parseFloat(avgDisplay) || 0;
          const avgScale = Math.max(0, Math.min(1, avgNum / 5));
          const countHint = cfg.showCount !== false
            ? `<span class="text-xs font-mono text-stone-400">共 ${total} 人評分</span>`
            : '';
          if (style === 'donut') {
            const svg = renderPieSvg(items, cfg);
            bodyHtml = `<div class="flex-1 flex flex-col items-center justify-center pt-1 pb-2">${svg}</div>`;
          } else {
            bodyHtml = `
              <div class="space-y-2.5 pt-1">
                <div class="flex items-baseline justify-between gap-2">
                  <span class="text-2xl font-bold font-mono tabular-nums text-[#D93829]">${avgDisplay} <span class="text-sm font-normal text-stone-400">/ 5.0 ♥</span></span>
                  ${countHint}
                </div>
                <div class="w-full h-2.5 rounded-full bg-stone-200 overflow-hidden">
                  <div class="analytics-bar-fill ${shouldAnim ? 'is-bar-reset' : ''} h-full w-full rounded-full bg-[#D93829]" data-bar-scale="${avgScale}" style="transform: scaleX(${shouldAnim ? 0 : avgScale});"></div>
                </div>
              </div>
            `;
          }
        } else if (style === 'column') {
          const colsHtml = items.map((item) => {
            const pct = Math.round((item.count / item.denom) * 100);
            const hPct = Math.max(pct, item.count > 0 ? 6 : 2);
            const isTop = item.count > 0 && item.count === maxCount;
            const barColor = isTop ? 'bg-[#D93829]' : 'bg-stone-800';
            const topVal = cfg.showPercent !== false ? `${pct}%` : `${item.count}人`;
            const shortOpt = item.label.replace(/（.*?）/g, '').trim();
            return `
              <div class="flex-1 min-w-[60px] flex flex-col items-center gap-2">
                <span class="text-xs font-mono tabular-nums ${isTop ? 'text-[#D93829] font-bold' : 'text-stone-500'}">${topVal}</span>
                <div class="w-full max-w-[44px] h-36 bg-stone-100 rounded-t-lg flex items-end overflow-hidden">
                  <div class="analytics-col-fill w-full rounded-t-lg ${barColor} transition-transform duration-700 origin-bottom" style="height: ${hPct}%;"></div>
                </div>
                <div class="text-xs text-stone-700 text-center leading-snug break-words w-full" title="${escapeHtml(item.label)}">${escapeHtml(shortOpt.length > 10 ? shortOpt.slice(0, 10) + '…' : shortOpt)}</div>
                ${cfg.showCount !== false ? `<span class="text-xs font-mono text-stone-400">${item.count} 人</span>` : ''}
              </div>
            `;
          }).join('');
          bodyHtml = `
            <div class="pt-2 overflow-x-auto">
              <div class="flex items-end gap-3 sm:gap-5 border-b border-stone-200 pb-3 min-w-[320px]">
                ${colsHtml}
              </div>
            </div>
          `;
        } else if (style === 'cards') {
          bodyHtml = `<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">` + items.map(item => {
            const pct = Math.round((item.count / item.denom) * 100);
            const isTop = item.count > 0 && item.count === maxCount;
            return `
              <div class="p-4 rounded-xl border ${isTop ? 'border-[#D93829]/40 bg-[#D93829]/5' : 'border-stone-200 bg-stone-50/60'} space-y-1.5">
                <div class="text-xs leading-snug">${item.labelHtml}</div>
                <div class="text-xl font-bold font-mono tabular-nums ${isTop ? 'text-[#D93829]' : 'text-stone-900'}">
                  ${cfg.showPercent !== false ? `<span class="analytics-pct-num" data-pct-target="${pct}">${shouldAnim ? 0 : pct}</span>%` : `${item.count} 人`}
                </div>
                ${(cfg.showCount !== false && cfg.showPercent !== false) ? `<div class="text-xs font-mono text-stone-400">${item.count} 人</div>` : ''}
              </div>
            `;
          }).join('') + `</div>`;
        } else if (style === 'donut') {
          const svg = renderPieSvg(items, cfg);
          bodyHtml = `<div class="flex-1 flex flex-col items-center justify-center pt-1 pb-2">${svg}</div>`;
        } else {
          const gridClass = 'grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5';
          bodyHtml = `<div class="${gridClass}">` + items.map(item => {
            const pct = Math.round((item.count / item.denom) * 100);
            const isTop = item.count > 0 && item.count === maxCount;
            const barColor = isTop ? 'bg-[#D93829]' : 'bg-stone-700';
            return `
              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-xs gap-2">
                  <span>${item.labelHtml}</span>
                  <span class="font-mono tabular-nums text-stone-500 shrink-0">${formatStatMeta(item.count, pct, cfg, shouldAnim)}</span>
                </div>
                <div class="w-full h-2 rounded-full bg-stone-200 overflow-hidden">
                  <div class="analytics-bar-fill ${shouldAnim ? 'is-bar-reset' : ''} h-full w-full rounded-full ${barColor}" data-bar-scale="${pct / 100}" style="transform: scaleX(${shouldAnim ? 0 : pct / 100});"></div>
                </div>
              </div>
            `;
          }).join('') + `</div>`;
        }
      }

      const headerHtml = style === 'donut'
        ? `<div class="space-y-2">
            <h2 class="text-[15px] font-bold text-stone-900 leading-relaxed min-w-0 break-words">${escapeHtml(q.title)}</h2>
            <div class="flex justify-end">${badgeHtml}</div>
          </div>`
        : `<div class="flex items-center justify-between gap-3">
            <h2 class="text-[15px] sm:text-base font-bold text-stone-900 leading-relaxed min-w-0 break-words">${escapeHtml(q.title)}</h2>
            ${badgeHtml}
          </div>`;

      const cardClass = style === 'donut'
        ? 'paper-card p-5 sm:p-6 h-full flex flex-col gap-4'
        : 'paper-card p-5 sm:p-6 space-y-4';

      return `
        <div class="${cardClass}">
          ${headerHtml}
          ${bodyHtml}
        </div>
      `;
    }).join('');

    if (style === 'donut') {
      bindPieInteractions(container);
    }

    if (shouldAnim) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const bars = container.querySelectorAll('.analytics-bar-fill');
          const pctEls = container.querySelectorAll('.analytics-pct-num');
          bars.forEach((bar, idx) => {
            setTimeout(() => {
              bar.classList.remove('is-bar-reset');
              bar.style.transform = `scaleX(${bar.dataset.barScale})`;
            }, idx * 70);
          });
          pctEls.forEach((pEl, idx) => {
            const targetPct = parseInt(pEl.dataset.pctTarget || '0', 10);
            setTimeout(() => animateCountUp(pEl, targetPct, '', 640), idx * 70);
          });
        });
      });
    }
  }

  window.selectHeartRating = function (qId, score) {
    playClickSound();
    const input = document.getElementById(`custom-q-rating-${qId}`);
    if (input) input.value = String(score);
    const group = document.getElementById(`heart-group-${qId}`);
    if (group) {
      group.querySelectorAll('.heart-rate-btn').forEach(btn => {
        const val = parseInt(btn.getAttribute('data-heart-val') || '0', 10);
        const filled = val <= score;
        btn.classList.toggle('text-[#D93829]', filled);
        btn.classList.toggle('text-stone-300', !filled);
        btn.classList.toggle('scale-110', val === score);
        btn.setAttribute('aria-pressed', filled ? 'true' : 'false');
      });
    }
    const readout = document.getElementById(`heart-readout-${qId}`);
    if (readout) readout.textContent = `${score} / 5 顆心`;
  };

  window.handleDynamicOptionChange = function (qId, inputEl) {
    playClickSound();
    const questions = state.customQuestions || [];
    const q = questions.find(item => item.id === qId);
    if (!q) return;

    // 1. 跳題邏輯（例如 Q1 選「獨居（無同住者）」直接跳至提交表單）
    if (q.skipAllIfValue) {
      const isSkip = inputEl.checked && inputEl.value === q.skipAllIfValue;
      const notice = document.getElementById('survey-skip-notice');
      if (notice) notice.classList.toggle('hidden', !isSkip);
      document.querySelectorAll('#survey-custom-questions-container .survey-q-block').forEach((block, idx) => {
        if (idx > 0) block.classList.toggle('hidden', isSkip);
      });
    }

    // 2. 多選題互斥與最多選取數量限制（例如 Q3 限選 1-3 項、互斥「以上皆無」）
    if (q.type === 'multi') {
      const form = document.getElementById('survey-step-form');
      if (!form) return;
      const allCbs = Array.from(form.querySelectorAll(`input[name="custom-q-${qId}"]`));
      if (q.exclusiveOption) {
        if (inputEl.value === q.exclusiveOption && inputEl.checked) {
          allCbs.forEach(cb => { if (cb.value !== q.exclusiveOption) cb.checked = false; });
        } else if (inputEl.value !== q.exclusiveOption && inputEl.checked) {
          const exc = allCbs.find(cb => cb.value === q.exclusiveOption);
          if (exc) exc.checked = false;
        }
      }
      if (q.maxSelect && q.maxSelect > 0) {
        const checked = allCbs.filter(cb => cb.checked);
        if (checked.length > q.maxSelect) {
          inputEl.checked = false;
          showToast(`此題最多限選 ${q.maxSelect} 項`);
        }
      }
    }
  };

  function renderSurveyCustomQuestions() {
    const emptyEl = document.getElementById('survey-empty-state');
    const flowWrap = document.getElementById('survey-flow-wrapper');
    const container = document.getElementById('survey-custom-questions-container');
    if (!container) return;

    const questions = state.customQuestions || [];
    if (questions.length === 0) {
      if (emptyEl) emptyEl.classList.remove('hidden');
      if (flowWrap) flowWrap.classList.add('hidden');
      container.innerHTML = '';
      return;
    }

    if (emptyEl) emptyEl.classList.add('hidden');
    if (flowWrap) flowWrap.classList.remove('hidden');

    container.innerHTML = questions.map((q, idx) => {
      const qNum = idx + 1;
      const reqMark = q.required ? '<span class="text-[#D93829] ml-0.5">*</span>' : '';
      const multiHint = q.maxSelect ? `（複選，限選 1-${q.maxSelect} 項）` : '（可複選）';
      const typeHint = q.type === 'multi'
        ? multiHint
        : (q.type === 'rating' ? '（1-5 顆紅心）' : (q.type === 'text' ? (q.required ? '' : '（選填）') : ''));

      const sectionHtml = q.section
        ? `<div class="pt-4 first:pt-0 pb-1 border-b border-stone-200"><span class="text-xs font-bold tracking-wide text-[#D93829]">${escapeHtml(q.section)}</span></div>`
        : '';

      const skipNoticeHtml = (idx === 0 && q.skipAllIfValue)
        ? `<div id="survey-skip-notice" class="hidden p-4 rounded-xl bg-stone-50 border border-stone-200 text-xs sm:text-sm text-stone-600">因您目前為獨居（無同住者），後續同住情境題目已自動略過，請直接點擊下方「送出問卷回饋」即可！</div>`
        : '';

      if (q.type === 'text') {
        const ph = q.placeholder || '請輸入您的回答（限 200 字內）...';
        return `
          <div class="survey-q-block space-y-3">
            ${sectionHtml}
            <div class="space-y-1.5">
              <label for="custom-q-text-${escapeHtml(q.id)}" class="text-sm font-bold text-stone-900 block leading-relaxed">Q${qNum}. ${escapeHtml(q.title)}${typeHint}${reqMark}</label>
              <textarea id="custom-q-text-${escapeHtml(q.id)}" rows="3" maxlength="200" placeholder="${escapeHtml(ph)}" class="w-full px-3 py-2 text-sm rounded-lg border border-stone-200 bg-white focus:outline-none focus:border-stone-900 resize-none"></textarea>
            </div>
          </div>
        `;
      }

      if (q.type === 'rating') {
        const heartsHtml = [1, 2, 3, 4, 5].map(n => `
          <button type="button" data-heart-val="${n}" onclick="selectHeartRating('${escapeHtml(q.id)}', ${n})" aria-label="${n} 顆心" aria-pressed="false" class="heart-rate-btn tactile-btn text-3xl sm:text-4xl leading-none text-stone-300 hover:text-[#D93829]/80 transition-colors duration-150 px-1 py-1">
            ♥
          </button>
        `).join('');
        return `
          <div class="survey-q-block space-y-3">
            ${sectionHtml}
            <fieldset class="space-y-3">
              <div class="flex items-start justify-between gap-2">
                <legend class="text-sm font-bold text-stone-900 leading-relaxed">Q${qNum}. ${escapeHtml(q.title)}${typeHint}${reqMark}</legend>
                <span id="heart-readout-${escapeHtml(q.id)}" class="text-xs font-mono text-stone-400 shrink-0 pt-0.5">尚未評分</span>
              </div>
              <input type="hidden" id="custom-q-rating-${escapeHtml(q.id)}" value="" />
              <div class="p-4 rounded-xl border border-stone-200 bg-white space-y-2">
                <div id="heart-group-${escapeHtml(q.id)}" class="flex items-center justify-center gap-2 sm:gap-3">
                  ${heartsHtml}
                </div>
                ${(q.minLabel || q.maxLabel) ? `
                  <div class="flex items-center justify-between gap-2 text-xs text-stone-500 pt-1">
                    <span>${escapeHtml(q.minLabel || '')}</span>
                    <span class="text-right">${escapeHtml(q.maxLabel || '')}</span>
                  </div>
                ` : ''}
              </div>
            </fieldset>
          </div>
        `;
      }

      const inputType = q.type === 'multi' ? 'checkbox' : 'radio';
      const gridCols = (q.options || []).some(o => o.length > 16) ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2';
      const optsHtml = (q.options || []).map(opt => `
        <label class="survey-option-card cursor-pointer p-3.5 rounded-xl border border-stone-200 bg-white text-sm flex items-center gap-2.5">
          <input type="${inputType}" name="custom-q-${escapeHtml(q.id)}" value="${escapeHtml(opt)}" onchange="handleDynamicOptionChange('${escapeHtml(q.id)}', this)" class="accent-[#D93829] shrink-0" />
          <span class="leading-snug">${escapeHtml(opt)}</span>
        </label>
      `).join('');

      return `
        <div class="survey-q-block space-y-3">
          ${sectionHtml}
          <fieldset class="space-y-3">
            <legend class="text-sm font-bold text-stone-900 leading-relaxed">Q${qNum}. ${escapeHtml(q.title)}${typeHint}${reqMark}</legend>
            <div class="grid ${gridCols} gap-2.5">${optsHtml}</div>
          </fieldset>
          ${skipNoticeHtml}
        </div>
      `;
    }).join('');
  }

  // ==========================================
  // 7. 第四頁：團隊介紹（同行條列，資料由管理員後台雲端同步）
  // ==========================================
  function normalizeTeamMember(raw) {
    if (raw && Array.isArray(raw.fields)) {
      return {
        id: raw.id || Date.now(),
        fields: raw.fields.map(f => ({
          label: String(f.label || ''),
          value: String(f.value || '')
        }))
      };
    }
    // 兼容舊版 { title, content } 格式
    if (raw && (raw.title || raw.content)) {
      return {
        id: raw.id || Date.now(),
        fields: [
          { label: '職位', value: '' },
          { label: '姓名', value: String(raw.title || '') },
          { label: '學號', value: '' },
          { label: '介紹', value: String(raw.content || '') }
        ]
      };
    }
    return createDefaultTeamMember();
  }

  function renderTeamPage() {
    const container = document.getElementById('team-content-container');
    if (!container) return;

    const validMembers = (state.teamBlocks || [])
      .map(normalizeTeamMember)
      .map(m => ({
        id: m.id,
        fields: m.fields.filter(f => (f.label && f.label.trim()) && (f.value && f.value.trim()))
      }))
      .filter(m => m.fields.length > 0);

    if (validMembers.length === 0) {
      container.innerHTML = `
        <div class="paper-card py-14 px-6 text-center">
          <span class="text-sm text-stone-500">無</span>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        ${validMembers.map(member => `
          <article class="paper-card p-7 sm:p-8 team-prose">
            <dl class="space-y-3">
              ${member.fields.map(f => `
                <div class="flex items-baseline gap-4 text-sm sm:text-base">
                  <dt class="w-16 sm:w-20 shrink-0 text-stone-500 font-medium">${escapeHtml(f.label)}</dt>
                  <dd class="text-stone-900 leading-relaxed whitespace-pre-line min-w-0 flex-1">${escapeHtml(f.value)}</dd>
                </div>
              `).join('')}
            </dl>
          </article>
        `).join('')}
      </div>
    `;
  }

  // ==========================================
  // 8. 第五頁：表單（同意閘門 -> 動態題目 -> 感謝）
  // ==========================================
  window.acceptSurveyConsent = function () {
    playClickSound();
    const stepConsent = document.getElementById('survey-step-consent');
    const stepDeclined = document.getElementById('survey-step-declined');
    const stepForm = document.getElementById('survey-step-form');
    const stepThanks = document.getElementById('survey-step-thanks');
    if (stepConsent) stepConsent.classList.add('hidden');
    if (stepDeclined) stepDeclined.classList.add('hidden');
    if (stepThanks) stepThanks.classList.add('hidden');
    if (stepForm) stepForm.classList.remove('hidden');
  };

  window.declineSurveyConsent = function () {
    playClickSound();
    const stepConsent = document.getElementById('survey-step-consent');
    const stepDeclined = document.getElementById('survey-step-declined');
    const stepForm = document.getElementById('survey-step-form');
    const stepThanks = document.getElementById('survey-step-thanks');
    if (stepConsent) stepConsent.classList.add('hidden');
    if (stepForm) stepForm.classList.add('hidden');
    if (stepThanks) stepThanks.classList.add('hidden');
    if (stepDeclined) stepDeclined.classList.remove('hidden');
  };

  window.submitSurveyForm = async function (e) {
    e.preventDefault();
    const form = e.target;
    const questions = state.customQuestions || [];
    if (questions.length === 0) return;

    const customAnswers = [];
    let skippedRest = false;
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (skippedRest && i > 0) break;

      if (q.type === 'text') {
        const val = (document.getElementById(`custom-q-text-${q.id}`)?.value || '').trim().slice(0, 200);
        if (q.required && !val) {
          showToast(`請填寫必填題目：Q${i + 1}`);
          return;
        }
        if (val) {
          customAnswers.push({ qId: q.id, title: q.title, type: q.type, answer: val });
        }
      } else if (q.type === 'rating') {
        const val = (document.getElementById(`custom-q-rating-${q.id}`)?.value || '').trim();
        if (q.required && !val) {
          showToast(`請點選紅心評分：Q${i + 1}`);
          return;
        }
        if (val) {
          customAnswers.push({ qId: q.id, title: q.title, type: q.type, answer: val });
        }
      } else if (q.type === 'multi') {
        const vals = Array.from(form.querySelectorAll(`input[name="custom-q-${q.id}"]:checked`)).map(el => el.value);
        if (q.required && vals.length === 0) {
          showToast(`請至少勾選一項：Q${i + 1}`);
          return;
        }
        if (q.maxSelect && vals.length > q.maxSelect) {
          showToast(`Q${i + 1} 最多限選 ${q.maxSelect} 項`);
          return;
        }
        if (vals.length > 0) {
          customAnswers.push({ qId: q.id, title: q.title, type: q.type, answer: vals });
        }
      } else {
        const val = form.querySelector(`input[name="custom-q-${q.id}"]:checked`)?.value || '';
        if (q.required && !val) {
          showToast(`請選擇必填題目：Q${i + 1}`);
          return;
        }
        if (val) {
          customAnswers.push({ qId: q.id, title: q.title, type: q.type, answer: val });
          if (q.skipAllIfValue && val === q.skipAllIfValue) {
            skippedRest = true;
          }
        }
      }
    }

    playEinkSound();
    const nowMs = Date.now();
    const entry = {
      customAnswers,
      timestamp: new Date().toLocaleString('zh-TW', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }),
      createdAtMs: nowMs
    };

    let savedToCloud = false;
    if (db) {
      try {
        await db.collection('survey_responses').add(entry);
        savedToCloud = true;
      } catch (err) {
        console.warn('Cloud survey save failed, falling back to local:', err);
      }
    }

    if (!savedToCloud) {
      state.surveyResponses.unshift({ id: String(nowMs), ...entry });
      saveCurrentState();
      renderAnalytics();
    }

    form.reset();
    renderSurveyCustomQuestions();
    document.getElementById('survey-step-form')?.classList.add('hidden');
    document.getElementById('survey-step-thanks')?.classList.remove('hidden');
    showToast(savedToCloud ? '已即時同步至雲端數據' : '已記錄您的表單回饋');
  };

  window.resetSurveyFlow = function () {
    playClickSound();
    document.getElementById('survey-step-thanks')?.classList.add('hidden');
    document.getElementById('survey-step-declined')?.classList.add('hidden');
    document.getElementById('survey-step-form')?.classList.add('hidden');
    document.getElementById('survey-step-consent')?.classList.remove('hidden');
  };

  // ==========================================
  // 9. 模態框與網站微後台抽屜
  // ==========================================
  window.openPreorderModal = function () {
    playClickSound();
    document.getElementById('preorder-modal')?.classList.remove('hidden');
  };

  window.closePreorderModal = function () {
    playClickSound();
    document.getElementById('preorder-modal')?.classList.add('hidden');
  };

  window.submitPreorder = function (e) {
    e.preventDefault();
    playEinkSound();
    window.closePreorderModal();
    showToast('已收到體驗預約申請');
    e.target.reset();
  };

  function renderCmsView() {
    const navTag = document.getElementById('nav-badge-text');
    const annEl = document.getElementById('view-announcement');
    if (navTag) {
      if (state.cms.tag && state.cms.tag.trim()) {
        navTag.textContent = state.cms.tag.trim();
        navTag.classList.remove('hidden');
      } else {
        navTag.textContent = '';
        navTag.classList.add('hidden');
      }
    }
    if (annEl) {
      if (state.cms.announcement && state.cms.announcement.trim()) {
        annEl.textContent = state.cms.announcement.trim();
        annEl.classList.remove('hidden');
      } else {
        annEl.textContent = '';
        annEl.classList.add('hidden');
      }
    }
  }

  // ==========================================
  // 10. 圓形線條自訂鼠標引擎 (GPU Scale + 自適應亮暗)
  // ==========================================
  function initCustomCursor() {
    const ring = document.getElementById('custom-cursor-ring');
    const dot = document.getElementById('custom-cursor-dot');
    if (!ring || !dot) return;
    if (window.matchMedia('(hover: none) or (pointer: coarse)').matches) return;

    let mouseX = -100, mouseY = -100, ringX = -100, ringY = -100, ringScale = 1, isVisible = false;

    function checkIsDark(el) {
      if (!el) return false;
      const epdScreen = el.closest && el.closest('.epd-screen');
      if (epdScreen) return epdScreen.classList.contains('epd-night');
      const epdSwitch = el.closest && el.closest('.epd-theme-switch');
      if (epdSwitch) return epdSwitch.classList.contains('is-epd-night');
      if (el.closest && el.closest('.epd-frame, .bg-stone-900, .bg-stone-950, .bg-black, .bg-stone-800, #toast-box')) {
        return true;
      }
      if (document.documentElement.classList.contains('night-ambient')) {
        if (el.closest && el.closest('button.bg-stone-900, a.bg-stone-900')) return false;
        return true;
      }
      return false;
    }

    window.addEventListener('pointermove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      dot.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0) translate(-50%, -50%)`;

      const isDark = checkIsDark(e.target);
      ring.classList.toggle('is-light-mode', isDark);
      dot.classList.toggle('is-light-mode', isDark);

      if (!isVisible) {
        isVisible = true;
        ring.classList.add('is-visible');
        dot.classList.add('is-visible');
        ringX = mouseX;
        ringY = mouseY;
      }
    }, { passive: true });

    document.addEventListener('mouseleave', () => {
      ring.classList.remove('is-visible');
      dot.classList.remove('is-visible');
      isVisible = false;
    });

    const INTERACTIVE_SELECTOR = 'a, button, input, textarea, select, label.survey-option-card, [role="button"], .tactile-btn';

    document.addEventListener('pointerover', (e) => {
      if (e.target && e.target.closest(INTERACTIVE_SELECTOR)) {
        ring.classList.add('is-hovering');
        dot.classList.add('is-hovering');
      }
    }, { passive: true });

    document.addEventListener('pointerout', (e) => {
      if (e.target && e.target.closest(INTERACTIVE_SELECTOR)) {
        const related = e.relatedTarget ? e.relatedTarget.closest(INTERACTIVE_SELECTOR) : null;
        if (!related) {
          ring.classList.remove('is-hovering');
          dot.classList.remove('is-hovering');
        }
      }
    }, { passive: true });

    window.addEventListener('pointerdown', () => ring.classList.add('is-clicking'), { passive: true });
    window.addEventListener('pointerup', () => ring.classList.remove('is-clicking'), { passive: true });

    function renderCursor() {
      if (isVisible) {
        ringX += (mouseX - ringX) * 0.22;
        ringY += (mouseY - ringY) * 0.22;
        const targetScale = ring.classList.contains('is-clicking') ? 0.88 : (ring.classList.contains('is-hovering') ? 1.56 : 1);
        ringScale += (targetScale - ringScale) * 0.2;
        ring.style.transform = `translate3d(${ringX.toFixed(2)}px, ${ringY.toFixed(2)}px, 0) translate(-50%, -50%) scale(${ringScale.toFixed(3)})`;
      }
      requestAnimationFrame(renderCursor);
    }
    requestAnimationFrame(renderCursor);
  }

  // ==========================================
  // 10.5 主頁互動：前後對照滑桿 & 3D 結構拆解
  // ==========================================
  const HOME_EXPLODE_FACTOR = 0.78;
  let homeActiveLayer = 0;

  window.setHomeCompareSplit = function (pct) {
    const stage = document.getElementById('home-compare-stage');
    if (!stage) return;
    const clamped = Math.max(0, Math.min(100, pct));
    stage.style.setProperty('--split', clamped + '%');
  };

  function initHomeCompareSlider() {
    const stage = document.getElementById('home-compare-stage');
    if (!stage) return;

    let dragging = false;
    const updateFromClientX = (clientX) => {
      const r = stage.getBoundingClientRect();
      if (!r.width) return;
      const pct = ((clientX - r.left) / r.width) * 100;
      window.setHomeCompareSplit(pct);
    };

    stage.addEventListener('pointerdown', (e) => {
      dragging = true;
      stage.setPointerCapture(e.pointerId);
      updateFromClientX(e.clientX);
    });

    stage.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      updateFromClientX(e.clientX);
    });

    const endDrag = () => { dragging = false; };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
  }

  function updateHomeExplodeTransforms() {
    const layers = document.querySelectorAll('[data-home-layer]');
    const stepY = 38 * HOME_EXPLODE_FACTOR;
    const stepZ = 22 * HOME_EXPLODE_FACTOR;
    layers.forEach((el) => {
      const idx = Number(el.getAttribute('data-home-layer'));
      const isSelected = idx === homeActiveLayer;
      const offsetY = (idx - 2) * stepY;
      const offsetZ = (2 - idx) * stepZ;
      const pullX = isSelected ? 48 : 0;
      el.style.transform = `translate3d(${pullX}px, ${offsetY.toFixed(1)}px, ${offsetZ.toFixed(1)}px)`;
      el.classList.toggle('is-active', isSelected);
      el.classList.toggle('is-dimmed', !isSelected);
    });
  }

  window.selectHomeLayer = function (idx) {
    homeActiveLayer = idx;
    if (typeof playTactileSound === 'function') playTactileSound();
    updateHomeExplodeTransforms();

    document.querySelectorAll('[data-home-layer-card]').forEach((card) => {
      const isSel = Number(card.getAttribute('data-home-layer-card')) === idx;
      card.classList.toggle('is-selected', isSel);
      card.className = isSel
        ? 'home-layer-card is-selected w-full text-left p-4 rounded-xl border border-stone-900 bg-white transition-colors shadow-xs'
        : 'home-layer-card w-full text-left p-4 rounded-xl border border-[#E2DFD7] bg-white/50 hover:bg-white transition-colors';
      const badge = card.querySelector('.font-mono');
      if (badge) {
        badge.className = isSel
          ? 'font-mono text-xs text-[#D93829] font-medium'
          : 'font-mono text-xs text-stone-500';
      }
    });
  };

  function initCraftHotspots() {
    const section = document.getElementById('home-craft-bleed');
    const img = document.getElementById('craft-bleed-img');
    if (!section || !img) return;

    const hotspots = section.querySelectorAll('.craft-hotspot');

    const activate = (spot) => {
      const x = spot.getAttribute('data-craft-x') || '50';
      const y = spot.getAttribute('data-craft-y') || '50';
      img.style.transformOrigin = `${x}% ${y}%`;
      section.classList.add('has-focus');
      hotspots.forEach((h) => h.classList.toggle('is-active', h === spot));
    };

    const clear = () => {
      section.classList.remove('has-focus');
      hotspots.forEach((h) => h.classList.remove('is-active'));
    };

    hotspots.forEach((spot) => {
      const btn = spot.querySelector('.craft-reticle');
      spot.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'touch') activate(spot);
      });
      spot.addEventListener('pointerleave', (e) => {
        if (e.pointerType !== 'touch') clear();
      });
      if (btn) {
        btn.addEventListener('focus', () => activate(spot));
        btn.addEventListener('blur', clear);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (spot.classList.contains('is-active')) clear();
          else activate(spot);
        });
      }
    });

    section.addEventListener('click', clear);
  }

  // ==========================================
  // 11. 工具函式與初始化
  // ==========================================
  function updateLiveClock() {
    const timeStr = new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
    ['hero-clock', 'sim-clock', 'notes-clock', 'draw-clock'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = timeStr;
    });
  }

  let toastTimer = null;
  function showToast(msg) {
    const toast = document.getElementById('toast-box');
    const msgEl = document.getElementById('toast-msg');
    if (toast && msgEl) {
      msgEl.textContent = msg;
      toast.classList.remove('translate-y-16', 'opacity-0');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toast.classList.add('translate-y-16', 'opacity-0');
      }, 2500);
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      window.closePreorderModal();
    }
  });

  window.addEventListener('hashchange', handleHashChange);
  window.addEventListener('resize', updateSlidingNavIndicator, { passive: true });

  document.addEventListener('DOMContentLoaded', () => {
    loadSavedState();
    initCustomCursor();
    initScrollStagger();
    initHomeCompareSlider();
    updateHomeExplodeTransforms();
    initCraftHotspots();
    initDrawCanvas();
    renderSimulatorDisplay();
    renderNotes();
    renderCmsView();
    renderSurveyCustomQuestions();
    renderAnalytics();
    renderTeamPage();
    updateLiveClock();
    setInterval(updateLiveClock, 1000);
    handleHashChange();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(updateSlidingNavIndicator);
    }
    initFirebaseCloud();
    if (window.lucide) window.lucide.createIcons();
  });

})();
