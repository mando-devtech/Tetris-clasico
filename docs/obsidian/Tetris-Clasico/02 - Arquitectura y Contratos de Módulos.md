---
title: "Arquitectura y Contratos de Módulos"
tags:
  - proyecto/tetris-clasico
  - arquitectura
  - contratos
updated: 2026-11-30
---

# 02 — Arquitectura y Contratos de Módulos

Volver a [[00 - Tetris Clásico (Brain Maestro)]].

## 1. Estructura de Archivos del Proyecto

```text
tetris-clasico/
├── index.html                  # Shell HTML5 semántico en español + carga defer
├── styles.css                  # Tema oscuro Glassmorphism, responsivo PC/Móvil (>=80% tablero)
├── manifest.webmanifest        # Manifiesto PWA con rutas relativas
├── service-worker.js           # Caché offline aislado (tetris-clasico-v1)
├── .nojekyll                   # Evita procesamiento Jekyll en GitHub Pages
├── .gitignore
├── README.md                   # Guía local + publicación GitHub Pages
├── index_unico.html            # (Generado aparte) Bundle autocontenido de 118 KB en un solo archivo
├── icons/
│   ├── icon.svg
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── icon-512-maskable.png
│   └── apple-touch-icon.png
├── js/
│   ├── constants.js            # Tetris.Constants
│   ├── audio.js                # Tetris.Audio
│   ├── engine.js               # Tetris.Engine
│   ├── renderer.js             # Tetris.Renderer
│   ├── input.js                # Tetris.Input
│   └── main.js                 # Tetris.Main
└── tests/
    ├── unit/                   # 6 archivos (49 tests con node --test)
    └── e2e/                    # Harness + 8 suites (76 tests Playwright)
```

---

## 2. Patrón de Módulos y Compatibilidad Dual

Cada módulo JS utiliza una **IIFE** compatible simultáneamente con navegador (`file://` y `https://`) y Node.js (`node --test`):

```js
(function (root) {
  'use strict';
  // ...
  root.Tetris = root.Tetris || {};
  root.Tetris.<Modulo> = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- **Orden estricto de carga en `index.html`:** `constants.js` → `audio.js` → `engine.js` → `renderer.js` → `input.js` → `main.js`.
- **PWA condicional (`registerPwaIfHttp`):** solo inyecta `manifest.webmanifest` y registra `service-worker.js` cuando `location.protocol` es `http:` o `https:`. En `file://` no genera errores de consola.

---

## 3. Contratos por Módulo

### `js/constants.js` (`Tetris.Constants`)
- **Tablero:** `COLS = 10`, `VISIBLE_ROWS = 20`, `BUFFER_ROWS = 4`, `TOTAL_ROWS = 24`.
- **Piezas:** `I, O, T, S, Z, J, L` con sus 4 estados SRS (`0..3`) y `SPAWN_POS` en filas de buffer `2..3`.
- **Wall-Kicks (`WALL_KICKS`):** tablas oficiales `JLSTZ`, `I` y `O` usando `[dCol, dRow]` con `+dCol = derecha` y `+dRow = abajo`.
- **Tiempos y constantes:**
  - `LOCK_DELAY_MS = 500`, `MAX_LOCK_RESETS = 15`, `LINES_PER_LEVEL = 10`
  - `DAS_MS = 160`, `ARR_MS = 35`, `SOFT_DROP_REPEAT_MS = 40`
  - `GAMEPAD_DEADZONE_X = 0.30`, `GAMEPAD_SOFT_DROP_Y = 0.45`
  - `TOUCH_SENSITIVITY_MIN = 1`, `MAX = 10`, `DEFAULT = 5`
- **Modos y constantes extra:** `GAME_MODES = { MARATHON: 'marathon', SPRINT: 'sprint', ULTRA: 'ultra', ZEN: 'zen', DIG: 'dig' }`, `SPRINT_TARGET_LINES = 40`, `ULTRA_DURATION_MS = 120000`, `DIG_GARBAGE_ROWS = 10`, `GARBAGE_CELL = 'G'`, `GARBAGE_COLOR`, `SPRINT_STORAGE_KEY = 'tetris_clasico_sprint_v1'`, `MODES_STORAGE_KEY = 'tetris_clasico_modes_v1'`.
- **Curva de gravedad (`getGravityMs(level)`):** fórmula Guideline `((0.8 - (eff - 1) * 0.007) ^ (eff - 1)) * 1000` con `eff` acotado a `1..20`.

