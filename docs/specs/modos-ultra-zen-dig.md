---
title: "Especificación Funcional y Técnica — Modos Ultra 2 Minutos, Zen y Dig"
status: aprobado
updated: 2026-11-30
---

# Especificación: Modos Ultra (2 Min), Zen y Dig (Excavación)

## 1. Resumen de Nuevos Modos
Además de **Maratón** y **Sprint 40 Líneas**, se añaden tres modos estándar modernos manteniendo compatibilidad total con `file://`, PWA offline y controles PC / móvil / Xbox:

| Modo | Identificador | Objetivo | Velocidad | Condición de fin | Métrica principal |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Ultra 2 Min** | `'ultra'` | Lograr el mayor puntaje en `02:00.00` | Fija (`1–15`) | Cuenta regresiva llega a `00:00.00` (victoria) o Top-Out | `Puntaje` |
| **Modo Zen** | `'zen'` | Práctica relajada sin derrota | Fija (`1–15`) | Infinito (solo salida manual por Pausa → Reiniciar / Menú) | `Puntaje` / `Líneas` |
| **Dig / Excavación** | `'dig'` | Limpiar `10` filas de basura iniciales hasta el fondo | Fija (`1–15`) | `garbageRemaining === 0` (victoria) o Top-Out | `Tiempo (MM:SS.cc)` |

---

## 2. Reglas Detalladas por Modo

### 2.1 Ultra 2 Minutos (`mode: 'ultra'`)
- Duración fija `ULTRA_DURATION_MS = 120000` (2 minutos exactos).
- El HUD muestra el reloj en cuenta regresiva (`timeRemainingMs = Math.max(0, 120000 - elapsedMs)`), iniciando en `02:00.00` y congelándose en Pausa / Ajustes / pérdida de foco.
- El nivel seleccionado (`1–15`) permanece constante durante los 2 minutos.
- Al llegar a `120000 ms`, `step(dtMs)` recorta el delta restante exacto, detiene el juego con `reason: 'ultra_complete'` (`victory: true`), emite `ultraComplete`, reproduce `victory` SFX, muestra el callout `'¡TIEMPO!'` y presenta `'¡ULTRA COMPLETADO!'`.
- Récord guardado en `tetris_clasico_modes_v1.ultra.bestScore` únicamente si completó los 2 minutos sin Top-Out anticipado.

### 2.2 Modo Zen (`mode: 'zen'`)
- Juego continuo sin Game Over: si una pieza causa `block_out` o `lock_out` al tocar el techo, en lugar de terminar la partida:
  - Se limpia el tablero dejando libres todas las filas (`board = createEmptyBoard()`),
  - Se emite `{ type: 'zenReset' }`, el renderer muestra el callout `'¡ZEN RESET!'` y el jugador continúa conservando su `score`, `lines` y `level`.
- El nivel permanece fijo en el seleccionado (`1–15`).

### 2.3 Dig / Excavación (`mode: 'dig'`)
- Al iniciar (`DIG_GARBAGE_ROWS = 10` por defecto, configurable en pruebas vía `startOptions.garbageRows`), las últimas `N` filas del tablero (`rows TOTAL_ROWS - N .. TOTAL_ROWS - 1`) se generan con bloques de basura (`'G'`) y **1 hueco** por fila (evitando repetir la misma columna de hueco en filas consecutivas cuando sea posible).
- Los bloques `'G'` se renderizan con `GARBAGE_COLOR` (`#64748b`, biselado estilo acero oscuro).
- Cada fila limpiada que contenía `'G'` reduce `garbageRemaining` (calculado directamente contando filas del tablero que aún contienen `'G'`). Limpiar líneas normales por encima de la basura no reduce `garbageRemaining`.
- El cronómetro `elapsedMs` avanza en `MM:SS.cc` solo mientras `status === 'playing'`.
- Cuando `garbageRemaining === 0`: finaliza con `reason: 'dig_complete'` (`victory: true`), emite `digComplete`, reproduce `victory` SFX, muestra `'¡EXCAVADO!'`, título `'¡EXCAVACIÓN COMPLETA!'` y guarda el mejor tiempo en `tetris_clasico_modes_v1.dig.bestTimeMs`.

---

## 3. Contratos Técnicos y Persistencia

### 3.1 `Tetris.Constants` (`js/constants.js`)
- `GAME_MODES`: `{ MARATHON: 'marathon', SPRINT: 'sprint', ULTRA: 'ultra', ZEN: 'zen', DIG: 'dig' }`
- `ULTRA_DURATION_MS = 120000`
- `DIG_GARBAGE_ROWS = 10`
- `GARBAGE_CELL = 'G'`
- `GARBAGE_COLOR`: `{ fill: '#64748b', light: '#cbd5e1', dark: '#334155', glow: 'rgba(148, 163, 184, 0.45)' }`
- `MODES_STORAGE_KEY = 'tetris_clasico_modes_v1'`
- `DEFAULT_MODES_STATE`:
  ```json
  {
    "ultra": { "bestScore": 0, "bestLines": 0, "completedRuns": 0 },
    "dig": { "bestTimeMs": null, "bestScore": 0, "completedRuns": 0 }
  }
  ```
- Se conservan intactos `tetris_clasico_v1` (Maratón y ajustes) y `tetris_clasico_sprint_v1` (Sprint 40L), así como el aislamiento frente a `diana_sudoku_v1` y `diana-sudoku-v1`.

### 3.2 `Tetris.Engine` (`js/engine.js`)
- `getSnapshot()` añade:
  - `timeRemainingMs`: `Math.max(0, ULTRA_DURATION_MS - elapsedMs)` en `'ultra'`, `null` en los demás modos.
  - `garbageRemaining`: cantidad de filas con `'G'` en `'dig'`, `null` en los demás modos.
  - `garbageTarget`: `garbageRows` objetivo en `'dig'`, `null` en los demás modos.
- `start(initialLevel, { mode, targetLines, durationMs, garbageRows })` soporta parametrización determinista para pruebas unitarias.

### 3.3 UI Responsiva (`index.html`, `styles.css`, `js/main.js`)
- Selector de 5 modos en `#overlay-start`: `#btn-mode-marathon`, `#btn-mode-sprint`, `#btn-mode-ultra`, `#btn-mode-zen`, `#btn-mode-dig`.
- Panel de récords (`records-card`): muestra `Mejor puntaje` (Maratón), `Mejor Sprint`, `Mejor Ultra` (`#best-ultra-score-value`) y `Mejor Dig` (`#best-dig-time-value`).
- Barra móvil (`<= 820px`): mantiene máximo 3 columnas visibles en `.stats-card` en todos los modos (`mode-sprint`, `mode-ultra`, `mode-dig`) para garantizar `stageHeightRatio >= 0.80` y cero desbordamientos en `360×640`.
