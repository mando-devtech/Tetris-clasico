'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Main = require('../../js/main.js');

describe('Tetris.Main Storage Persistence', () => {
  it('recovers cleanly from corrupt JSON and clamps out-of-range fields', () => {
    const mockStorage = {
      data: { [Main.STORAGE_KEY]: '{broken json' },
      getItem(k) { return this.data[k] || null; },
      setItem(k, v) { this.data[k] = v; }
    };

    const recovered = Main.loadState(mockStorage);
    assert.deepEqual(recovered, Main.DEFAULT_STATE);

    const saved = Main.saveState({
      bestScore: 1200,
      touchSensitivity: 99,
      startLevel: -5,
      musicEnabled: false
    }, mockStorage);

    assert.equal(saved.bestScore, 1200);
    assert.equal(saved.touchSensitivity, 10);
    assert.equal(saved.startLevel, 1);
    assert.equal(saved.musicEnabled, false);
    assert.equal(saved.sfxEnabled, true);
  });

  it('falls back to in-memory state when localStorage throws', () => {
    const throwingStorage = {
      getItem() { throw new Error('SecurityError'); },
      setItem() { throw new Error('QuotaExceededError'); }
    };

    const s1 = Main.saveState({ bestScore: 4500, touchSensitivity: 8 }, throwingStorage);
    assert.equal(s1.bestScore, 4500);
    assert.equal(s1.touchSensitivity, 8);

    const s2 = Main.loadState(throwingStorage);
    assert.equal(s2.bestScore, 4500);
    assert.equal(s2.touchSensitivity, 8);
  });

  it('formats Sprint times and persists Sprint records safely', () => {
    assert.equal(Main.formatTimeMs(0), '00:00.00');
    assert.equal(Main.formatTimeMs(-50), '00:00.00');
    assert.equal(Main.formatTimeMs(65432), '01:05.43');

    const mockStorage = {
      data: { [Main.SPRINT_STORAGE_KEY]: '{invalid' },
      getItem(k) { return this.data[k] || null; },
      setItem(k, v) { this.data[k] = v; }
    };

    const recovered = Main.loadSprintState(mockStorage);
    assert.deepEqual(recovered, Main.DEFAULT_SPRINT_STATE);

    const saved = Main.saveSprintState({
      bestTimeMs: 42150,
      bestScore: 18500,
      completedRuns: 3
    }, mockStorage);

    assert.equal(saved.bestTimeMs, 42150);
    assert.equal(saved.bestScore, 18500);
    assert.equal(saved.completedRuns, 3);
    assert.deepEqual(Main.loadSprintState(mockStorage), saved);
  });

  it('persists Ultra and Dig mode records safely with corrupt recovery', () => {
    const mockStorage = {
      data: { [Main.MODES_STORAGE_KEY]: '{broken' },
      getItem(k) { return this.data[k] || null; },
      setItem(k, v) { this.data[k] = v; }
    };

    const recovered = Main.loadModesState(mockStorage);
    assert.deepEqual(recovered, Main.DEFAULT_MODES_STATE);

    const saved = Main.saveModesState({
      ultra: { bestScore: 24500, bestLines: 38, completedRuns: 2 },
      dig: { bestTimeMs: 31200, bestScore: 8400, completedRuns: 1 }
    }, mockStorage);

    assert.equal(saved.ultra.bestScore, 24500);
    assert.equal(saved.ultra.bestLines, 38);
    assert.equal(saved.dig.bestTimeMs, 31200);
    assert.deepEqual(Main.loadModesState(mockStorage), saved);
  });
});
