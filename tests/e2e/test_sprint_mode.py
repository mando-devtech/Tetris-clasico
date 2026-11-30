"""E2E tests for Sprint 40 Lines mode (F2.9): UI mode switch, timer freeze on pause,
mobile 360x640 viewport budget, early top-out vs seeded best-time persistence, and
Diana Sudoku sibling isolation.
"""

from __future__ import annotations

import json
import re
import unittest

from tests.e2e.harness import (
    DIANA_CACHE_NAME,
    DIANA_STORAGE_KEY,
    SELECTORS,
    TetrisE2EBaseCase,
    get_hud_stats,
    get_layout_metrics,
    get_storage_data,
    is_element_visible,
    read_diana_sudoku_sibling,
    seed_diana_sudoku_sibling,
)

SPRINT_STORAGE_KEY = "tetris_clasico_sprint_v1"

SPRINT_SELECTORS = {
    "btn_mode_marathon": "#btn-mode-marathon",
    "btn_mode_sprint": "#btn-mode-sprint",
    "start_subtitle": "#start-subtitle",
    "picker_level_label": "#picker-level-label",
    "lines_target_suffix": "#lines-target-suffix",
    "time_row": "#time-row",
    "time_value": "#time-value",
    "best_sprint_time_value": "#best-sprint-time-value",
    "gameover_title": "#gameover-title",
    "final_time_item": "#final-time-item",
    "final_time_value": "#final-time-value",
    "final_lines_target": "#final-lines-target",
}


def _wait_raf(page, frames: int = 2) -> None:
    page.evaluate(
        """(count) => new Promise((resolve) => {
          let left = count;
          function step() {
            left -= 1;
            if (left <= 0) {
              resolve();
            } else {
              requestAnimationFrame(step);
            }
          }
          requestAnimationFrame(step);
        })""",
        frames,
    )


def _parse_time_cs(text: str) -> int:
    match = re.match(r"^\s*(\d+):(\d{2})\.(\d{2})\s*$", text or "")
    if not match:
        raise AssertionError(f"Expected MM:SS.cc timer text, got {text!r}")
    mins, secs, cs = int(match.group(1)), int(match.group(2)), int(match.group(3))
    return (mins * 60 + secs) * 100 + cs


