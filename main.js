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

  const ADMIN_EMAIL = 'admin@synkpaper.app';

  let db = null;
  let auth = null;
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
      auth = window.firebase.auth ? window.firebase.auth() : null;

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
                comment: d.comment || '',
                timestamp: d.timestamp || ''
              });
            });
            state.surveyResponses = remoteList;
            saveCurrentState();
            renderAnalytics();
            renderAdminSurveyList();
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
              saveCurrentState();
              renderCmsView();
              renderTeamPage();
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

  // 4. 導航朱紅底線滑動追蹤
  function updateSlidingNavIndicator() {
    const nav = document.getElementById('desktop-nav');
    const indicator = document.getElementById('nav-sliding-indicator');
    if (!nav || !indicator) return;
    const activeTab = nav.querySelector('.nav-tab.is-active');
    if (!activeTab) {
      indicator.style.opacity = '0';
      return;
    }
    const navRect = nav.getBoundingClientRect();
    const tabRect = activeTab.getBoundingClientRect();
    if (tabRect.width === 0) return;
    indicator.style.left = `${tabRect.left - navRect.left}px`;
    indicator.style.width = `${tabRect.width}px`;
    indicator.style.opacity = '1';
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
        btn.className = 'mode-tab-btn tactile-btn px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium bg-stone-900 text-white shadow-xs flex items-center gap-1 whitespace-nowrap';
      } else {
        btn.className = 'mode-tab-btn tactile-btn px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium text-stone-700 hover:text-stone-900 flex items-center gap-1 whitespace-nowrap';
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
  const LIVING_OPTIONS = ['與室友合租', '學生宿舍', '獨居租屋', '與家人同住'];
  const AGE_OPTIONS = ['18 歲以下', '18 至 24 歲', '25 至 34 歲', '35 至 44 歲', '45 歲以上'];
  const GENDER_OPTIONS = ['男', '女', '其他'];
  const TROUBLE_OPTIONS = [
    '目前住得很順，沒什麼困擾',
    '想安靜休息，不好意思開口',
    '不確定對方在不在或忙不忙',
    '日用品沒了常沒人發現',
    '家事或瑣事容易忘記交代',
    '不想一直看手機回訊息',
    '其他'
  ];

  function renderTroubleBarGroup(containerId, responses, animate) {
    const el = document.getElementById(containerId);
    if (!el) return;

    const validResponses = responses.filter(r => Array.isArray(r.troubles) && r.troubles.length > 0);
    const total = validResponses.length;
    if (total === 0) {
      el.innerHTML = `<div class="py-6 text-center text-xs text-stone-400">尚無回饋資料</div>`;
      return;
    }

    const counts = TROUBLE_OPTIONS.map(opt => ({
      label: opt,
      count: validResponses.filter(r => r.troubles.includes(opt)).length
    }));
    const maxCount = Math.max(...counts.map(c => c.count), 1);
    const shouldAnim = Boolean(animate) && !prefersReducedMotion();

    el.innerHTML = counts.map(item => {
      const pct = Math.round((item.count / total) * 100);
      const isTop = item.count > 0 && item.count === maxCount;
      const barColor = isTop ? 'bg-[#D93829]' : 'bg-stone-700';
      return `
        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs gap-2">
            <span class="text-stone-700 font-medium">${escapeHtml(item.label)}</span>
            <span class="font-mono tabular-nums text-stone-500 shrink-0">${item.count} 人 (<span class="analytics-pct-num" data-pct-target="${pct}">${shouldAnim ? 0 : pct}</span>%)</span>
          </div>
          <div class="w-full h-2 rounded-full bg-stone-200 overflow-hidden">
            <div class="analytics-bar-fill ${shouldAnim ? 'is-bar-reset' : ''} h-full w-full rounded-full ${barColor}" data-bar-scale="${pct / 100}" style="transform: scaleX(${shouldAnim ? 0 : pct / 100});"></div>
          </div>
        </div>
      `;
    }).join('');

    if (shouldAnim) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const bars = el.querySelectorAll('.analytics-bar-fill');
          const pctEls = el.querySelectorAll('.analytics-pct-num');
          bars.forEach((bar, idx) => {
            setTimeout(() => {
              bar.classList.remove('is-bar-reset');
              bar.style.transform = `scaleX(${bar.dataset.barScale})`;
            }, idx * 75);
          });
          pctEls.forEach((pEl, idx) => {
            const targetPct = parseInt(pEl.dataset.pctTarget || '0', 10);
            setTimeout(() => animateCountUp(pEl, targetPct, '', 640), idx * 75);
          });
        });
      });
    }
  }

  function renderBarGroup(containerId, options, responses, field, animate) {
    const el = document.getElementById(containerId);
    if (!el) return;

    const total = responses.length;
    if (total === 0) {
      el.innerHTML = `<div class="py-6 text-center text-xs text-stone-400">尚無回饋資料</div>`;
      return;
    }

    const counts = options.map(opt => ({
      label: opt,
      count: responses.filter(r => r[field] === opt).length
    }));
    const maxCount = Math.max(...counts.map(c => c.count), 1);
    const shouldAnim = Boolean(animate) && !prefersReducedMotion();

    el.innerHTML = counts.map(item => {
      const pct = Math.round((item.count / total) * 100);
      const isTop = item.count > 0 && item.count === maxCount;
      const barColor = isTop ? 'bg-[#D93829]' : 'bg-stone-700';
      return `
        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs">
            <span class="text-stone-700 font-medium">${escapeHtml(item.label)}</span>
            <span class="font-mono tabular-nums text-stone-500">${item.count} 筆 (<span class="analytics-pct-num" data-pct-target="${pct}">${shouldAnim ? 0 : pct}</span>%)</span>
          </div>
          <div class="w-full h-2 rounded-full bg-stone-200 overflow-hidden">
            <div class="analytics-bar-fill ${shouldAnim ? 'is-bar-reset' : ''} h-full w-full rounded-full ${barColor}" data-bar-scale="${pct / 100}" style="transform: scaleX(${shouldAnim ? 0 : pct / 100});"></div>
          </div>
        </div>
      `;
    }).join('');

    if (shouldAnim) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const bars = el.querySelectorAll('.analytics-bar-fill');
          const pctEls = el.querySelectorAll('.analytics-pct-num');
          bars.forEach((bar, idx) => {
            setTimeout(() => {
              bar.classList.remove('is-bar-reset');
              bar.style.transform = `scaleX(${bar.dataset.barScale})`;
            }, idx * 85);
          });
          pctEls.forEach((pEl, idx) => {
            const targetPct = parseInt(pEl.dataset.pctTarget || '0', 10);
            setTimeout(() => animateCountUp(pEl, targetPct, '', 640), idx * 85);
          });
        });
      });
    }
  }

  function getTopValue(responses, field) {
    if (responses.length === 0) return '尚無資料';
    const map = {};
    for (const r of responses) {
      map[r[field]] = (map[r[field]] || 0) + 1;
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1])[0][0];
  }

  function renderAnalytics(animate) {
    const list = state.surveyResponses || [];
    const total = list.length;

    const totalEl = document.getElementById('stat-total-count');
    const topLivingEl = document.getElementById('stat-top-living');
    const topAgeEl = document.getElementById('stat-top-age');
    const emptyBanner = document.getElementById('analytics-empty-banner');
    const feedbackCard = document.getElementById('analytics-feedback-card');
    const feedbackList = document.getElementById('analytics-feedback-list');

    if (totalEl) {
      if (animate) {
        animateCountUp(totalEl, total, '', 680);
      } else {
        totalEl.textContent = String(total);
      }
    }
    if (topLivingEl) topLivingEl.textContent = getTopValue(list, 'living');
    if (topAgeEl) topAgeEl.textContent = getTopValue(list, 'age');
    if (emptyBanner) emptyBanner.classList.toggle('hidden', total > 0);

    renderBarGroup('chart-living', LIVING_OPTIONS, list, 'living', animate);
    renderBarGroup('chart-age', AGE_OPTIONS, list, 'age', animate);
    renderBarGroup('chart-gender', GENDER_OPTIONS, list, 'gender', animate);
    renderTroubleBarGroup('chart-troubles', list, animate);

    const commentedList = list.filter(item => (item.comment || '').trim().length > 0);
    if (feedbackCard) {
      feedbackCard.classList.toggle('hidden', commentedList.length === 0);
    }
    if (feedbackList) {
      if (commentedList.length === 0) {
        feedbackList.innerHTML = '';
      } else {
        feedbackList.innerHTML = commentedList.slice(0, 20).map(item => `
          <div class="py-3.5 border-b border-stone-200 last:border-b-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
            <p class="text-stone-800 leading-relaxed">${escapeHtml(item.comment.trim())}</p>
            <span class="font-mono text-xs text-stone-400 shrink-0">${escapeHtml(item.timestamp)}</span>
          </div>
        `).join('');
      }
    }
  }

  // ==========================================
  // 7. 第四頁：團隊介紹（同行條列 + 後台動態成員與自訂小欄位）
  // ==========================================
  function createDefaultTeamMember() {
    return {
      id: Date.now() + Math.floor(Math.random() * 1000),
      fields: [
        { label: '職位', value: '' },
        { label: '姓名', value: '' },
        { label: '學號', value: '' },
        { label: '介紹', value: '' }
      ]
    };
  }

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

  // 後台動態成員與小欄位管理
  let draftTeamBlocks = [];

  function renderAdminTeamEditor() {
    const listEl = document.getElementById('admin-team-blocks-list');
    if (!listEl) return;

    if (draftTeamBlocks.length === 0) {
      draftTeamBlocks = [createDefaultTeamMember()];
    }

    listEl.innerHTML = draftTeamBlocks.map((member, mIdx) => `
      <div class="p-3.5 rounded-xl border border-stone-200 bg-stone-50 space-y-2.5">
        <div class="flex items-center justify-between pb-1 border-b border-stone-200/80">
          <span class="text-xs font-mono text-stone-500">成員 #${mIdx + 1}</span>
          <button type="button" onclick="removeAdminTeamBlock(${mIdx})" class="text-xs text-stone-400 hover:text-[#D93829]" title="刪除此成員">
            刪除成員 ✕
          </button>
        </div>
        <div class="space-y-2">
          ${member.fields.map((f, fIdx) => `
            <div class="flex items-center gap-2">
              <input type="text" value="${escapeHtml(f.label)}" oninput="updateAdminTeamField(${mIdx}, ${fIdx}, 'label', this.value)" placeholder="欄位名" aria-label="小欄位名稱" class="w-20 sm:w-24 shrink-0 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-stone-200 bg-white focus:outline-none focus:border-stone-900" />
              <input type="text" value="${escapeHtml(f.value)}" oninput="updateAdminTeamField(${mIdx}, ${fIdx}, 'value', this.value)" placeholder="輸入內容..." aria-label="小欄位內容" class="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-stone-200 bg-white focus:outline-none focus:border-stone-900" />
              <button type="button" onclick="removeAdminTeamField(${mIdx}, ${fIdx})" class="shrink-0 px-1.5 py-1 text-xs text-stone-400 hover:text-[#D93829]" title="刪除此小欄位" aria-label="刪除此小欄位">✕</button>
            </div>
          `).join('')}
        </div>
        <div class="pt-1">
          <button type="button" onclick="addAdminTeamField(${mIdx})" class="tactile-btn px-2.5 py-1 rounded-md border border-dashed border-stone-300 bg-white text-xs text-stone-600 hover:text-stone-900 hover:border-stone-500">
            + 新增小欄位
          </button>
        </div>
      </div>
    `).join('');
  }

  window.addAdminTeamBlock = function () {
    playClickSound();
    draftTeamBlocks.push(createDefaultTeamMember());
    renderAdminTeamEditor();
  };

  window.removeAdminTeamBlock = function (index) {
    playClickSound();
    draftTeamBlocks.splice(index, 1);
    if (draftTeamBlocks.length === 0) {
      draftTeamBlocks.push(createDefaultTeamMember());
    }
    renderAdminTeamEditor();
  };

  window.addAdminTeamField = function (memberIdx) {
    playClickSound();
    if (draftTeamBlocks[memberIdx]) {
      draftTeamBlocks[memberIdx].fields.push({ label: '', value: '' });
      renderAdminTeamEditor();
    }
  };

  window.removeAdminTeamField = function (memberIdx, fieldIdx) {
    playClickSound();
    if (draftTeamBlocks[memberIdx]) {
      draftTeamBlocks[memberIdx].fields.splice(fieldIdx, 1);
      if (draftTeamBlocks[memberIdx].fields.length === 0) {
        draftTeamBlocks[memberIdx].fields.push({ label: '', value: '' });
      }
      renderAdminTeamEditor();
    }
  };

  window.updateAdminTeamField = function (memberIdx, fieldIdx, key, val) {
    if (draftTeamBlocks[memberIdx] && draftTeamBlocks[memberIdx].fields[fieldIdx]) {
      draftTeamBlocks[memberIdx].fields[fieldIdx][key] = val;
    }
  };

  // ==========================================
  // 8. 第五頁：體驗表單（同意閘門 -> 選擇題 -> 感謝）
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

  window.handleTroubleChange = function (changedCb) {
    playClickSound();
    const form = document.getElementById('survey-step-form');
    if (!form) return;
    const allCbs = Array.from(form.querySelectorAll('input[name="survey-troubles"]'));
    const exclusiveVal = '目前住得很順，沒什麼困擾';

    if (changedCb.value === exclusiveVal && changedCb.checked) {
      allCbs.forEach(cb => {
        if (cb.value !== exclusiveVal) cb.checked = false;
      });
    } else if (changedCb.value !== exclusiveVal && changedCb.checked) {
      const exc = allCbs.find(cb => cb.value === exclusiveVal);
      if (exc) exc.checked = false;
    }

    const otherCb = allCbs.find(cb => cb.value === '其他');
    const otherWrap = document.getElementById('survey-trouble-other-wrap');
    const otherInput = document.getElementById('survey-trouble-other');
    if (otherWrap) {
      const showOther = Boolean(otherCb && otherCb.checked);
      otherWrap.classList.toggle('hidden', !showOther);
      if (showOther && otherInput && changedCb.value === '其他') {
        setTimeout(() => otherInput.focus(), 40);
      } else if (!showOther && otherInput) {
        otherInput.value = '';
      }
    }
  };

  window.submitSurveyForm = async function (e) {
    e.preventDefault();
    const form = e.target;
    const living = form.querySelector('input[name="survey-living"]:checked')?.value;
    const age = form.querySelector('input[name="survey-age"]:checked')?.value;
    const gender = form.querySelector('input[name="survey-gender"]:checked')?.value;
    const troubles = Array.from(form.querySelectorAll('input[name="survey-troubles"]:checked')).map(cb => cb.value);
    const troubleOther = troubles.includes('其他')
      ? (document.getElementById('survey-trouble-other')?.value || '').trim().slice(0, 100)
      : '';
    const comment = (document.getElementById('survey-comment')?.value || '').trim();

    if (!living || !age || !gender) {
      showToast('請完整填寫居住模式、年齡段與性別三個選擇題');
      return;
    }

    if (troubles.length === 0) {
      showToast('請至少勾選一項居住困擾（或選擇「目前住得很順，沒什麼困擾」）');
      return;
    }

    playEinkSound();
    const nowMs = Date.now();
    const entry = {
      living,
      age,
      gender,
      troubles,
      troubleOther,
      comment: comment.slice(0, 300),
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
    document.getElementById('survey-trouble-other-wrap')?.classList.add('hidden');
    document.getElementById('survey-step-form')?.classList.add('hidden');
    document.getElementById('survey-step-thanks')?.classList.remove('hidden');
    showToast(savedToCloud ? '已即時同步至雲端回饋分析' : '已匯入至「回饋分析」數據頁');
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

  window.requestAdminAccess = function () {
    playClickSound();
    if (auth && auth.currentUser && auth.currentUser.email === ADMIN_EMAIL) {
      window.openAdminDrawer();
      return;
    }
    const modal = document.getElementById('admin-auth-modal');
    if (modal) {
      modal.classList.remove('hidden');
      const pass = document.getElementById('admin-password-input');
      if (pass) {
        pass.value = '';
        setTimeout(() => pass.focus(), 50);
      }
    }
  };

  window.closeAdminAuthModal = function () {
    playClickSound();
    document.getElementById('admin-auth-modal')?.classList.add('hidden');
  };

  window.submitAdminAuth = async function (e) {
    e.preventDefault();
    const input = document.getElementById('admin-password-input');
    const submitBtn = document.getElementById('admin-auth-submit-btn');
    const password = input ? input.value : '';
    if (!password) return;

    if (!auth) {
      showToast('雲端驗證服務尚未載入，請檢查網路連線');
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '驗證中...';
    }

    try {
      await auth.signInWithEmailAndPassword(ADMIN_EMAIL, password);
      playClickSound();
      window.closeAdminAuthModal();
      window.openAdminDrawer();
      showToast('管理員驗證成功');
    } catch (err) {
      console.warn('Admin auth failed:', err.code || err);
      if (err && err.code === 'auth/too-many-requests') {
        showToast('嘗試次數過多，請稍後再試');
      } else {
        showToast('密碼錯誤，請重新輸入');
      }
      if (input) {
        input.value = '';
        input.focus();
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = '驗證';
      }
    }
  };

  window.logoutAdmin = async function () {
    playClickSound();
    if (auth && auth.currentUser) {
      try {
        await auth.signOut();
      } catch (err) {
        console.warn('Admin signOut failed:', err);
      }
    }
    window.closeAdminDrawer();
    showToast('已登出管理員帳號');
  };

  window.openAdminDrawer = function () {
    const drawer = document.getElementById('admin-drawer');
    const backdrop = document.getElementById('admin-backdrop');
    if (drawer && backdrop) {
      drawer.classList.remove('translate-x-full');
      backdrop.classList.remove('hidden');

      const tagInput = document.getElementById('cms-tag-input');
      const annInput = document.getElementById('cms-announcement-input');
      if (tagInput) tagInput.value = state.cms.tag || '';
      if (annInput) annInput.value = state.cms.announcement || '';

      draftTeamBlocks = (state.teamBlocks && state.teamBlocks.length > 0)
        ? state.teamBlocks.map(m => JSON.parse(JSON.stringify(normalizeTeamMember(m))))
        : [createDefaultTeamMember()];
      renderAdminTeamEditor();
      renderAdminSurveyList();
    }
  };

  function renderAdminSurveyList() {
    const listEl = document.getElementById('admin-survey-list');
    const countEl = document.getElementById('admin-survey-count');
    const responses = state.surveyResponses || [];

    if (countEl) countEl.textContent = `共 ${responses.length} 筆`;
    if (!listEl) return;

    if (responses.length === 0) {
      listEl.innerHTML = `<div class="py-4 text-center text-xs text-stone-400 border border-dashed border-stone-200 rounded-xl">目前尚無表單回覆</div>`;
      return;
    }

    listEl.innerHTML = responses.map((item, idx) => {
      const troubleTags = Array.isArray(item.troubles) && item.troubles.length > 0
        ? item.troubles.map(t => (t === '其他' && item.troubleOther) ? `其他：${item.troubleOther}` : t)
        : [];
      return `
      <div class="p-3 rounded-xl border border-stone-200 bg-stone-50 flex items-start justify-between gap-2 text-xs">
        <div class="space-y-1.5 min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-mono text-stone-400">#${responses.length - idx}</span>
            <span class="font-medium text-stone-900">${escapeHtml(item.living)}</span>
            <span class="text-stone-600">${escapeHtml(item.age)}</span>
            <span class="text-stone-600">${escapeHtml(item.gender)}</span>
            <span class="font-mono text-stone-400">${escapeHtml(item.timestamp)}</span>
          </div>
          ${troubleTags.length > 0 ? `<div class="flex flex-wrap gap-1">${troubleTags.map(tag => `<span class="px-1.5 py-0.5 rounded bg-white border border-stone-200 text-stone-600">${escapeHtml(tag)}</span>`).join('')}</div>` : ''}
          ${item.comment ? `<p class="text-stone-600 break-words">${escapeHtml(item.comment)}</p>` : ''}
        </div>
        <button type="button" onclick="deleteSingleSurveyResponse('${escapeHtml(String(item.id))}')" class="shrink-0 px-2 py-1 rounded-md border border-stone-200 bg-white text-stone-500 hover:text-[#D93829] hover:border-[#D93829] transition-colors" title="刪除此筆回饋">
          刪除 ✕
        </button>
      </div>
    `;
    }).join('');
  }

  window.deleteSingleSurveyResponse = async function (docId) {
    playClickSound();
    let deletedCloud = false;
    if (db && docId) {
      try {
        await db.collection('survey_responses').doc(String(docId)).delete();
        deletedCloud = true;
      } catch (err) {
        console.warn('Cloud single survey delete failed:', err);
      }
    }
    state.surveyResponses = (state.surveyResponses || []).filter(r => String(r.id) !== String(docId));
    saveCurrentState();
    renderAnalytics();
    renderAdminSurveyList();
    showToast(deletedCloud ? '已從 Firebase 雲端刪除此筆回覆' : '已刪除此筆表單回覆');
  };

  window.closeAdminDrawer = function () {
    playClickSound();
    document.getElementById('admin-drawer')?.classList.add('translate-x-full');
    document.getElementById('admin-backdrop')?.classList.add('hidden');
  };

  window.saveCmsConfig = async function (e) {
    if (e) e.preventDefault();
    playEinkSound();

    const tagInput = document.getElementById('cms-tag-input');
    const annInput = document.getElementById('cms-announcement-input');
    state.cms.tag = tagInput ? tagInput.value.trim() : '';
    state.cms.announcement = annInput ? annInput.value.trim() : '';
    state.teamBlocks = draftTeamBlocks
      .map(m => ({
        id: m.id,
        fields: (m.fields || [])
          .map(f => ({ label: (f.label || '').trim(), value: (f.value || '').trim() }))
          .filter(f => f.label || f.value)
      }))
      .filter(m => m.fields.some(f => f.value));

    saveCurrentState();
    renderCmsView();
    renderTeamPage();

    let syncedCloud = false;
    if (db) {
      try {
        await db.collection('site_config').doc('main').set({
          cms: state.cms,
          teamBlocks: state.teamBlocks,
          updatedAtMs: Date.now()
        });
        syncedCloud = true;
      } catch (err) {
        console.warn('Cloud CMS save failed:', err);
      }
    }

    window.closeAdminDrawer();
    showToast(syncedCloud ? '已同步儲存至 Firebase 雲端（全體訪客即時生效）' : '網站微後台與團隊內容已儲存');
  };

  window.clearSurveyAnalyticsData = async function () {
    playClickSound();
    if (db) {
      try {
        const snap = await db.collection('survey_responses').get();
        const batch = db.batch();
        snap.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();
      } catch (err) {
        console.warn('Cloud survey clear failed:', err);
      }
    }
    state.surveyResponses = [];
    saveCurrentState();
    renderAnalytics();
    renderAdminSurveyList();
    showToast('已清空所有表單回饋數據');
  };

  window.clearAllCmsFields = async function () {
    playClickSound();
    state.cms = { tag: '', announcement: '' };
    state.teamBlocks = [];
    draftTeamBlocks = [createDefaultTeamMember()];
    saveCurrentState();
    renderCmsView();
    renderTeamPage();
    renderAdminTeamEditor();
    const tagInput = document.getElementById('cms-tag-input');
    const annInput = document.getElementById('cms-announcement-input');
    if (tagInput) tagInput.value = '';
    if (annInput) annInput.value = '';

    if (db) {
      try {
        await db.collection('site_config').doc('main').set({
          cms: state.cms,
          teamBlocks: [],
          updatedAtMs: Date.now()
        });
      } catch (err) {
        console.warn('Cloud CMS clear failed:', err);
      }
    }
    showToast('已清空微後台所有文字欄位');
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
      window.closeAdminAuthModal();
      window.closeAdminDrawer();
    }
  });

  window.addEventListener('hashchange', handleHashChange);
  window.addEventListener('resize', updateSlidingNavIndicator, { passive: true });

  document.addEventListener('DOMContentLoaded', () => {
    loadSavedState();
    initCustomCursor();
    initScrollStagger();
    initDrawCanvas();
    renderSimulatorDisplay();
    renderNotes();
    renderCmsView();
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
