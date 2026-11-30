---
title: "Especificación Funcional y Técnica — Modo Sprint 40 Líneas"
status: aprobado
updated: 2026-11-30
---

# Especificación: Modo Sprint 40 Líneas

## 1. Resumen Funcional
El modo **Sprint 40 Líneas** es un modo contrarreloj estándar del Tetris moderno donde el objetivo del jugador es **limpiar 40 líneas en el menor tiempo posible**. A diferencia del Modo Maratón, la velocidad de caída (nivel) permanece fija durante toda la partida y el resultado principal es el **tiempo transcurrido** (`MM:SS.cc`).

---

## 2. Reglas de Juego y Experiencia de Usuario

### 2.1 Selección de Modo y Configuración Inicial
- En la pantalla de inicio (`#overlay-start`) se muestra un selector de modo con dos opciones:
  - **Maratón** (`#btn-mode-marathon`, por defecto).
  - **Sprint 40L** (`#btn-mode-sprint`).
- Al seleccionar **Sprint 40L**:
  - El subtítulo cambia a `Sprint · 40 líneas`.
  - El selector de nivel (`1–15`) conserva su funcionamiento, etiquetado como `Velocidad fija (nivel)`, manteniendo la velocidad elegida constante durante toda la corrida (sin subir de nivel cada 10 líneas).
  - En el panel de **Récords** (`records-card`) se muestra además **Mejor Sprint** (`#best-sprint-time-value`), con formato `MM:SS.cc` o `--:--.--` si aún no existe una corrida completada.

### 2.2 Durante la Partida
- Se aplican las mismas mecánicas modernas estándar: *7-Bag*, SRS con *wall-kicks*, *Lock Delay* de 500 ms (hasta 15 reinicios), *Ghost*, *Hold* (1/turno) y 3 próximas piezas.
- **Cronómetro (`elapsedMs`):**
  - Inicia en `00:00.00` al pulsar **Jugar** (`engine.start(..., { mode: 'sprint' })`).
  - Avanza únicamente mientras `status === 'playing'` (se congela automáticamente en Pausa, Ajustes o pérdida de foco `blur`/`visibilitychange`).
  - En el HUD (`stats-card`) se muestra la fila **Tiempo** (`#time-value`) y el contador de líneas muestra el objetivo (`0/40` hasta `40/40`).
  - En pantallas móviles (`<= 820px`), durante Sprint 40L se priorizan **Tiempo**, **Nivel** y **Líneas** (`0/40`) en la barra compacta superior para mantener intacto el presupuesto de `>= 80%` de altura para `#board-stage` sin desbordamientos en `360×640`.

### 2.3 Condición de Victoria y Fin de Partida
- **Victoria (`sprint_complete`):**
  - Al alcanzar `lines >= 40` (`SPRINT_TARGET_LINES`), la partida finaliza de inmediato sin generar una nueva pieza.
  - Se emiten los eventos `{ type: 'sprintComplete', mode: 'sprint', timeMs, lines, score, level }` y `{ type: 'gameOver', reason: 'sprint_complete', victory: true, mode: 'sprint', timeMs, score, level, lines }`.
  - Se reproduce una fanfarria de victoria (`playSfx('victory')`) y se dispara el aviso visual `¡40 LÍNEAS!`.
  - En `#overlay-gameover`:
    - Título `#gameover-title`: `¡SPRINT COMPLETADO!`.
    - Se muestra el **Tiempo final** (`#final-time-value`) y líneas (`40/40`).
    - Se evalúa récord de Sprint: si `bestTimeMs === null || timeMs < bestTimeMs`, se guarda el nuevo mejor tiempo y se muestra `#gameover-record-badge` (`¡NUEVO RÉCORD!`).
- **Derrota anticipada (`block_out` o `lock_out`):**
  - Si ocurre *Top-Out* antes de llegar a 40 líneas, `#gameover-title` muestra `FIN DE LA PARTIDA`, no se registra récord de tiempo Sprint y `#gameover-record-badge` permanece oculto.

---

## 3. Contratos Técnicos

