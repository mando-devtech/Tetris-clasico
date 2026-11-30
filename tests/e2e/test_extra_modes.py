"""E2E tests for Ultra 2m, Zen, and Dig modes (F2.10): mode switching, countdown timer,
infinite Zen recovery, Dig garbage row rendering/counter, mobile 360x640 viewport budget,
and seeded record persistence with Diana Sudoku sibling isolation.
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
    is_element_visible,
    read_diana_sudoku_sibling,
    sample_board_grid_state,
    seed_diana_sudoku_sibling,
)

MODES_STORAGE_KEY = "tetris_clasico_modes_v1"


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


class TestExtraModes(TetrisE2EBaseCase):
    """Opaque-box E2E verification for Ultra 2m, Zen, and Dig modes."""

    def test_ultra_countdown_timer_and_pause_freeze(self) -> None:
        page = self.open_desktop_page(self.server.base_url, rng_seed=11)
        _wait_raf(page, 2)

        page.locator("#btn-mode-ultra").click()
        _wait_raf(page, 1)
        self.assertIn("2 minutos", page.locator("#start-subtitle").inner_text().lower())
        self.assertTrue(is_element_visible(page, "#time-row"))
        self.assertEqual(page.locator("#time-value").inner_text().strip(), "02:00.00")

        page.locator(SELECTORS["btn_play"]).click()
        _wait_raf(page, 2)
        self.assertFalse(is_element_visible(page, SELECTORS["overlay_start"]))

        t0 = _parse_time_cs(page.locator("#time-value").inner_text())
        page.wait_for_timeout(450)
        _wait_raf(page, 2)
        t1 = _parse_time_cs(page.locator("#time-value").inner_text())
        self.assertLess(t1, t0, "Ultra countdown timer must decrease during active play.")

        page.keyboard.press("KeyP")
        _wait_raf(page, 1)
        t_paused_0 = _parse_time_cs(page.locator("#time-value").inner_text())
        page.wait_for_timeout(400)
        t_paused_1 = _parse_time_cs(page.locator("#time-value").inner_text())
        self.assertEqual(t_paused_1, t_paused_0, "Ultra countdown must freeze while paused.")
        self.assertPageClean(page)

    def test_zen_mode_infinite_no_gameover_and_return_to_menu(self) -> None:
        page = self.open_desktop_page(self.server.base_url, rng_seed=29)
        _wait_raf(page, 2)

        page.locator("#btn-mode-zen").click()
        _wait_raf(page, 1)
        self.assertIn("zen", page.locator("#start-subtitle").inner_text().lower())
        self.assertFalse(is_element_visible(page, "#time-row"))

        page.locator(SELECTORS["btn_play"]).click()
        _wait_raf(page, 2)

        # Hard-drop 45 times in Zen mode — must NEVER show #overlay-gameover
        for _ in range(45):
            page.keyboard.press("Space")
            page.wait_for_timeout(12)
        _wait_raf(page, 2)

        self.assertFalse(is_element_visible(page, SELECTORS["overlay_gameover"]))
        self.assertGreater(get_hud_stats(page)["score"], 0)

        # Return via Pause -> Menú principal
        page.locator(SELECTORS["btn_pause"]).click()
        _wait_raf(page, 1)
        page.locator("#btn-pause-menu").click()
        _wait_raf(page, 1)
        self.assertTrue(is_element_visible(page, SELECTORS["overlay_start"], require_interactive=True))
        self.assertPageClean(page)

    def test_dig_mode_garbage_rows_timer_and_diana_isolation(self) -> None:
        context = self.new_context()
        diana_payload = {"bestSeconds": 75, "completed": 5}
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

        page.locator("#btn-mode-dig").click()
        _wait_raf(page, 1)
        self.assertIn("basura", page.locator("#start-subtitle").inner_text().lower())
        self.assertTrue(is_element_visible(page, "#garbage-row"))
        self.assertTrue(is_element_visible(page, "#time-row"))
        self.assertEqual(page.locator("#garbage-value").inner_text().strip(), "10")

        page.locator(SELECTORS["btn_play"]).click()
        _wait_raf(page, 2)

        # Bottom 10 visible rows (rows 10..19) must contain rendered garbage cells
        grid = sample_board_grid_state(page)["grid"]
        for r in range(10, 20):
            occupied_in_row = sum(1 for cell in grid[r] if cell is not None)
            self.assertEqual(
                occupied_in_row,
                9,
                f"Expected 9 garbage blocks + 1 hole on Dig row {r}, got {occupied_in_row}.",
            )

        page.wait_for_timeout(350)
        _wait_raf(page, 2)
        self.assertGreater(_parse_time_cs(page.locator("#time-value").inner_text()), 10)

        sib = read_diana_sudoku_sibling(page)
        self.assertEqual(sib["storageJson"], diana_payload)
        self.assertPageClean(page)

    def test_mobile_360x640_viewport_budget_across_ultra_zen_dig(self) -> None:
        for mode_btn in ("#btn-mode-ultra", "#btn-mode-zen", "#btn-mode-dig"):
            with self.subTest(mode=mode_btn):
                page = self.open_mobile_page(
                    self.server.base_url,
                    viewport=(360, 640),
                    device_scale_factor=2.0,
                    rng_seed=77,
                )
                _wait_raf(page, 2)
                m_start = get_layout_metrics(page)
                self.assertTrue(m_start["noHorizontalOverflow"])
                self.assertTrue(m_start["noVerticalOverflow"])

                page.locator(mode_btn).click()
                page.locator(SELECTORS["btn_play"]).click()
                _wait_raf(page, 2)

                m = get_layout_metrics(page)
                self.assertGreaterEqual(m["stageHeightRatio"], 0.80)
                self.assertTrue(m["noHorizontalOverflow"])
                self.assertTrue(m["noVerticalOverflow"])
                self.assertPageClean(page)

    def test_seeded_ultra_and_dig_records_and_corrupt_recovery(self) -> None:
        seeded_page = self.open_desktop_page(
            self.server.base_url,
            storage_seed={
                "ultra": {"bestScore": 19400, "bestLines": 32, "completedRuns": 2},
                "dig": {"bestTimeMs": 31250, "bestScore": 8500, "completedRuns": 1},
            },
            storage_seed_key=MODES_STORAGE_KEY,
        )
        _wait_raf(seeded_page, 2)
        self.assertEqual(seeded_page.locator("#best-ultra-score-value").inner_text().strip(), "19400")
        self.assertEqual(seeded_page.locator("#best-dig-time-value").inner_text().strip(), "00:31.25")
        self.assertPageClean(seeded_page)

        corrupt_page = self.open_desktop_page(
            self.server.base_url,
            corrupt_storage=json.dumps({"ultra": "bad", "dig": {"bestTimeMs": -5}}),
            storage_seed_key=MODES_STORAGE_KEY,
        )
        _wait_raf(corrupt_page, 2)
        self.assertEqual(corrupt_page.locator("#best-ultra-score-value").inner_text().strip(), "0")
        self.assertEqual(corrupt_page.locator("#best-dig-time-value").inner_text().strip(), "--:--.--")
        self.assertPageClean(corrupt_page)


if __name__ == "__main__":
    unittest.main()