### `js/engine.js` (`Tetris.Engine`)
- `createEngine({ rng, nextCount })` mantiene todo el estado de partida sin tocar el DOM.
- `start(initialLevel, { mode, targetLines, durationMs, garbageRows })` soporta **Maratón** (sube nivel cada 10 líneas), **Sprint 40L**, **Ultra 2m** (cuenta regresiva `timeRemainingMs`), **Zen** (limpia tablero sin Game Over con evento `zenReset`) y **Dig** (genera `garbageRows` filas con 1 hueco y cierra con `dig_complete` al limpiarlas).
- Implementa **7-Bag** (Fisher-Yates), caída por gravedad multi-fila (`while` para niveles >1G), *Extended Placement Lock Delay*, *Hold* (reinicia rotación a `0`), *Hard Drop* (`+2/celda`), *Soft Drop* (`+1/celda`), detección de `block_out` / `lock_out` y puntuación con `Combo` y `Back-to-Back`.
- Emite eventos estructurados (`move`, `rotate`, `hold`, `softDrop`, `hardDrop`, `lock`, `lineClear`, `levelUp`, `sprintComplete`, `ultraComplete`, `digComplete`, `zenReset`, `gameOver`) consumidos por `Audio` y `Renderer`.

### `js/audio.js` (`Tetris.Audio`)
- Sintetiza en tiempo real vía `AudioContext` (osciladores `square`, `triangle`, `sine`, `sawtooth` + envolventes `GainNode`), incluyendo fanfarria `victory` para Sprint completado.
- Scheduler con *lookahead* (`25 ms` / `120 ms`) para **Korobeiniki** a `144 BPM` (`24` compases `A-A-B`, `96` tiempos en total, voz principal + bajo).
- Pausa y limpia osciladores activos inmediatamente al pausar, silenciar o terminar la partida.

### `js/renderer.js` (`Tetris.Renderer`)
- Calcula tamaño entero de celda (`Math.max(12, Math.floor(Math.min(availW/10, availH/20)))`) y limita `devicePixelRatio` a `<= 2`.
- Adapta `#next-canvas` verticalmente en escritorio (`96×228`) y horizontalmente en móvil (`126×44`).
- Renderiza cuadrícula, bloques con bisel/brillo, pieza fantasma, pulso sutil de *lock delay*, partículas (`<= 120`), estela de *Hard Drop* y textos flotantes (`¡TETRIS!`, `BACK TO BACK`, `COMBO ×N`, `¡NIVEL N!`, `¡40 LÍNEAS!`).

### `js/input.js` (`Tetris.Input`)
- **`computeTouchThresholds(sensitivity, cellSizePx)`:** escala `factor = 1.5 - (s - 1) * (0.9 / 9)` para adaptar `pxPerCell`, `softDropStepPx`, `flickMinDistPx`, `holdSwipeMinPx` y `flickMinVelPxPerMs` (`0.42` en S=1 a `0.28` en S=10, ventana `260 ms`).
- **Bloqueo post-flick:** tras disparar `hardDrop` o `hold` por deslizamiento, bloquea el puntero hasta `pointerup` para no mover ni soltar la siguiente pieza.
- **Gamepad API:** sondea `navigator.getGamepads()` cada frame y escucha `gamepadconnected`/`gamepaddisconnected`; aplica `deadzone 0.30`, *DAS/ARR* lateral y detección de flanco de subida (*rising edge*) en botones.

### `js/main.js` (`Tetris.Main`)
- Persistencia general bajo `'tetris_clasico_v1'` (`sanitizeState`) y récords de Sprint bajo `'tetris_clasico_sprint_v1'` (`sanitizeSprintState`, `loadSprintState`, `saveSprintState`, `formatTimeMs`), con respaldo en memoria si `localStorage` falla o está corrupto.
- Estructura JSON guardada:
  ```json
  {
    "bestScore": 0,
    "bestLevel": 0,
    "bestLines": 0,
    "touchSensitivity": 5,
    "musicEnabled": true,
    "sfxEnabled": true,
    "startLevel": 1
  }
  ```

Ver resultados de pruebas en [[03 - Historial de Pruebas y Calidad]].