class TestSprint40Mode(TetrisE2EBaseCase):
    """Opaque-box E2E verification for Sprint 40 Lines mode."""

    def test_sprint_mode_toggle_timer_pause_and_restart(self) -> None:
        page = self.open_desktop_page(self.server.base_url, rng_seed=21)
        _wait_raf(page, 2)
        self.assertPageClean(page)

        self.assertEqual(
            page.locator(SPRINT_SELECTORS["best_sprint_time_value"]).inner_text().strip(),
            "--:--.--",
        )
        self.assertFalse(is_element_visible(page, SPRINT_SELECTORS["time_row"]))
        self.assertFalse(is_element_visible(page, SPRINT_SELECTORS["lines_target_suffix"]))

        # Switch to Sprint 40L
        page.locator(SPRINT_SELECTORS["btn_mode_sprint"]).click()
        _wait_raf(page, 1)
        self.assertIn("40", page.locator(SPRINT_SELECTORS["start_subtitle"]).inner_text())
        self.assertIn("velocidad fija", page.locator(SPRINT_SELECTORS["picker_level_label"]).inner_text().lower())

        # Start Sprint run
        page.locator(SELECTORS["btn_play"]).click()
        _wait_raf(page, 2)
        self.assertFalse(is_element_visible(page, SELECTORS["overlay_start"]))
        self.assertTrue(is_element_visible(page, SPRINT_SELECTORS["time_row"]))
        self.assertTrue(is_element_visible(page, SPRINT_SELECTORS["lines_target_suffix"]))
        self.assertEqual(page.locator(SPRINT_SELECTORS["lines_target_suffix"]).inner_text().strip(), "/40")
        self.assertEqual(get_hud_stats(page)["lines"], 0)

        page.wait_for_timeout(450)
        _wait_raf(page, 2)
        t_running = _parse_time_cs(page.locator(SPRINT_SELECTORS["time_value"]).inner_text())
        self.assertGreater(t_running, 20, "Sprint timer must advance during active play.")

        # Pause freezes timer
        page.keyboard.press("KeyP")
        _wait_raf(page, 2)
        self.assertTrue(is_element_visible(page, SELECTORS["overlay_pause"], require_interactive=True))
        t_paused_start = _parse_time_cs(page.locator(SPRINT_SELECTORS["time_value"]).inner_text())
        page.wait_for_timeout(450)
        t_paused_end = _parse_time_cs(page.locator(SPRINT_SELECTORS["time_value"]).inner_text())
        self.assertEqual(t_paused_end, t_paused_start, "Sprint timer must freeze while paused.")

        # Restart keeps Sprint mode active and resets lines/timer
        page.locator(SELECTORS["btn_restart"]).click()
        _wait_raf(page, 2)
        self.assertFalse(is_element_visible(page, SELECTORS["overlay_pause"]))
        self.assertTrue(is_element_visible(page, SPRINT_SELECTORS["time_row"]))
        self.assertTrue(is_element_visible(page, SPRINT_SELECTORS["lines_target_suffix"]))
        self.assertEqual(get_hud_stats(page)["lines"], 0)
        self.assertPageClean(page)

    def test_sprint_mode_mobile_360x640_viewport_budget(self) -> None:
        page = self.open_mobile_page(
            self.server.base_url,
            viewport=(360, 640),
            device_scale_factor=2.0,
            rng_seed=33,
        )
        _wait_raf(page, 2)

        page.locator(SPRINT_SELECTORS["btn_mode_sprint"]).click()
        page.locator(SELECTORS["btn_play"]).click()
        _wait_raf(page, 2)

        self.assertTrue(is_element_visible(page, SPRINT_SELECTORS["time_row"]))
        self.assertTrue(is_element_visible(page, SPRINT_SELECTORS["lines_target_suffix"]))

        metrics = get_layout_metrics(page)
        self.assertGreaterEqual(metrics["stageHeightRatio"], 0.80)
        self.assertTrue(metrics["noHorizontalOverflow"])
        self.assertTrue(metrics["noVerticalOverflow"])
        self.assertPageClean(page)

    def test_sprint_mode_early_topout_and_diana_sibling_isolation(self) -> None:
        context = self.new_context()
        diana_payload = {"bestSeconds": 95, "completed": 7}
        seed_diana_sudoku_sibling(
            context,
            self.server.origin,
            diana_key=DIANA_STORAGE_KEY,
            diana_payload=diana_payload,
            diana_cache_name=DIANA_CACHE_NAME,
        )

        page = context.new_page()
        self.attach_diagnostics(page)
        page.goto(self.server.base_url, wait_until="load")
        _wait_raf(page, 2)

        page.locator(SPRINT_SELECTORS["btn_mode_sprint"]).click()
        page.locator(SELECTORS["btn_play"]).click()
        _wait_raf(page, 2)

        for _ in range(45):
            if is_element_visible(page, SELECTORS["overlay_gameover"]):
                break
            page.keyboard.press("Space")
            page.wait_for_timeout(15)

        self.assertTrue(is_element_visible(page, SELECTORS["overlay_gameover"], require_interactive=True))
        self.assertEqual(
            page.locator(SPRINT_SELECTORS["gameover_title"]).inner_text().strip().upper(),
            "FIN DE LA PARTIDA",
        )
        self.assertFalse(is_element_visible(page, SELECTORS["gameover_record_badge"]))
        self.assertTrue(is_element_visible(page, SPRINT_SELECTORS["final_time_item"]))
        self.assertTrue(is_element_visible(page, SPRINT_SELECTORS["final_lines_target"]))

        sprint_store = get_storage_data(page, key=SPRINT_STORAGE_KEY)
        self.assertTrue(sprint_store is None or sprint_store.get("bestTimeMs") is None)
        sib = read_diana_sudoku_sibling(page)
        self.assertEqual(sib["storageJson"], diana_payload)
        self.assertPageClean(page)

    def test_sprint_mode_seeded_record_display_and_corrupt_recovery(self) -> None:
        seeded_page = self.open_desktop_page(
            self.server.base_url,
            storage_seed={"bestTimeMs": 42150, "bestScore": 15000, "completedRuns": 1},
            storage_seed_key=SPRINT_STORAGE_KEY,
        )
        _wait_raf(seeded_page, 2)
        self.assertEqual(
            seeded_page.locator(SPRINT_SELECTORS["best_sprint_time_value"]).inner_text().strip(),
            "00:42.15",
        )
        self.assertPageClean(seeded_page)

        corrupt_page = self.open_desktop_page(
            self.server.base_url,
            corrupt_storage=json.dumps({"bestTimeMs": -99, "completedRuns": "oops"}),
            storage_seed_key=SPRINT_STORAGE_KEY,
        )
        _wait_raf(corrupt_page, 2)
        self.assertEqual(
            corrupt_page.locator(SPRINT_SELECTORS["best_sprint_time_value"]).inner_text().strip(),
            "--:--.--",
        )
        self.assertPageClean(corrupt_page)

    def test_navigation_pause_contextual_and_return_to_main_menu(self) -> None:
        page = self.open_desktop_page(self.server.base_url, rng_seed=44)
        _wait_raf(page, 2)

        # In Start menu, #btn-pause must be disabled
        self.assertTrue(page.locator(SELECTORS["btn_pause"]).is_disabled())

        # Start Sprint 40L -> #btn-pause becomes enabled
        page.locator(SPRINT_SELECTORS["btn_mode_sprint"]).click()
        page.locator(SELECTORS["btn_play"]).click()
        _wait_raf(page, 2)
        self.assertFalse(page.locator(SELECTORS["btn_pause"]).is_disabled())

        # Pause -> Menú principal (#btn-pause-menu) returns to Start menu and disables #btn-pause
        page.locator(SELECTORS["btn_pause"]).click()
        _wait_raf(page, 1)
        self.assertTrue(is_element_visible(page, SELECTORS["overlay_pause"], require_interactive=True))
        page.locator("#btn-pause-menu").click()
        _wait_raf(page, 2)
        self.assertTrue(is_element_visible(page, SELECTORS["overlay_start"], require_interactive=True))
        self.assertFalse(is_element_visible(page, SELECTORS["overlay_pause"]))
        self.assertTrue(page.locator(SELECTORS["btn_pause"]).is_disabled())

        # Switch back to Marathon from Start menu, start, top-out -> Menú principal (#btn-gameover-menu)
        page.locator(SPRINT_SELECTORS["btn_mode_marathon"]).click()
        page.locator(SELECTORS["btn_play"]).click()
        _wait_raf(page, 2)
        self.assertFalse(is_element_visible(page, SPRINT_SELECTORS["time_row"]))
        for _ in range(45):
            if is_element_visible(page, SELECTORS["overlay_gameover"]):
                break
            page.keyboard.press("Space")
            page.wait_for_timeout(15)
        self.assertTrue(is_element_visible(page, SELECTORS["overlay_gameover"], require_interactive=True))
        self.assertTrue(page.locator(SELECTORS["btn_pause"]).is_disabled())

        page.locator("#btn-gameover-menu").click()
        _wait_raf(page, 2)
        self.assertTrue(is_element_visible(page, SELECTORS["overlay_start"], require_interactive=True))
        self.assertFalse(is_element_visible(page, SELECTORS["overlay_gameover"]))
        self.assertPageClean(page)


if __name__ == "__main__":
    unittest.main()
