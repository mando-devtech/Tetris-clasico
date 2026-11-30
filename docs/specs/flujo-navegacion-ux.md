---
title: "Flujo de Navegación y Arquitectura UX — Tetris Clásico"
status: aprobado
updated: 2026-11-30
---

# Flujo de Navegación y Patrón UX Estándar

## 1. Patrón de Industria Aplicado
Para juegos arcade/puzzle modernos (*Tetris Effect*, *Puyo Puyo Tetris*, *TETR.IO*), la navegación sigue una **máquina de estados finita de 4 pantallas + pila modal (`origin-preserving`)**:

```mermaid
stateDiagram-v2
    [*] --> MenuPrincipal: Inicio de app (#overlay-start)
    MenuPrincipal --> EnPartida: Jugar (#btn-play)
    EnPartida --> Pausa: Pausa (#btn-pause / P / Esc / Start / blur)
    Pausa --> EnPartida: Continuar (#btn-resume / P / Esc / Start)
    Pausa --> EnPartida: Reiniciar (#btn-restart)
    Pausa --> MenuPrincipal: Menú principal (#btn-pause-menu)
    EnPartida --> FinDePartida: Top-Out o 40 líneas (#overlay-gameover)
    FinDePartida --> EnPartida: Jugar de nuevo (#btn-play-again)
    FinDePartida --> MenuPrincipal: Menú principal (#btn-gameover-menu)

    MenuPrincipal --> Ajustes: #btn-start-settings / #btn-settings
    EnPartida --> Ajustes: #btn-settings (auto-pausa previa)
    Pausa --> Ajustes: #btn-pause-settings / #btn-settings
    FinDePartida --> Ajustes: #btn-gameover-settings / #btn-settings
    Ajustes --> Pausa: Cerrar (si venía de Pausa o EnPartida)
    Ajustes --> MenuPrincipal: Cerrar (si venía de MenuPrincipal)
    Ajustes --> FinDePartida: Cerrar (si venía de FinDePartida)
```

---

## 2. Reglas de Interacción por Superficie

### 2.1 Barra Superior Persistente (`top-bar`)
- **Música (`#btn-music`), Efectos (`#btn-sfx`) y Ajustes (`#btn-settings`):** disponibles en todo momento sin importar la pantalla actual.
- **Pausa (`#btn-pause`):** control contextual exclusivo de partida activa (`playing` / `paused`).
  - En `menu` (`#overlay-start`) y `gameover` (`#overlay-gameover`), el botón permanece deshabilitado (`disabled`, `aria-disabled="true"`) para evitar pulsaciones sin efecto.
  - En `playing`, pausa la partida (`#overlay-pause`); en `paused`, reanuda la partida.

### 2.2 Jerarquía de Acciones en cada Pantalla
1. **Menú Principal (`#overlay-start`):**
   - Selector de modo (`Maratón` / `Sprint 40L`).
   - Selector de nivel inicial o velocidad fija (`1–15`).
   - **Jugar** (`#btn-play`, acción primaria).
   - **Ajustes y controles** (`#btn-start-settings`, acceso directo a configuración y guía de teclado/táctil/Xbox).
2. **Menú de Pausa (`#overlay-pause`):**
   - **Continuar** (`#btn-resume`, acción primaria).
   - **Reiniciar** (`#btn-restart`, reinicia al instante el mismo modo y velocidad actual).
   - **Ajustes** (`#btn-pause-settings`, abre configuración y al cerrar regresa a Pausa).
   - **Menú principal** (`#btn-pause-menu`, termina la sesión actual y vuelve a `#overlay-start` para cambiar de modo o nivel).
3. **Fin de Partida / Sprint Completado (`#overlay-gameover`):**
   - Resumen de estadísticas y badge de récord.
   - **Jugar de nuevo** (`#btn-play-again`, acción primaria en el mismo modo).
   - **Ajustes** (`#btn-gameover-settings`).
   - **Menú principal** (`#btn-gameover-menu`, regresa a `#overlay-start` para elegir otro modo o velocidad).

### 2.3 Comportamiento de Velocidad por Modo
- **Modo Maratón:** Progresivo. Comienza en el nivel elegido (`1–15`) y **aumenta automáticamente de nivel y velocidad cada 10 líneas**.
- **Modo Sprint 40 Líneas:** Velocidad fija. Comienza y **se mantiene en el nivel/velocidad seleccionada (`1–15`) durante las 40 líneas**, siguiendo el estándar competitivo para que los tiempos sean comparables de forma justa.
