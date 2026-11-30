(function (root) {
  'use strict';

  var Constants = (root.Tetris && root.Tetris.Constants) ||
    (typeof require === 'function' ? require('./constants.js') : null);
  var AudioMod = (root.Tetris && root.Tetris.Audio) ||
    (typeof require === 'function' ? require('./audio.js') : null);
  var EngineMod = (root.Tetris && root.Tetris.Engine) ||
    (typeof require === 'function' ? require('./engine.js') : null);
  var RendererMod = (root.Tetris && root.Tetris.Renderer) ||
    (typeof require === 'function' ? require('./renderer.js') : null);
  var InputMod = (root.Tetris && root.Tetris.Input) ||
    (typeof require === 'function' ? require('./input.js') : null);

  var STORAGE_KEY = Constants ? Constants.STORAGE_KEY : 'tetris_clasico_v1';
  var SPRINT_STORAGE_KEY = Constants ? Constants.SPRINT_STORAGE_KEY : 'tetris_clasico_sprint_v1';
  var MODES_STORAGE_KEY = Constants ? Constants.MODES_STORAGE_KEY : 'tetris_clasico_modes_v1';
  var GAME_MODES = Constants && Constants.GAME_MODES ? Constants.GAME_MODES : {
    MARATHON: 'marathon',
    SPRINT: 'sprint',
    ULTRA: 'ultra',
    ZEN: 'zen',
    DIG: 'dig'
  };
  var SPRINT_TARGET_LINES = Constants ? Constants.SPRINT_TARGET_LINES : 40;
  var ULTRA_DURATION_MS = Constants ? Constants.ULTRA_DURATION_MS : 120000;
  var DIG_GARBAGE_ROWS = Constants ? Constants.DIG_GARBAGE_ROWS : 10;
  var DEFAULT_STATE = Constants ? Constants.DEFAULT_STATE : {
    bestScore: 0,
    bestLevel: 0,
    bestLines: 0,
    touchSensitivity: 5,
    musicEnabled: true,
    sfxEnabled: true,
    startLevel: 1
  };
  var DEFAULT_SPRINT_STATE = Constants && Constants.DEFAULT_SPRINT_STATE ? Constants.DEFAULT_SPRINT_STATE : {
    bestTimeMs: null,
    bestScore: 0,
    completedRuns: 0
  };
  var DEFAULT_MODES_STATE = Constants && Constants.DEFAULT_MODES_STATE ? Constants.DEFAULT_MODES_STATE : {
    ultra: { bestScore: 0, bestLines: 0, completedRuns: 0 },
    dig: { bestTimeMs: null, bestScore: 0, completedRuns: 0 }
  };

  var memoryFallbackState = null;
  var memoryFallbackSprintState = null;
  var memoryFallbackModesState = null;

  function formatTimeMs(ms) {
    var safeMs = typeof ms === 'number' && isFinite(ms) && ms > 0 ? ms : 0;
    var totalCentiseconds = Math.floor(safeMs / 10);
    var cs = totalCentiseconds % 100;
    var totalSeconds = Math.floor(totalCentiseconds / 100);
    var secs = totalSeconds % 60;
    var mins = Math.floor(totalSeconds / 60);
    return (
      (mins < 10 ? '0' : '') + mins + ':' +
      (secs < 10 ? '0' : '') + secs + '.' +
      (cs < 10 ? '0' : '') + cs
    );
  }

  function cloneDefaultState() {
    return {
      bestScore: DEFAULT_STATE.bestScore,
      bestLevel: DEFAULT_STATE.bestLevel,
      bestLines: DEFAULT_STATE.bestLines,
      touchSensitivity: DEFAULT_STATE.touchSensitivity,
      musicEnabled: DEFAULT_STATE.musicEnabled,
      sfxEnabled: DEFAULT_STATE.sfxEnabled,
      startLevel: DEFAULT_STATE.startLevel
    };
  }

  function sanitizeInt(val, min, max, fallback) {
    var n = Math.floor(Number(val));
    if (!isFinite(n)) {
      return fallback;
    }
    if (min !== null && n < min) return min;
    if (max !== null && n > max) return max;
    return n;
  }

  function sanitizeState(raw) {
    var base = cloneDefaultState();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return base;
    }
    base.bestScore = sanitizeInt(raw.bestScore, 0, null, base.bestScore);
    base.bestLevel = sanitizeInt(raw.bestLevel, 0, null, base.bestLevel);
    base.bestLines = sanitizeInt(raw.bestLines, 0, null, base.bestLines);
    base.touchSensitivity = sanitizeInt(raw.touchSensitivity, 1, 10, base.touchSensitivity);
    base.startLevel = sanitizeInt(raw.startLevel, 1, 15, base.startLevel);
    if (typeof raw.musicEnabled === 'boolean') {
      base.musicEnabled = raw.musicEnabled;
    }
    if (typeof raw.sfxEnabled === 'boolean') {
      base.sfxEnabled = raw.sfxEnabled;
    }
    return base;
  }

  function loadState(storageObj) {
    try {
      var store = storageObj !== undefined ? storageObj : (typeof window !== 'undefined' ? window.localStorage : null);
      if (!store || typeof store.getItem !== 'function') {
        return memoryFallbackState ? sanitizeState(memoryFallbackState) : cloneDefaultState();
      }
      var rawText = store.getItem(STORAGE_KEY);
      if (!rawText) {
        return memoryFallbackState ? sanitizeState(memoryFallbackState) : cloneDefaultState();
      }
      var parsed = JSON.parse(rawText);
      var clean = sanitizeState(parsed);
      memoryFallbackState = clean;
      return clean;
    } catch (err) {
      return memoryFallbackState ? sanitizeState(memoryFallbackState) : cloneDefaultState();
    }
  }

  function saveState(partialState, storageObj) {
    var current = loadState(storageObj);
    var merged = sanitizeState({
      bestScore: partialState && partialState.bestScore !== undefined ? partialState.bestScore : current.bestScore,
      bestLevel: partialState && partialState.bestLevel !== undefined ? partialState.bestLevel : current.bestLevel,
      bestLines: partialState && partialState.bestLines !== undefined ? partialState.bestLines : current.bestLines,
      touchSensitivity: partialState && partialState.touchSensitivity !== undefined ? partialState.touchSensitivity : current.touchSensitivity,
      musicEnabled: partialState && partialState.musicEnabled !== undefined ? partialState.musicEnabled : current.musicEnabled,
      sfxEnabled: partialState && partialState.sfxEnabled !== undefined ? partialState.sfxEnabled : current.sfxEnabled,
      startLevel: partialState && partialState.startLevel !== undefined ? partialState.startLevel : current.startLevel
    });
    memoryFallbackState = merged;
    try {
      var store = storageObj !== undefined ? storageObj : (typeof window !== 'undefined' ? window.localStorage : null);
      if (store && typeof store.setItem === 'function') {
        store.setItem(STORAGE_KEY, JSON.stringify(merged));
      }
    } catch (err) {
      // Fallback safely to in-memory state
    }
    return merged;
  }

  function cloneDefaultSprintState() {
    return {
      bestTimeMs: null,
      bestScore: 0,
      completedRuns: 0
    };
  }

  function sanitizeSprintState(raw) {
    var base = cloneDefaultSprintState();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return base;
    }
    if (typeof raw.bestTimeMs === 'number' && isFinite(raw.bestTimeMs) && raw.bestTimeMs > 0) {
      base.bestTimeMs = Math.round(raw.bestTimeMs);
    }
    base.bestScore = sanitizeInt(raw.bestScore, 0, null, base.bestScore);
    base.completedRuns = sanitizeInt(raw.completedRuns, 0, null, base.completedRuns);
    return base;
  }

  function loadSprintState(storageObj) {
    try {
      var store = storageObj !== undefined ? storageObj : (typeof window !== 'undefined' ? window.localStorage : null);
      if (!store || typeof store.getItem !== 'function') {
        return memoryFallbackSprintState ? sanitizeSprintState(memoryFallbackSprintState) : cloneDefaultSprintState();
      }
      var rawText = store.getItem(SPRINT_STORAGE_KEY);
      if (!rawText) {
        return memoryFallbackSprintState ? sanitizeSprintState(memoryFallbackSprintState) : cloneDefaultSprintState();
      }
      var parsed = JSON.parse(rawText);
      var clean = sanitizeSprintState(parsed);
      memoryFallbackSprintState = clean;
      return clean;
    } catch (err) {
      return memoryFallbackSprintState ? sanitizeSprintState(memoryFallbackSprintState) : cloneDefaultSprintState();
    }
  }

  function saveSprintState(partialState, storageObj) {
    var current = loadSprintState(storageObj);
    var nextBestTime = current.bestTimeMs;
    if (partialState && partialState.bestTimeMs !== undefined) {
      nextBestTime = partialState.bestTimeMs;
    }
    var merged = sanitizeSprintState({
      bestTimeMs: nextBestTime,
      bestScore: partialState && partialState.bestScore !== undefined ? partialState.bestScore : current.bestScore,
      completedRuns: partialState && partialState.completedRuns !== undefined ? partialState.completedRuns : current.completedRuns
    });
    memoryFallbackSprintState = merged;
    try {
      var store = storageObj !== undefined ? storageObj : (typeof window !== 'undefined' ? window.localStorage : null);
      if (store && typeof store.setItem === 'function') {
        store.setItem(SPRINT_STORAGE_KEY, JSON.stringify(merged));
      }
    } catch (err) {
      // Fallback safely to in-memory state
    }
    return merged;
  }

  function cloneDefaultModesState() {
    return {
      ultra: { bestScore: 0, bestLines: 0, completedRuns: 0 },
      dig: { bestTimeMs: null, bestScore: 0, completedRuns: 0 }
    };
  }

  function sanitizeModesState(raw) {
    var base = cloneDefaultModesState();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return base;
    }
    if (raw.ultra && typeof raw.ultra === 'object' && !Array.isArray(raw.ultra)) {
      base.ultra.bestScore = sanitizeInt(raw.ultra.bestScore, 0, null, 0);
      base.ultra.bestLines = sanitizeInt(raw.ultra.bestLines, 0, null, 0);
      base.ultra.completedRuns = sanitizeInt(raw.ultra.completedRuns, 0, null, 0);
    }
    if (raw.dig && typeof raw.dig === 'object' && !Array.isArray(raw.dig)) {
      if (typeof raw.dig.bestTimeMs === 'number' && isFinite(raw.dig.bestTimeMs) && raw.dig.bestTimeMs > 0) {
        base.dig.bestTimeMs = Math.round(raw.dig.bestTimeMs);
      }
      base.dig.bestScore = sanitizeInt(raw.dig.bestScore, 0, null, 0);
      base.dig.completedRuns = sanitizeInt(raw.dig.completedRuns, 0, null, 0);
    }
    return base;
  }

  function loadModesState(storageObj) {
    try {
      var store = storageObj !== undefined ? storageObj : (typeof window !== 'undefined' ? window.localStorage : null);
      if (!store || typeof store.getItem !== 'function') {
        return memoryFallbackModesState ? sanitizeModesState(memoryFallbackModesState) : cloneDefaultModesState();
      }
      var rawText = store.getItem(MODES_STORAGE_KEY);
      if (!rawText) {
        return memoryFallbackModesState ? sanitizeModesState(memoryFallbackModesState) : cloneDefaultModesState();
      }
      var parsed = JSON.parse(rawText);
      var clean = sanitizeModesState(parsed);
      memoryFallbackModesState = clean;
      return clean;
    } catch (err) {
      return memoryFallbackModesState ? sanitizeModesState(memoryFallbackModesState) : cloneDefaultModesState();
    }
  }

  function saveModesState(partialState, storageObj) {
    var current = loadModesState(storageObj);
    var pUltra = partialState && partialState.ultra ? partialState.ultra : {};
    var pDig = partialState && partialState.dig ? partialState.dig : {};
    var merged = sanitizeModesState({
      ultra: {
        bestScore: pUltra.bestScore !== undefined ? pUltra.bestScore : current.ultra.bestScore,
        bestLines: pUltra.bestLines !== undefined ? pUltra.bestLines : current.ultra.bestLines,
        completedRuns: pUltra.completedRuns !== undefined ? pUltra.completedRuns : current.ultra.completedRuns
      },
      dig: {
        bestTimeMs: pDig.bestTimeMs !== undefined ? pDig.bestTimeMs : current.dig.bestTimeMs,
        bestScore: pDig.bestScore !== undefined ? pDig.bestScore : current.dig.bestScore,
        completedRuns: pDig.completedRuns !== undefined ? pDig.completedRuns : current.dig.completedRuns
      }
    });
    memoryFallbackModesState = merged;
    try {
      var store = storageObj !== undefined ? storageObj : (typeof window !== 'undefined' ? window.localStorage : null);
      if (store && typeof store.setItem === 'function') {
        store.setItem(MODES_STORAGE_KEY, JSON.stringify(merged));
      }
    } catch (err) {
      // Fallback safely to in-memory state
    }
    return merged;
  }

  function registerPwaIfHttp() {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    var proto = window.location && window.location.protocol;
    if (proto !== 'http:' && proto !== 'https:') {
      return;
    }
    try {
      if (!document.querySelector('link[rel="manifest"]')) {
        var link = document.createElement('link');
        link.rel = 'manifest';
        link.href = './manifest.webmanifest';
        document.head.appendChild(link);
      }
    } catch (err) {
      // Ignore DOM errors
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        navigator.serviceWorker.register('./service-worker.js').catch(function () {});
      } catch (err2) {
        // Ignore SW registration errors
      }
    }
  }

  function bootApp() {
    if (typeof document === 'undefined' || !EngineMod || !AudioMod || !RendererMod || !InputMod) {
      return null;
    }

    registerPwaIfHttp();

    var state = loadState();
    var sprintState = loadSprintState();
    var modesState = loadModesState();
    var selectedMode = GAME_MODES.MARATHON;
    var settingsOpen = false;
    var lastStatus = 'menu';

    // DOM Elements
    var el = {
      appShell: document.getElementById('app-shell'),
      boardStage: document.getElementById('board-stage'),
      boardCanvas: document.getElementById('board-canvas'),
      holdBox: document.getElementById('hold-box'),
      holdCanvas: document.getElementById('hold-canvas'),
      nextCanvas: document.getElementById('next-canvas'),
      scoreValue: document.getElementById('score-value'),
      levelValue: document.getElementById('level-value'),
      linesValue: document.getElementById('lines-value'),
      linesTargetSuffix: document.getElementById('lines-target-suffix'),
      garbageRow: document.getElementById('garbage-row'),
      garbageValue: document.getElementById('garbage-value'),
      garbageTargetSuffix: document.getElementById('garbage-target-suffix'),
      timeRow: document.getElementById('time-row'),
      timeValue: document.getElementById('time-value'),
      bestScoreValue: document.getElementById('best-score-value'),
      bestLevelValue: document.getElementById('best-level-value'),
      bestLinesValue: document.getElementById('best-lines-value'),
      bestSprintTimeValue: document.getElementById('best-sprint-time-value'),
      bestUltraScoreValue: document.getElementById('best-ultra-score-value'),
      bestDigTimeValue: document.getElementById('best-dig-time-value'),
      btnPause: document.getElementById('btn-pause'),
      btnSettings: document.getElementById('btn-settings'),
      btnMusic: document.getElementById('btn-music'),
      btnSfx: document.getElementById('btn-sfx'),
      gamepadBadge: document.getElementById('gamepad-badge'),
      overlayStart: document.getElementById('overlay-start'),
      btnModeMarathon: document.getElementById('btn-mode-marathon'),
      btnModeSprint: document.getElementById('btn-mode-sprint'),
      btnModeUltra: document.getElementById('btn-mode-ultra'),
      btnModeZen: document.getElementById('btn-mode-zen'),
      btnModeDig: document.getElementById('btn-mode-dig'),
      startSubtitle: document.getElementById('start-subtitle'),
      pickerLevelLabel: document.getElementById('picker-level-label'),
      btnLevelDown: document.getElementById('btn-level-down'),
      startLevelValue: document.getElementById('start-level-value'),
      btnLevelUp: document.getElementById('btn-level-up'),
      btnPlay: document.getElementById('btn-play'),
      btnStartSettings: document.getElementById('btn-start-settings'),
      overlayPause: document.getElementById('overlay-pause'),
      btnResume: document.getElementById('btn-resume'),
      btnPauseSettings: document.getElementById('btn-pause-settings'),
      btnRestart: document.getElementById('btn-restart'),
      btnPauseMenu: document.getElementById('btn-pause-menu'),
      overlayGameover: document.getElementById('overlay-gameover'),
      gameoverTitle: document.getElementById('gameover-title'),
      gameoverSummaryStats: document.getElementById('gameover-summary-stats'),
      finalScoreValue: document.getElementById('final-score-value'),
      finalLevelValue: document.getElementById('final-level-value'),
      finalLinesValue: document.getElementById('final-lines-value'),
      finalLinesTarget: document.getElementById('final-lines-target'),
      finalTimeItem: document.getElementById('final-time-item'),
      finalTimeValue: document.getElementById('final-time-value'),
      gameoverRecordBadge: document.getElementById('gameover-record-badge'),
      btnPlayAgain: document.getElementById('btn-play-again'),
      btnGameoverSettings: document.getElementById('btn-gameover-settings'),
      btnGameoverMenu: document.getElementById('btn-gameover-menu'),
      modalSettings: document.getElementById('modal-settings'),
      sensitivitySlider: document.getElementById('sensitivity-slider'),
      sensitivityValue: document.getElementById('sensitivity-value'),
      toggleMusic: document.getElementById('toggle-music'),
      toggleSfx: document.getElementById('toggle-sfx'),
      settingsGamepadStatus: document.getElementById('settings-gamepad-status'),
      btnCloseSettings: document.getElementById('btn-close-settings')
    };

    var engine = EngineMod.createEngine();
    var audio = AudioMod.createAudioController({
      musicEnabled: state.musicEnabled,
      sfxEnabled: state.sfxEnabled
    });
    var renderer = RendererMod.createRenderer({
      boardCanvas: el.boardCanvas,
      holdCanvas: el.holdCanvas,
      nextCanvas: el.nextCanvas,
      boardStage: el.boardStage
    });

    function syncAudioButtons() {
      var m = audio.isMusicEnabled();
      var s = audio.isSfxEnabled();
      if (el.btnMusic) {
        el.btnMusic.setAttribute('aria-pressed', String(m));
        el.btnMusic.classList.toggle('muted', !m);
      }
      if (el.btnSfx) {
        el.btnSfx.setAttribute('aria-pressed', String(s));
        el.btnSfx.classList.toggle('muted', !s);
      }
      if (el.toggleMusic) {
        el.toggleMusic.setAttribute('aria-pressed', String(m));
        el.toggleMusic.textContent = m ? 'Activada' : 'Silenciada';
      }
      if (el.toggleSfx) {
        el.toggleSfx.setAttribute('aria-pressed', String(s));
        el.toggleSfx.textContent = s ? 'Activados' : 'Silenciados';
      }
    }

    function syncSensitivityUI() {
      if (el.sensitivitySlider) {
        el.sensitivitySlider.value = String(state.touchSensitivity);
      }
      if (el.sensitivityValue) {
        el.sensitivityValue.textContent = String(state.touchSensitivity);
      }
    }

    function syncStartLevelUI() {
      if (el.startLevelValue) {
        el.startLevelValue.textContent = String(state.startLevel);
      }
    }

    function syncRecordsUI() {
      if (el.bestScoreValue) el.bestScoreValue.textContent = String(state.bestScore);
      if (el.bestLevelValue) el.bestLevelValue.textContent = String(state.bestLevel);
      if (el.bestLinesValue) el.bestLinesValue.textContent = String(state.bestLines);
      if (el.bestSprintTimeValue) {
        el.bestSprintTimeValue.textContent = sprintState.bestTimeMs !== null
          ? formatTimeMs(sprintState.bestTimeMs)
          : '--:--.--';
      }
      if (el.bestUltraScoreValue) {
        el.bestUltraScoreValue.textContent = String(modesState.ultra.bestScore);
      }
      if (el.bestDigTimeValue) {
        el.bestDigTimeValue.textContent = modesState.dig.bestTimeMs !== null
          ? formatTimeMs(modesState.dig.bestTimeMs)
          : '--:--.--';
      }
    }

    var MODE_META = {};
    MODE_META[GAME_MODES.MARATHON] = { subtitle: 'Modo Maratón', picker: 'Nivel inicial', className: '' };
    MODE_META[GAME_MODES.SPRINT] = { subtitle: 'Sprint · 40 líneas', picker: 'Velocidad fija (nivel)', className: 'mode-sprint' };
    MODE_META[GAME_MODES.ULTRA] = { subtitle: 'Ultra · 2 minutos', picker: 'Velocidad fija (nivel)', className: 'mode-ultra' };
    MODE_META[GAME_MODES.ZEN] = { subtitle: 'Modo Zen · Sin Game Over', picker: 'Velocidad fija (nivel)', className: 'mode-zen' };
    MODE_META[GAME_MODES.DIG] = { subtitle: 'Dig · 10 filas de basura', picker: 'Velocidad fija (nivel)', className: 'mode-dig' };

    var modeButtons = [
      { btn: el.btnModeMarathon, mode: GAME_MODES.MARATHON },
      { btn: el.btnModeSprint, mode: GAME_MODES.SPRINT },
      { btn: el.btnModeUltra, mode: GAME_MODES.ULTRA },
      { btn: el.btnModeZen, mode: GAME_MODES.ZEN },
      { btn: el.btnModeDig, mode: GAME_MODES.DIG }
    ];

    function syncModeUI() {
      var meta = MODE_META[selectedMode] || MODE_META[GAME_MODES.MARATHON];
      var isSprint = selectedMode === GAME_MODES.SPRINT;
      var isUltra = selectedMode === GAME_MODES.ULTRA;
      var isDig = selectedMode === GAME_MODES.DIG;

      if (el.appShell) {
        el.appShell.classList.toggle('mode-sprint', isSprint);
        el.appShell.classList.toggle('mode-ultra', isUltra);
        el.appShell.classList.toggle('mode-zen', selectedMode === GAME_MODES.ZEN);
        el.appShell.classList.toggle('mode-dig', isDig);
      }

      var idx, item, active;
      for (idx = 0; idx < modeButtons.length; idx++) {
        item = modeButtons[idx];
        if (item.btn) {
          active = item.mode === selectedMode;
          item.btn.classList.toggle('is-selected', active);
          item.btn.setAttribute('aria-pressed', String(active));
        }
      }

      if (el.startSubtitle) el.startSubtitle.textContent = meta.subtitle;
      if (el.pickerLevelLabel) el.pickerLevelLabel.textContent = meta.picker;
      if (el.linesTargetSuffix) {
        el.linesTargetSuffix.hidden = !isSprint;
        el.linesTargetSuffix.textContent = '/' + SPRINT_TARGET_LINES;
      }
      if (el.garbageRow) el.garbageRow.hidden = !isDig;
      if (el.garbageTargetSuffix) el.garbageTargetSuffix.textContent = '/' + DIG_GARBAGE_ROWS;
      if (el.timeRow) {
        el.timeRow.hidden = !(isSprint || isUltra || isDig);
      }
      if (engine.getSnapshot().status === 'menu') {
        if (el.timeValue) {
          el.timeValue.textContent = formatTimeMs(isUltra ? ULTRA_DURATION_MS : 0);
        }
        if (el.garbageValue && isDig) {
          el.garbageValue.textContent = String(DIG_GARBAGE_ROWS);
        }
      }
    }

    function syncOverlays(status) {
      if (el.overlayStart) el.overlayStart.hidden = status !== 'menu';
      if (el.overlayPause) el.overlayPause.hidden = status !== 'paused';
      if (el.overlayGameover) el.overlayGameover.hidden = status !== 'gameover';
      if (el.modalSettings) el.modalSettings.hidden = !settingsOpen;
      if (el.btnPause) {
        var canPause = status === 'playing' || status === 'paused';
        el.btnPause.disabled = !canPause;
        el.btnPause.setAttribute('aria-disabled', String(!canPause));
        el.btnPause.setAttribute('aria-pressed', String(status === 'paused'));
      }
    }

    function updateHud(snap) {
      if (el.scoreValue) el.scoreValue.textContent = String(snap.score);
      if (el.levelValue) el.levelValue.textContent = String(snap.level);
      if (el.linesValue) el.linesValue.textContent = String(snap.lines);
      if (el.garbageValue && snap.mode === GAME_MODES.DIG && snap.garbageRemaining !== null) {
        el.garbageValue.textContent = String(snap.garbageRemaining);
      }
      if (el.timeValue) {
        if (snap.mode === GAME_MODES.ULTRA && snap.timeRemainingMs !== null) {
          el.timeValue.textContent = formatTimeMs(snap.timeRemainingMs);
        } else if (snap.mode === GAME_MODES.SPRINT || snap.mode === GAME_MODES.DIG) {
          el.timeValue.textContent = formatTimeMs(snap.elapsedMs);
        }
      }
    }

    function setGameoverSummary(title, ev, showTime, targetSuffix, isNewRecord) {
      if (el.gameoverTitle) el.gameoverTitle.textContent = title;
      if (el.finalScoreValue) el.finalScoreValue.textContent = String(ev.score);
      if (el.finalLevelValue) el.finalLevelValue.textContent = String(ev.level);
      if (el.finalLinesValue) el.finalLinesValue.textContent = String(ev.lines);
      if (el.finalLinesTarget) {
        el.finalLinesTarget.hidden = !targetSuffix;
        if (targetSuffix) el.finalLinesTarget.textContent = targetSuffix;
      }
      if (el.finalTimeItem) el.finalTimeItem.hidden = !showTime;
      if (el.finalTimeValue && showTime) el.finalTimeValue.textContent = formatTimeMs(ev.timeMs);
      if (el.gameoverSummaryStats) el.gameoverSummaryStats.classList.toggle('has-time', Boolean(showTime));
      if (el.gameoverRecordBadge) el.gameoverRecordBadge.hidden = !isNewRecord;
    }

    function processEvents(events) {
      if (!events || !events.length) {
        return;
      }
      audio.handleEvents(events);
      renderer.triggerEffects(events);

      var i, ev;
      for (i = 0; i < events.length; i++) {
        ev = events[i];
        if (ev.type === 'gameOver') {
          var won = Boolean(ev.victory);
          if (ev.mode === GAME_MODES.SPRINT) {
            var isNewSprintRecord = won && (sprintState.bestTimeMs === null || ev.timeMs < sprintState.bestTimeMs);
            if (won) {
              sprintState = saveSprintState({
                bestTimeMs: isNewSprintRecord ? Math.max(1, Math.round(ev.timeMs)) : sprintState.bestTimeMs,
                bestScore: Math.max(sprintState.bestScore, ev.score),
                completedRuns: sprintState.completedRuns + 1
              });
              syncRecordsUI();
            }
            setGameoverSummary(won ? '¡SPRINT COMPLETADO!' : 'FIN DE LA PARTIDA', ev, true, '/' + SPRINT_TARGET_LINES, isNewSprintRecord);
          } else if (ev.mode === GAME_MODES.ULTRA) {
            var isNewUltraRecord = won && ev.score > modesState.ultra.bestScore && ev.score > 0;
            if (won) {
              modesState = saveModesState({
                ultra: {
                  bestScore: Math.max(modesState.ultra.bestScore, ev.score),
                  bestLines: Math.max(modesState.ultra.bestLines, ev.lines),
                  completedRuns: modesState.ultra.completedRuns + 1
                }
              });
              syncRecordsUI();
            }
            setGameoverSummary(won ? '¡ULTRA COMPLETADO!' : 'FIN DE LA PARTIDA', ev, true, null, isNewUltraRecord);
          } else if (ev.mode === GAME_MODES.DIG) {
            var isNewDigRecord = won && (modesState.dig.bestTimeMs === null || ev.timeMs < modesState.dig.bestTimeMs);
            if (won) {
              modesState = saveModesState({
                dig: {
                  bestTimeMs: isNewDigRecord ? Math.max(1, Math.round(ev.timeMs)) : modesState.dig.bestTimeMs,
                  bestScore: Math.max(modesState.dig.bestScore, ev.score),
                  completedRuns: modesState.dig.completedRuns + 1
                }
              });
              syncRecordsUI();
            }
            setGameoverSummary(won ? '¡EXCAVACIÓN COMPLETA!' : 'FIN DE LA PARTIDA', ev, true, null, isNewDigRecord);
          } else {
            var isNewRecord = ev.score > state.bestScore && ev.score > 0;
            state = saveState({
              bestScore: Math.max(state.bestScore, ev.score),
              bestLevel: Math.max(state.bestLevel, ev.level),
              bestLines: Math.max(state.bestLines, ev.lines)
            });
            syncRecordsUI();
            setGameoverSummary('FIN DE LA PARTIDA', ev, false, null, isNewRecord);
          }
        }
      }
    }

    function startNewGame() {
      audio.unlock();
      renderer.resetEffects();
      input.clearAll();
      syncModeUI();
      var res = engine.start(state.startLevel, { mode: selectedMode });
      processEvents(res.events);
      var snap = engine.getSnapshot();
      lastStatus = snap.status;
      audio.syncState(snap.status);
      syncOverlays(snap.status);
      updateHud(snap);
    }

    function pauseGame() {
      var snap = engine.getSnapshot();
      if (snap.status === 'playing') {
        engine.pause();
        input.clearAll();
        audio.syncState('paused');
        lastStatus = 'paused';
        syncOverlays('paused');
      }
    }

    function resumeGame() {
      audio.unlock();
      var snap = engine.getSnapshot();
      if (snap.status === 'paused') {
        engine.resume();
        input.clearAll();
        audio.syncState('playing');
        lastStatus = 'playing';
        syncOverlays('playing');
      }
    }

    function togglePauseGame() {
      var snap = engine.getSnapshot();
      if (snap.status === 'playing') {
        pauseGame();
      } else if (snap.status === 'paused') {
        resumeGame();
      }
    }

    function openSettings() {
      audio.unlock();
      var snap = engine.getSnapshot();
      if (snap.status === 'playing') {
        pauseGame();
      }
      settingsOpen = true;
      syncOverlays(engine.getSnapshot().status);
    }

    function closeSettings() {
      settingsOpen = false;
      syncOverlays(engine.getSnapshot().status);
    }

    function goToMenu() {
      audio.unlock();
      settingsOpen = false;
      engine.reset();
      renderer.resetEffects();
      input.clearAll();
      var snap = engine.getSnapshot();
      lastStatus = snap.status;
      audio.syncState(snap.status);
      syncModeUI();
      syncOverlays(snap.status);
      updateHud(snap);
    }

    var input = InputMod.createInputController({
      boardElement: el.boardStage,
      holdElement: el.holdBox,
      getBoardMetrics: renderer.getBoardMetrics,
      getGameStatus: function () {
        return engine.getSnapshot().status;
      },
      isModalOpen: function () {
        return settingsOpen;
      },
      onUserGesture: function () {
        audio.unlock();
      },
      onGamepadChange: function (info) {
        if (el.gamepadBadge) {
          el.gamepadBadge.classList.toggle('connected', info.connected);
          var txt = el.gamepadBadge.querySelector('.gamepad-text');
          if (txt) txt.textContent = info.label;
        }
        if (el.settingsGamepadStatus) {
          el.settingsGamepadStatus.classList.toggle('connected', info.connected);
          el.settingsGamepadStatus.textContent = info.label;
        }
      },
      onAction: function (action) {
        var res = null;
        if (action === 'moveLeft') {
          res = engine.moveLeft();
        } else if (action === 'moveRight') {
          res = engine.moveRight();
        } else if (action === 'softDropStart') {
          engine.setSoftDrop(true);
        } else if (action === 'softDropEnd') {
          engine.setSoftDrop(false);
        } else if (action === 'softDropStep') {
          res = engine.softDropStep();
        } else if (action === 'hardDrop') {
          res = engine.hardDrop();
        } else if (action === 'rotateCW') {
          res = engine.rotateCW();
        } else if (action === 'rotateCCW') {
          res = engine.rotateCCW();
        } else if (action === 'hold') {
          res = engine.hold();
        } else if (action === 'pauseToggle') {
          togglePauseGame();
        } else if (action === 'confirmStart') {
          startNewGame();
        }
        if (res && res.events && res.events.length) {
          processEvents(res.events);
        }
      },
      sensitivity: state.touchSensitivity
    });

    function bindButton(btn, handler) {
      if (!btn) return;
      btn.addEventListener('click', function () {
        btn.blur();
        audio.unlock();
        handler();
      });
    }

    bindButton(el.btnPlay, startNewGame);
    bindButton(el.btnPlayAgain, startNewGame);
    bindButton(el.btnRestart, startNewGame);
    bindButton(el.btnPause, togglePauseGame);
    bindButton(el.btnResume, resumeGame);
    bindButton(el.btnPauseMenu, goToMenu);
    bindButton(el.btnGameoverMenu, goToMenu);
    bindButton(el.btnSettings, openSettings);
    bindButton(el.btnStartSettings, openSettings);
    bindButton(el.btnPauseSettings, openSettings);
    bindButton(el.btnGameoverSettings, openSettings);
    bindButton(el.btnCloseSettings, closeSettings);

    bindButton(el.btnLevelDown, function () {
      state = saveState({ startLevel: Math.max(1, state.startLevel - 1) });
      syncStartLevelUI();
    });

    bindButton(el.btnLevelUp, function () {
      state = saveState({ startLevel: Math.min(15, state.startLevel + 1) });
      syncStartLevelUI();
    });

    function selectMode(nextMode) {
      selectedMode = MODE_META[nextMode] ? nextMode : GAME_MODES.MARATHON;
      syncModeUI();
    }

    (function bindModeButtons() {
      var i;
      for (i = 0; i < modeButtons.length; i++) {
        (function (entry) {
          bindButton(entry.btn, function () {
            selectMode(entry.mode);
          });
        })(modeButtons[i]);
      }
    })();

    function toggleMusic() {
      var next = !audio.isMusicEnabled();
      audio.setMusicEnabled(next);
      state = saveState({ musicEnabled: next });
      syncAudioButtons();
    }

    function toggleSfx() {
      var next = !audio.isSfxEnabled();
      audio.setSfxEnabled(next);
      state = saveState({ sfxEnabled: next });
      syncAudioButtons();
    }

    bindButton(el.btnMusic, toggleMusic);
    bindButton(el.toggleMusic, toggleMusic);
    bindButton(el.btnSfx, toggleSfx);
    bindButton(el.toggleSfx, toggleSfx);

    if (el.sensitivitySlider) {
      var onSensChange = function () {
        var val = sanitizeInt(el.sensitivitySlider.value, 1, 10, 5);
        state = saveState({ touchSensitivity: val });
        input.setSensitivity(val);
        syncSensitivityUI();
      };
      el.sensitivitySlider.addEventListener('input', onSensChange);
      el.sensitivitySlider.addEventListener('change', onSensChange);
    }

    if (el.modalSettings) {
      el.modalSettings.addEventListener('click', function (e) {
        if (e.target === el.modalSettings) {
          closeSettings();
        }
      });
    }

    window.addEventListener('keydown', function (e) {
      if ((e.code === 'Escape' || e.key === 'Escape') && settingsOpen) {
        e.preventDefault();
        closeSettings();
      }
    });

    window.addEventListener('blur', function () {
      input.clearAll();
      if (engine.getSnapshot().status === 'playing') {
        pauseGame();
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        input.clearAll();
        if (engine.getSnapshot().status === 'playing') {
          pauseGame();
        }
      }
    });

    window.addEventListener('resize', function () {
      renderer.resize();
    });

    // Initial UI sync
    renderer.resize();
    syncAudioButtons();
    syncSensitivityUI();
    syncStartLevelUI();
    syncRecordsUI();
    syncModeUI();
    syncOverlays('menu');

    var lastTime = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    function frame(now) {
      var dtMs = Math.min(100, Math.max(0, now - lastTime));
      lastTime = now;

      input.update(dtMs);

      var snap = engine.getSnapshot();
      if (snap.status === 'playing' && !settingsOpen) {
        var stepRes = engine.step(dtMs);
        processEvents(stepRes.events);
        snap = engine.getSnapshot();
      }

      if (snap.status !== lastStatus) {
        lastStatus = snap.status;
        audio.syncState(snap.status);
        syncOverlays(snap.status);
      }

      updateHud(snap);
      renderer.render(snap, dtMs);
      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);

    return {
      engine: engine,
      audio: audio,
      renderer: renderer,
      input: input
    };
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bootApp);
    } else {
      bootApp();
    }
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    SPRINT_STORAGE_KEY: SPRINT_STORAGE_KEY,
    MODES_STORAGE_KEY: MODES_STORAGE_KEY,
    DEFAULT_STATE: DEFAULT_STATE,
    DEFAULT_SPRINT_STATE: DEFAULT_SPRINT_STATE,
    DEFAULT_MODES_STATE: DEFAULT_MODES_STATE,
    formatTimeMs: formatTimeMs,
    sanitizeState: sanitizeState,
    loadState: loadState,
    saveState: saveState,
    sanitizeSprintState: sanitizeSprintState,
    loadSprintState: loadSprintState,
    saveSprintState: saveSprintState,
    sanitizeModesState: sanitizeModesState,
    loadModesState: loadModesState,
    saveModesState: saveModesState,
    bootApp: bootApp
  };

  root.Tetris = root.Tetris || {};
  root.Tetris.Main = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
