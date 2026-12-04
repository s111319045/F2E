/**
 * Synk.paper - Core Application Logic
 * Studio & Ink Engine with 3 Premium Haptic Experiences:
 * 1. Day / Night Ambient Light Toggle (關燈 / 深夜房間環境光)
 * 2. Web Audio Synthesized Micro-Haptic Sounds (細緻實體物理微音效)
 * 3. 3-View Hardware Perspective (正面 / 側面 12mm / 背面磁吸免打孔)
 * 100% Vanilla JS · Zero Dependencies · 60fps/120fps Hardware Accelerated
 */

(function () {
  'use strict';

  // 1. 預設資料結構（嚴格預設全空，無任何未提供資訊）
  const DEFAULT_CONFIG = {
    hero: {
      title: "無聲的默契，剛剛好的距離。",
      subtitle: "專為合租生活打造的低功耗電子紙看板。不發光、免牽線，無聲化解日常摩擦。"
    },
    cms: {
      tag: "",
      announcement: ""
    },
    sim: {
      status: "FOCUS",
      badge: "DO NOT DISTURB",
      title: "線上專案研討中",
      desc: "預計 17:30 結束，路過請放輕腳步",
      battery: 20,
      time: "15:42"
    },
    notes: [
      { id: 1, author: "室友 A", text: "明天早上 9 點有房東檢查，客廳衣服記得收！", color: "white", time: "14:20" },
      { id: 2, author: "室友 B", text: "洗碗精快見底了，下班路過全聯的人順便買一罐～", color: "red", time: "12:05" }
    ]
  };

  let state = JSON.parse(JSON.stringify(DEFAULT_CONFIG));

  const STORAGE_KEY = 'synk_paper_v6_clean';

  function loadSavedState() {
    try {
      for (let i = 1; i <= 5; i++) {
        localStorage.removeItem(`synk_paper_v${i}`);
        localStorage.removeItem(`synk_paper_v${i}_clean`);
      }
      localStorage.removeItem('synk_paper_cms');

      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        state = Object.assign(state, parsed);
      }
    } catch (e) {
      console.warn("Using default clean state:", e);
    }
  }

  function saveCurrentState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("Storage save failed:", e);
    }
  }

  // ==========================================
  // 2. 實體微音效合成引擎 (Web Audio API Haptics)
  // ==========================================
  let soundEnabled = false;
  let audioCtx = null;

  function getAudioContext() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  // 音效開關切換 (保持原按鈕底色與圖示色，不反白被背景吃掉)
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

  // 1. 水墨微波形沉積聲 (Relay micro-tick)
  function playEinkSound() {
    if (!soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(320, ctx.currentTime);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(45, ctx.currentTime + 0.045);

      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } catch (e) {
      // 容錯無聲
    }
  }

  // 2. 撕紙真實物理聲 (Sticky Note Tear Rustle)
  function playTearSound() {
    if (!soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const bufferSize = ctx.sampleRate * 0.12;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.035));
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1100, ctx.currentTime);
      filter.Q.setValueAtTime(1.8, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      noise.start();
    } catch (e) {
      // 容錯無聲
    }
  }

  // 3. 實體按鍵微觸感 (Button Soft Click)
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

      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.025);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.025);
    } catch (e) {
      // 容錯無聲
    }
  }

  // ==========================================
  // 3. 關燈 / 房間環境光切換 (Day / Night Ambient Toggle)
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
      showToast('已切換至深夜房間環境（微膠囊漫反射零刺眼藍光）');
    } else {
      html.classList.remove('night-ambient');
      if (icon) icon.setAttribute('data-lucide', 'moon');
      showToast('已切換回白天自然光模式');
    }
    if (window.lucide) window.lucide.createIcons();
  };

  // ==========================================
  // 3b. 電子紙專屬白天 / 夜晚模式切換 (不影響網頁背景)
  // ==========================================
  let isEpdNightMode = false;

  window.toggleEpdNightMode = function () {
    isEpdNightMode = !isEpdNightMode;
    playEinkSound();

    const toggleBtn = document.getElementById('epd-theme-toggle');
    if (toggleBtn) {
      toggleBtn.classList.toggle('is-epd-night', isEpdNightMode);
      toggleBtn.setAttribute('aria-pressed', isEpdNightMode ? 'true' : 'false');
    }

    const screens = document.querySelectorAll('.epd-screen');
    screens.forEach((screen) => {
      screen.classList.remove('eink-refresh');
      void screen.offsetWidth;
      screen.classList.add('eink-refresh');
      setTimeout(() => {
        screen.classList.toggle('epd-night', isEpdNightMode);
      }, 110);
      setTimeout(() => {
        screen.classList.remove('eink-refresh');
      }, 320);
    });

    showToast(isEpdNightMode ? '電子紙已切換為夜間深色水墨模式' : '電子紙已切換為日間紙白水墨模式');
  };

  // ==========================================
  // 4. 房門硬體視角切換 (正面 / 側面 12mm / 背面磁吸)
  // ==========================================
  window.switchHardwareView = function (viewKey) {
    playClickSound();

    // 更新選中按鈕
    document.querySelectorAll('.hw-view-btn').forEach(btn => {
      const match = btn.getAttribute('data-hw-view') === viewKey;
      if (match) {
        btn.className = 'hw-view-btn tactile-btn px-3 py-1.5 rounded-lg text-xs font-medium bg-stone-900 text-white shadow-xs';
      } else {
        btn.className = 'hw-view-btn tactile-btn px-3 py-1.5 rounded-lg text-xs font-medium text-stone-700 hover:text-stone-900';
      }
    });

    // 面板切換
    const panels = {
      front: document.getElementById('hw-panel-front'),
      side: document.getElementById('hw-panel-side'),
      back: document.getElementById('hw-panel-back')
    };

    Object.keys(panels).forEach(k => {
      const panel = panels[k];
      if (panel) {
        if (k === viewKey) {
          panel.classList.remove('hw-hidden');
          panel.classList.add('hw-active');
        } else {
          panel.classList.remove('hw-active');
          panel.classList.add('hw-hidden');
        }
      }
    });

    // 視角說明文字更新
    const descEl = document.getElementById('hw-view-desc');
    if (descEl) {
      if (viewKey === 'front') {
        descEl.textContent = '正面視角 · 7.5" 雙色電子紙 · 微膠囊雙穩態顯示 · 靜態 0 瓦耗電';
      } else if (viewKey === 'side') {
        descEl.textContent = '側面視角 · 12mm 航太級超薄金屬中框 · 頂部靜音微動鍵 · Type-C 緊急快充';
      } else if (viewKey === 'back') {
        descEl.textContent = '背面視角 · 4 組 N52 強力釹鐵硼永磁體 · 醫療級防刮矽膠墊 · 木門掛繩槽';
      }
    }
  };

  // ==========================================
  // 5. 圓形線條自訂鼠標引擎 (Circular Outline Cursor)
  // ==========================================
  function initCustomCursor() {
    const ring = document.getElementById('custom-cursor-ring');
    const dot = document.getElementById('custom-cursor-dot');
    if (!ring || !dot) return;

    if (window.matchMedia('(hover: none) or (pointer: coarse)').matches) {
      return;
    }

    let mouseX = -100;
    let mouseY = -100;
    let ringX = -100;
    let ringY = -100;
    let isVisible = false;

    // 智能深色物件與暗部背景偵測
    function checkIsDark(el) {
      if (!el) return false;
      // 1. 電子紙螢幕本體依自身日夜狀態判定
      const epdScreen = el.closest && el.closest('.epd-screen');
      if (epdScreen) {
        return epdScreen.classList.contains('epd-night');
      }
      // 1b. 電子紙日夜開關滑塊
      const epdSwitch = el.closest && el.closest('.epd-theme-switch');
      if (epdSwitch) {
        return epdSwitch.classList.contains('is-epd-night');
      }
      // 2. 明確深色外框、黑色按鈕、吐司提示框
      if (el.closest && el.closest('.epd-frame, .bg-stone-900, .bg-stone-950, .bg-black, .bg-stone-800, #toast-box')) {
        return true;
      }
      // 3. 深夜環境光模式下的整體判定
      if (document.documentElement.classList.contains('night-ambient')) {
        if (el.closest && el.closest('button.bg-stone-900:not(.scenario-btn), .scenario-btn.bg-stone-900, .hw-view-btn.bg-stone-900')) {
          return false; // 夜間模式反白按鈕
        }
        return true; // 其餘深夜背景皆為暖深色
      }
      // 4. 白天模式下逐層檢查背景色感知亮度 (YIQ 演算法)
      let cur = el;
      while (cur && cur !== document.documentElement) {
        const bg = window.getComputedStyle(cur).backgroundColor;
        if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
          const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
          if (m) {
            const r = parseInt(m[1], 10);
            const g = parseInt(m[2], 10);
            const b = parseInt(m[3], 10);
            const lum = (r * 299 + g * 587 + b * 114) / 1000;
            return lum < 135;
          }
        }
        cur = cur.parentElement;
      }
      return false;
    }

    window.addEventListener('pointermove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;

      dot.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0) translate(-50%, -50%)`;

      // 移到深色處自動變淺色鼠標，離開自動切回深墨色
      const isDark = checkIsDark(e.target);
      if (isDark) {
        ring.classList.add('is-light-mode');
        dot.classList.add('is-light-mode');
      } else {
        ring.classList.remove('is-light-mode');
        dot.classList.remove('is-light-mode');
      }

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

    document.addEventListener('mouseenter', () => {
      ring.classList.add('is-visible');
      dot.classList.add('is-visible');
      isVisible = true;
    });

    const INTERACTIVE_SELECTOR = 'a, button, input, textarea, select, [role="button"], .tactile-btn, .scenario-btn, .hero-chip, .note-color-btn, input[type="range"], .paper-card';

    document.addEventListener('pointerover', (e) => {
      if (!e.target) return;
      const target = e.target.closest(INTERACTIVE_SELECTOR);
      if (target) {
        ring.classList.add('is-hovering');
        dot.classList.add('is-hovering');
      }
    }, { passive: true });

    document.addEventListener('pointerout', (e) => {
      if (!e.target) return;
      const target = e.target.closest(INTERACTIVE_SELECTOR);
      if (target) {
        const related = e.relatedTarget ? e.relatedTarget.closest(INTERACTIVE_SELECTOR) : null;
        if (!related) {
          ring.classList.remove('is-hovering');
          dot.classList.remove('is-hovering');
        }
      }
    }, { passive: true });

    window.addEventListener('pointerdown', () => {
      ring.classList.add('is-clicking');
    }, { passive: true });

    window.addEventListener('pointerup', () => {
      ring.classList.remove('is-clicking');
    }, { passive: true });

    let ringScale = 1;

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
  // 6. 模擬器情境預設與微動態引擎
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
      desc: "只想安靜看書充電，暫時不想講話～",
      battery: 20
    },
    away: {
      badge: "AWAY",
      title: "外出上課 / 圖書館",
      desc: "預計晚間 21:00 返家，包裹請先幫忙收",
      battery: 85
    },
    party: {
      badge: "WELCOME",
      title: "客廳有朋友到訪聚會",
      desc: "正在煮晚餐，歡迎出來一起吃！",
      battery: 95
    }
  };

  window.switchHeroPreset = function (key) {
    playClickSound();
    const preset = SCENARIO_PRESETS[key];
    if (!preset) return;

    const heroScreen = document.getElementById('hero-eink-panel');
    if (heroScreen) {
      heroScreen.classList.add('eink-refreshing');
      playEinkSound();
      setTimeout(() => {
        const badge = document.getElementById('hero-status-badge');
        const title = document.getElementById('hero-status-title');
        const desc = document.getElementById('hero-status-desc');
        const batteryText = document.getElementById('hero-battery-text');
        const batteryBar = document.getElementById('hero-battery-bar');

        if (badge) badge.textContent = preset.badge;
        if (title) title.textContent = preset.title;
        if (desc) desc.textContent = preset.desc;
        if (batteryText) batteryText.textContent = `${preset.battery}%`;
        if (batteryBar) batteryBar.style.width = `${preset.battery}%`;
      }, 140);

      setTimeout(() => {
        heroScreen.classList.remove('eink-refreshing');
      }, 280);
    }

    document.querySelectorAll('.hero-chip').forEach(btn => {
      const match = btn.getAttribute('data-hero-preset') === key;
      if (match) {
        btn.className = 'hero-chip tactile-btn px-2.5 py-1 rounded-md text-xs font-medium bg-stone-900 text-white shadow-2xs';
      } else {
        btn.className = 'hero-chip tactile-btn px-2.5 py-1 rounded-md text-xs font-medium bg-white text-stone-700 hover:bg-stone-50 border border-stone-200';
      }
    });
  };

  window.previewScenarioInSim = function (key) {
    playClickSound();
    const simSection = document.getElementById('simulator');
    if (simSection) {
      simSection.scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => {
        window.selectScenario(key);
      }, 350);
    }
  };

  window.selectScenario = function (key) {
    playClickSound();
    const preset = SCENARIO_PRESETS[key];
    if (!preset) return;

    document.querySelectorAll('.scenario-btn').forEach(btn => {
      const isTarget = btn.getAttribute('data-scenario') === key;
      if (isTarget) {
        btn.className = 'scenario-btn tactile-btn w-full p-3.5 rounded-xl border-2 border-stone-900 bg-stone-900 text-white font-medium text-left flex items-center justify-between shadow-xs';
      } else {
        btn.className = 'scenario-btn tactile-btn w-full p-3.5 rounded-xl border border-stone-200 bg-white hover:border-stone-400 text-stone-800 font-medium text-left flex items-center justify-between';
      }
    });

    triggerEinkRefresh(() => {
      state.sim.badge = preset.badge;
      state.sim.title = preset.title;
      state.sim.desc = preset.desc;
      state.sim.battery = preset.battery;

      const slider = document.getElementById('battery-slider');
      if (slider) {
        slider.value = preset.battery;
        slider.style.setProperty('--slider-pct', `${preset.battery}%`);
      }

      renderSimulatorDisplay();
    });
  };

  window.updateBatteryFromSlider = function (val) {
    state.sim.battery = parseInt(val, 10);
    const label = document.getElementById('battery-val-label');
    if (label) label.textContent = `${state.sim.battery}%`;

    const slider = document.getElementById('battery-slider');
    if (slider) slider.style.setProperty('--slider-pct', `${state.sim.battery}%`);

    const bar = document.getElementById('sim-battery-bar');
    if (bar) bar.style.width = `${state.sim.battery}%`;

    const screenBattery = document.getElementById('screen-battery-num');
    if (screenBattery) screenBattery.textContent = `${state.sim.battery}%`;
  };

  function triggerEinkRefresh(callback) {
    const screen = document.getElementById('eink-display-panel');
    const syncIcon = document.getElementById('sim-sync-icon');

    playEinkSound();

    if (syncIcon) {
      syncIcon.classList.remove('spin-sync');
      void syncIcon.offsetWidth;
      syncIcon.classList.add('spin-sync');
    }

    if (screen) {
      screen.classList.add('eink-refreshing');
      setTimeout(() => {
        if (callback) callback();
      }, 140);
      setTimeout(() => {
        screen.classList.remove('eink-refreshing');
      }, 280);
    } else if (callback) {
      callback();
    }
  }

  function renderSimulatorDisplay() {
    const badgeEl = document.getElementById('screen-status-badge');
    const titleEl = document.getElementById('screen-status-title');
    const descEl = document.getElementById('screen-status-desc');
    const batteryNum = document.getElementById('screen-battery-num');
    const batteryBar = document.getElementById('sim-battery-bar');
    const sliderLabel = document.getElementById('battery-val-label');

    if (badgeEl) badgeEl.textContent = state.sim.badge;
    if (titleEl) titleEl.textContent = state.sim.title;
    if (descEl) descEl.textContent = state.sim.desc;
    if (batteryNum) batteryNum.textContent = `${state.sim.battery}%`;
    if (batteryBar) batteryBar.style.width = `${state.sim.battery}%`;
    if (sliderLabel) sliderLabel.textContent = `${state.sim.battery}%`;
    const slider = document.getElementById('battery-slider');
    if (slider) {
      slider.value = state.sim.battery;
      slider.style.setProperty('--slider-pct', `${state.sim.battery}%`);
    }
  }

  // ==========================================
  // 7. 室友便條備忘牆（張貼水墨刷新 + 撕下物理動態）
  // ==========================================
  function triggerNotesEinkRefresh() {
    const screen = document.getElementById('notes-epd-screen');
    if (!screen) return;
    screen.classList.remove('eink-refresh');
    void screen.offsetWidth;
    screen.classList.add('eink-refresh');
    setTimeout(() => {
      screen.classList.remove('eink-refresh');
    }, 320);
  }

  window.addNote = function (e) {
    if (e) e.preventDefault();
    playEinkSound();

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
    triggerNotesEinkRefresh();
    renderNotes(newNote.id);

    if (textInput) textInput.value = '';
    showToast('便條已無聲同步至電子紙看板！');
  };

  // 撕下便條（真實物理撕落動畫與紙張音效）
  window.removeNote = function (id) {
    playTearSound();
    const card = document.getElementById(`note-card-${id}`);
    if (card) {
      card.classList.add('note-tearing');
      setTimeout(() => {
        state.notes = state.notes.filter(n => n.id !== id);
        saveCurrentState();
        triggerNotesEinkRefresh();
        renderNotes();
        showToast('已撕下便條並從看板清除');
      }, 300);
    } else {
      state.notes = state.notes.filter(n => n.id !== id);
      saveCurrentState();
      triggerNotesEinkRefresh();
      renderNotes();
    }
  };

  window.setNoteColor = function (color) {
    playClickSound();
    window.selectedNoteColor = color;
    document.querySelectorAll('.note-color-btn').forEach(btn => {
      const match = btn.getAttribute('data-color') === color;
      btn.classList.toggle('ring-2', match);
      btn.classList.toggle('ring-stone-900', match);
    });
  };

  function renderNotes(justAddedId) {
    const container = document.getElementById('notes-grid');
    const countBadge = document.getElementById('notes-count-badge');
    if (countBadge) {
      countBadge.textContent = `${state.notes.length} 則便條`;
    }
    if (!container) return;

    if (state.notes.length === 0) {
      container.innerHTML = `
        <div class="col-span-full py-16 text-center text-stone-500 text-sm border border-dashed border-stone-300 rounded-xl flex flex-col items-center justify-center gap-2">
          <span class="font-mono text-xs opacity-70">E-INK STANDBY · 0 瓦靜態待機</span>
          <span>目前沒有便條，隨手寫一張留給室友吧</span>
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
        <article id="note-card-${note.id}" class="note-item ${noteVariant} ${animClass} p-4 rounded-xl border flex flex-col justify-between space-y-3 relative group">
          <div class="flex items-center justify-between text-xs">
            <span class="px-2 py-0.5 rounded font-medium ${authorBadge}">${escapeHtml(note.author)}</span>
            <span class="text-stone-500 font-mono text-xs">${escapeHtml(note.time)}</span>
          </div>
          <p class="text-sm leading-relaxed">${escapeHtml(note.text)}</p>
          <div class="flex justify-end pt-1 border-t border-stone-300/60">
            <button type="button" onclick="removeNote(${note.id})" class="text-xs text-stone-500 hover:text-[#D93829] transition-colors" title="撕下標記完成">
              撕下完成 ✕
            </button>
          </div>
        </article>
      `;
    }).join('');
  }

  // ==========================================
  // 8. 模態框與微後台抽屜
  // ==========================================
  window.openPreorderModal = function () {
    playClickSound();
    const modal = document.getElementById('preorder-modal');
    if (modal) {
      modal.classList.remove('hidden');
      setTimeout(() => {
        const input = document.getElementById('lead-name');
        if (input) input.focus();
      }, 50);
    }
  };

  window.closePreorderModal = function () {
    playClickSound();
    const modal = document.getElementById('preorder-modal');
    if (modal) modal.classList.add('hidden');
  };

  window.handleLeadSubmit = function (e) {
    e.preventDefault();
    playClickSound();
    const name = document.getElementById('lead-name')?.value.trim();
    const contact = document.getElementById('lead-contact')?.value.trim();

    if (!name || !contact) return;

    closePreorderModal();
    showToast(`感謝支持！我們會寄送產品體驗手冊給 ${name}`);
    if (document.getElementById('lead-form')) {
      document.getElementById('lead-form').reset();
    }
  };

  window.requestAdminAccess = function () {
    playClickSound();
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
    const modal = document.getElementById('admin-auth-modal');
    if (modal) modal.classList.add('hidden');
  };

  window.submitAdminAuth = function (e) {
    e.preventDefault();
    const input = document.getElementById('admin-password-input');
    if (input && input.value.trim() === '1314') {
      playClickSound();
      closeAdminAuthModal();
      openAdminDrawer();
    } else {
      alert('密碼錯誤，請重新輸入');
      if (input) {
        input.value = '';
        input.focus();
      }
    }
  };

  window.openAdminDrawer = function () {
    playClickSound();
    const drawer = document.getElementById('admin-drawer');
    const backdrop = document.getElementById('admin-backdrop');
    if (drawer && backdrop) {
      drawer.classList.remove('translate-x-full');
      backdrop.classList.remove('hidden');

      const tagInput = document.getElementById('cms-tag-input');
      const annInput = document.getElementById('cms-announcement-input');
      if (tagInput) tagInput.value = state.cms.tag || '';
      if (annInput) annInput.value = state.cms.announcement || '';
    }
  };

  window.closeAdminDrawer = function () {
    playClickSound();
    const drawer = document.getElementById('admin-drawer');
    const backdrop = document.getElementById('admin-backdrop');
    if (drawer) drawer.classList.add('translate-x-full');
    if (backdrop) backdrop.classList.add('hidden');
  };

  window.saveCmsConfig = function (e) {
    if (e) e.preventDefault();
    playClickSound();
    const tagInput = document.getElementById('cms-tag-input');
    const annInput = document.getElementById('cms-announcement-input');

    state.cms.tag = tagInput ? tagInput.value.trim() : '';
    state.cms.announcement = annInput ? annInput.value.trim() : '';

    saveCurrentState();
    renderCmsView();
    closeAdminDrawer();
    showToast('設定已即時生效！');
  };

  window.clearAllCmsFields = function () {
    playClickSound();
    const tagInput = document.getElementById('cms-tag-input');
    const annInput = document.getElementById('cms-announcement-input');

    if (tagInput) tagInput.value = '';
    if (annInput) annInput.value = '';

    state.cms = { tag: '', announcement: '' };
    saveCurrentState();
    renderCmsView();
    showToast('已清空所有文字欄位（留空不顯示）');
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
  // 9. 滾動進場與動態時鐘
  // ==========================================
  function initScrollReveal() {
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.querySelectorAll('.reveal-init').forEach(el => el.classList.add('is-revealed'));
      return;
    }

    document.documentElement.classList.add('js-ready');

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.1,
      rootMargin: '0px 0px -20px 0px'
    });

    document.querySelectorAll('.reveal-init').forEach(el => observer.observe(el));
  }

  function updateLiveClock() {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
    const heroClock = document.getElementById('hero-clock');
    const simClock = document.getElementById('sim-clock');
    const notesClock = document.getElementById('notes-clock');
    if (heroClock) heroClock.textContent = timeStr;
    if (simClock) simClock.textContent = timeStr;
    if (notesClock) notesClock.textContent = timeStr;
  }

  function showToast(msg) {
    const toast = document.getElementById('toast-box');
    const msgEl = document.getElementById('toast-msg');
    if (toast && msgEl) {
      msgEl.textContent = msg;
      toast.classList.remove('translate-y-16', 'opacity-0');
      setTimeout(() => {
        toast.classList.add('translate-y-16', 'opacity-0');
      }, 2600);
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
      closePreorderModal();
      closeAdminAuthModal();
      closeAdminDrawer();
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    loadSavedState();
    initCustomCursor();
    renderSimulatorDisplay();
    renderNotes();
    renderCmsView();
    initScrollReveal();
    updateLiveClock();
    setInterval(updateLiveClock, 1000);
    if (window.lucide) window.lucide.createIcons();
  });

})();