### 3.1 `Tetris.Constants` (`js/constants.js`)
- `GAME_MODES`: `{ MARATHON: 'marathon', SPRINT: 'sprint' }`
- `SPRINT_TARGET_LINES = 40`
- `SPRINT_STORAGE_KEY = 'tetris_clasico_sprint_v1'`
- `DEFAULT_SPRINT_STATE`: `{ bestTimeMs: null, bestScore: 0, completedRuns: 0 }`
- `STORAGE_KEY` (`'tetris_clasico_v1'`) y `DEFAULT_STATE` se mantienen sin cambios para preservar compatibilidad retroactiva y contratos existentes.

### 3.2 `Tetris.Engine` (`js/engine.js`)
- `start(initialLevel = 1, startOptions = {})`:
  - `startOptions.mode`: `'marathon' | 'sprint'` (por defecto `'marathon'`).
  - `startOptions.targetLines`: opcional para pruebas o variantes; por defecto `SPRINT_TARGET_LINES` (`40`) en modo `'sprint'` y `null` en `'marathon'`.
- `step(dtMs)`:
  - Suma tiempo activo a `elapsedMs` mientras `status === 'playing'`, deteniéndose en el instante en que se completa el Sprint o termina la partida.
- `lockActivePiece(events)`:
  - En `'marathon'`: incrementa nivel cada `10` líneas.
  - En `'sprint'`: mantiene `level` constante; si `lines >= targetLines`, cierra la partida con `reason = 'sprint_complete'` sin spawnear otra pieza.
- `getSnapshot()`: incluye `mode`, `targetLines`, `elapsedMs` y `linesRemaining` (`Math.max(0, targetLines - lines)` en Sprint, `null` en Maratón).

### 3.3 `Tetris.Audio` (`js/audio.js`)
- `playSfx('victory')`: arpegio ascendente triunfal cuando `ev.type === 'sprintComplete'` o `ev.type === 'gameOver' && ev.victory === true`.
- `handleEvents(events)`: evita reproducir el sonido triste `gameOver` cuando `ev.victory === true`.

### 3.4 `Tetris.Renderer` (`js/renderer.js`)
- `triggerEffects(events)`: ante `ev.type === 'sprintComplete'`, agrega el callout `'¡40 LÍNEAS!'` en color neón `#4ade80` y genera partículas de celebración en las filas limpiadas.

### 3.5 `Tetris.Main` (`js/main.js`) y Persistencia
- `formatTimeMs(ms)`: formatea milisegundos no negativos como `MM:SS.cc` (`00:00.00`).
- `sanitizeSprintState(raw)`, `loadSprintState(storageObj)`, `saveSprintState(partialState, storageObj)`: persistencia segura en `tetris_clasico_sprint_v1` con fallback en memoria ante fallos o JSON corrupto, sin tocar `diana_sudoku_v1` ni `diana-sudoku-v1`.
- Al pulsar **Reiniciar** (`#btn-restart`) o **Jugar de nuevo** (`#btn-play-again`), se inicia una nueva partida en el **mismo modo activo** (`marathon` o `sprint`).

---

## 4. Plan de Pruebas y Criterios de Aceptación
1. **Pruebas unitarias (`tests/unit/`):**
   - `constants.test.js`: validar `GAME_MODES`, `SPRINT_TARGET_LINES === 40`, `SPRINT_STORAGE_KEY`, `DEFAULT_SPRINT_STATE` e inmutabilidad.
   - `engine.test.js`: iniciar Sprint, comprobar que `level` no sube tras 10+ líneas, acumulación de `elapsedMs` solo en `playing` (congelada en `paused`), finalización exacta al llegar a `40` líneas con `victory: true`, `reason: 'sprint_complete'` y `activePiece === null`.
   - `main_storage.test.js`: `formatTimeMs`, recuperación ante JSON corrupto y fallback en memoria de `loadSprintState`/`saveSprintState`.
   - `audio.test.js` y `renderer.test.js`: manejar evento `sprintComplete` y `playSfx('victory')` sin errores.
2. **Pruebas E2E (`tests/e2e/`):**
   - Mantener **66 / 66** pruebas existentes aprobadas (incluyendo presupuesto móvil `>= 80%`, `file://`, PWA offline y aislamiento *Diana Sudoku*).
   - Agregar pruebas E2E dedicadas para selección de modo Sprint 40L en `#overlay-start`, visualización de `0/40` y cronómetro en vivo, pausa congelando el reloj, layout móvil `360×640` en modo Sprint sin desbordamiento, y persistencia de récord de tiempo al completar o reiniciar.
