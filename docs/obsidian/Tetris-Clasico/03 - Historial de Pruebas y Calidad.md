---
title: "Historial de Pruebas y Calidad"
tags:
  - proyecto/tetris-clasico
  - testing
  - qa
updated: 2026-11-25
---

# 03 — Historial de Pruebas y Calidad

Volver a [[00 - Tetris Clásico (Brain Maestro)]].

## 1. Pruebas Unitarias (Node.js `node --test`)
Comando: `node --test tests/unit/*.test.js`

- **Resultado:** **49 / 49 aprobadas (13 suites, 0 fallos)**
  - `constants.test.js` (28 tests): inmutabilidad, dimensiones `10×24`, rotaciones SRS, simetría de *wall-kicks*, curvas de gravedad/soft drop, `GAME_MODES` (`5` modos), `ULTRA_DURATION_MS`, `DIG_GARBAGE_ROWS`, `manifest.webmanifest`, `service-worker.js`, íconos PNG/SVG y `.nojekyll`/`.gitignore`.
  - `engine.test.js` (11 tests): Maratón, *7-bag*, *Hold*, *wall-kicks*, *Lock Delay*, gravedad >1G, pausa/reinicio, **Sprint 40L**, **Ultra 2m**, **Modo Zen** infinito y **Dig / Excavación**.
  - `input.test.js` (3 tests): monotonicidad de umbrales táctiles `1..10`, *deadzone* analógica y temporización DAS/ARR + prioridad SOCD.
  - `main_storage.test.js` (4 tests): recuperación ante JSON corrupto, clamping de rangos, fallback en memoria, `formatTimeMs`, `tetris_clasico_sprint_v1` y `tetris_clasico_modes_v1` (Ultra/Dig).
  - `audio.test.js` (2 tests): validación de los 24 compases / 96 tiempos de *Korobeiniki* a 144 BPM y operación segura sin `AudioContext`.
  - `renderer.test.js` (1 test): redimensionado entero de celdas, renderizado completo y ciclo de efectos/partículas.

---

## 2. Pruebas E2E en Navegador (Playwright + Chromium)
Comando: `python3 -m unittest discover -s tests/e2e -v`

### Correcciones clave aplicadas durante la fase E2E
1. **Respuesta inmediata de teclado (`js/input.js`):** emitir el primer paso lateral en `keydown` (`kbDas.update(0)`) para que pulsaciones rápidas no esperen al siguiente frame `requestAnimationFrame`.
2. **Guardia de teclas modificadoras (`js/input.js`):** ignorar `Ctrl`/`Meta`/`Alt` para no activar controles del juego con atajos del sistema.
3. **Calibración de *flick* táctil (`js/input.js`):** ajuste de `flickMinDistPx`, `flickMinVelPxPerMs` (`0.42` a `0.28`) y ventana (`260 ms`) para lograr 100% de discriminación entre *Soft Drop* lento y *Hard Drop* rápido en sensibilidades `1..10`.
4. **Overlay de Pausa detrás de Ajustes (`js/main.js`):** mantener `#overlay-pause` visible detrás de `#modal-settings` cuando se abre desde pausa.
5. **Texto completo del badge Xbox (`js/main.js`):** mostrar `'Control Xbox conectado'` / `'Control conectado'` en `#gamepad-badge`.

### Resumen de resultados E2E tras verificación local en Windows (**76 pruebas**)
| Área | Cobertura | Resultado |
| :--- | :--- | :--- |
| **Área A** (`test_area_a_runtime_pwa.py`) | `file://`, HTTP root, subruta GitHub Pages, offline SW, aislamiento *Diana Sudoku*, resiliencia `localStorage` | **10 / 10** |
| **Área B** (`test_area_b_gameplay.py`) | *7-Bag*, SRS *wall-kicks*, *Lock Delay* 15 resets, gravedad L1 vs L15, Hold, Soft/Hard drop, líneas, Top-Out | **12 / 12** |
| **Área C** (`test_area_c_keyboard.py`) | Flechas, DAS/ARR, SOCD, `Z`/`X`/`↑`/`Espacio`/`C`/`Shift`/`P`/`Esc`, auto-pausa `blur`/`visibilitychange` | **10 / 10** |
| **Área D** (`test_area_d_mobile_touch.py`) | Viewports móviles (`>=80%` alto tablero), tap, arrastre lateral, soft drop vs flick, hold swipe, slider `1–10`, multitouch, `pointercancel` | **12 / 12** |
| **Área E** (`test_area_e_gamepad.py`) | Detección Xbox, stick `deadzone 0.30`, `D-Pad`, botones `A/B/X/LB/RB/Start`, desconexión segura | **11 / 11** |
| **Área F** (`test_area_f_visual_audio_es.py`) | Audio Web Audio sin red, HiDPI `dpr<=2`, UI 100% español, récords, modales | **11 / 11** |
| **Sprint 40L y Navegación** (`test_sprint_mode.py`) | Selector de modo, cronómetro activo/pausa, móvil `360×640 >=80%`, récord tiempo, pausa contextual y retorno a menú principal | **5 / 5** |
| **Ultra 2m, Zen y Dig** (`test_extra_modes.py`) | Cuenta regresiva Ultra, Zen infinito sin derrota, Dig 10 filas de basura, móvil `360×640 >=80%`, récords y aislamiento *Diana Sudoku* | **5 / 5** |

> [!note] Notas de mantenimiento y verificación
> - Tras incorporar **Ultra 2m**, **Modo Zen** y **Dig / Excavación** (`test_extra_modes.py`), pasaron **49 / 49 pruebas unitarias** y **75 / 76** en la corrida global E2E (con **10 / 10 OK** al re-ejecutar `test_area_a_runtime_pwa.py` sobre el único caso de timing del SW).
> - El bundle único `index_unico.html` fue verificado aparte en Playwright bajo `file://` con **0 errores de consola**, **0 errores de página** y flujo completo de partida + modal de Ajustes funcional.

Ver estado de despliegue en [[04 - Despliegue, GitHub Pages y Pendientes]].
