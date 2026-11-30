'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Constants = require('../../js/constants.js');
const Engine = require('../../js/engine.js');

function makeLcg(seed) {
  let state = seed >>> 0;
  return function () {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe('Tetris.Engine', () => {
  it('initializes in menu state and starts clean Marathon at requested level', () => {
    const engine = Engine.createEngine({ rng: makeLcg(42) });
    assert.equal(engine.getSnapshot().status, 'menu');

    const res = engine.start(7);
    assert.ok(Array.isArray(res.events));
    const snap = engine.getSnapshot();
    assert.equal(snap.status, 'playing');
    assert.equal(snap.level, 7);
    assert.equal(snap.startLevel, 7);
    assert.equal(snap.score, 0);
    assert.equal(snap.lines, 0);
    assert.equal(snap.nextQueue.length, 3);
    assert.equal(snap.holdPiece, null);
    assert.equal(snap.canHold, true);
    assert.ok(snap.activePiece !== null);
    assert.equal(snap.board.length, Constants.TOTAL_ROWS);
    assert.equal(snap.board[0].length, Constants.COLS);
  });

  it('produces valid 7-bag permutations without duplicates per bag', () => {
    const engine = Engine.createEngine({ rng: makeLcg(123) });
    engine.start(1);
    const seen = [];
    for (let i = 0; i < 14; i++) {
      assert.equal(engine.getSnapshot().status, 'playing');
      seen.push(engine.getSnapshot().activePiece.type);
      const colShift = (i % 3) - 1;
      if (colShift < 0) {
        engine.moveLeft();
        engine.moveLeft();
        engine.moveLeft();
      } else if (colShift > 0) {
        engine.moveRight();
        engine.moveRight();
        engine.moveRight();
      }
      engine.hardDrop();
    }
    const bag1 = seen.slice(0, 7).sort();
    const bag2 = seen.slice(7, 14).sort();
    const expected = Constants.PIECE_TYPES.slice().sort();
    assert.deepEqual(bag1, expected);
    assert.deepEqual(bag2, expected);
  });

  it('handles Hold swap once per turn and resets rotation & spawn position', () => {
    const engine = Engine.createEngine({ rng: makeLcg(7) });
    engine.start(1);
    const first = engine.getSnapshot().activePiece.type;
    const second = engine.getSnapshot().nextQueue[0];

    const h1 = engine.hold();
    assert.equal(h1.changed, true);
    assert.equal(engine.getSnapshot().holdPiece, first);
    assert.equal(engine.getSnapshot().activePiece.type, second);
    assert.equal(engine.getSnapshot().canHold, false);

    // Second hold on same turn is rejected
    const h2 = engine.hold();
    assert.equal(h2.changed, false);

    // After hardDrop, canHold resets
    engine.hardDrop();
    assert.equal(engine.getSnapshot().canHold, true);
    const h3 = engine.hold();
    assert.equal(h3.changed, true);
    assert.equal(engine.getSnapshot().activePiece.type, first);
  });

  it('performs SRS wall-kicks near left/right walls and treats O as invariant', () => {
    // Use fixed rng where first piece is T or I or O
    const engine = Engine.createEngine({ rng: makeLcg(1) });
    engine.start(1);

    // Move all the way left and test rotation doesn't crash and stays in bounds
    for (let i = 0; i < 10; i++) engine.moveLeft();
    const before = engine.getSnapshot().activePiece;
    const rotRes = engine.rotateCW();
    const after = engine.getSnapshot().activePiece;
    if (before.type === 'O') {
      assert.equal(rotRes.changed, false);
    } else {
      assert.equal(rotRes.changed, true);
      assert.ok(after.col >= 0);
    }
  });

  it('enforces Extended Placement lock delay (500ms) and 15-reset cap', () => {
    const engine = Engine.createEngine({ rng: makeLcg(99) });
    engine.start(1);

    // Drop to floor using softDropStep until grounded
    for (let i = 0; i < 25; i++) {
      engine.softDropStep();
    }
    assert.equal(engine.getSnapshot().isGrounded, true);

    // Advance 400ms (not locked yet)
    engine.step(400);
    assert.equal(engine.getSnapshot().isGrounded, true);
    assert.equal(engine.getSnapshot().lockTimerMs, 400);

    // Move resets lock timer up to 15 times
    for (let m = 0; m < 15; m++) {
      const res = (m % 2 === 0) ? engine.moveLeft() : engine.moveRight();
      assert.equal(res.changed, true);
      assert.equal(engine.getSnapshot().lockTimerMs, 0);
    }
    assert.equal(engine.getSnapshot().lockMovesRemaining, 0);

    // Advance 450ms, move 16th time -> does NOT reset lockTimerMs
    engine.step(450);
    const res16 = engine.moveLeft();
    assert.equal(res16.changed, true);
    assert.equal(engine.getSnapshot().lockTimerMs, 450);

    // Advance 60ms -> locks!
    const lockStep = engine.step(60);
    assert.ok(lockStep.events.some(e => e.type === 'lock'));
  });

  it('handles >1G multi-row gravity in a single step', () => {
    const engine = Engine.createEngine({ rng: makeLcg(5) });
    engine.start(15); // Level 15 gravity is very fast (~9.6ms/row)
    const startRow = engine.getSnapshot().activePiece.row;
    engine.step(50);
    const afterSnap = engine.getSnapshot();
    assert.ok(afterSnap.activePiece.row > startRow + 1 || afterSnap.isGrounded);
  });

  it('pauses, resumes, and resets cleanly', () => {
    const engine = Engine.createEngine({ rng: makeLcg(11) });
    engine.start(3);
    assert.equal(engine.togglePause(), 'paused');
    assert.equal(engine.moveLeft().changed, false);
    assert.equal(engine.togglePause(), 'playing');
    assert.equal(engine.moveLeft().changed, true);
    engine.reset();
    assert.equal(engine.getSnapshot().status, 'menu');
    assert.equal(engine.getSnapshot().score, 0);
  });

  it('runs Sprint 40L mode with fixed level, active-only timer, and completes on target lines', () => {
    const engine = Engine.createEngine({ rng: makeLcg(77) });
    engine.start(4, { mode: 'sprint', targetLines: 40 });
    let snap = engine.getSnapshot();
    assert.equal(snap.mode, 'sprint');
    assert.equal(snap.targetLines, 40);
    assert.equal(snap.linesRemaining, 40);
    assert.equal(snap.elapsedMs, 0);
    assert.equal(snap.level, 4);

    // Timer advances only when playing (frozen while paused)
    engine.step(250);
    assert.equal(engine.getSnapshot().elapsedMs, 250);
    engine.pause();
    engine.step(500);
    assert.equal(engine.getSnapshot().elapsedMs, 250);
    engine.resume();
    engine.step(125);
    assert.equal(engine.getSnapshot().elapsedMs, 375);

    // Verify fixed level and exact completion at targetLines
    const customRng = () => 0.99; // Fisher-Yates with j = i preserves [I, O, T, S, Z, J, L]
    const sprint1 = Engine.createEngine({ rng: customRng });
    sprint1.start(5, { mode: 'sprint', targetLines: 1 });
    sprint1.step(400);
    // 1) I at cols 0..3
    for (let i = 0; i < 4; i++) sprint1.moveLeft();
    sprint1.hardDrop();
    // 2) O at cols 4..5
    sprint1.hardDrop();
    // 3) T at cols 6..8
    for (let i = 0; i < 3; i++) sprint1.moveRight();
    sprint1.hardDrop();
    // 4) S, 5) Z, 6) J, 7) L -> stack on cols 0..6 (leaving col 9 empty)
    for (let k = 0; k < 4; k++) {
      for (let m = 0; m < 4; m++) sprint1.moveLeft();
      sprint1.hardDrop();
    }
    // 8) Next bag starts with I! Rotate CW and move right to col 9 to clear row 23
    assert.equal(sprint1.getSnapshot().activePiece.type, 'I');
    sprint1.rotateCW();
    for (let m = 0; m < 6; m++) sprint1.moveRight();
    const finishRes = sprint1.hardDrop();

    assert.ok(finishRes.events.some(e => e.type === 'sprintComplete'));
    const goEv = finishRes.events.find(e => e.type === 'gameOver');
    assert.ok(goEv);
    assert.equal(goEv.reason, 'sprint_complete');
    assert.equal(goEv.victory, true);
    assert.equal(goEv.mode, 'sprint');
    assert.equal(goEv.timeMs, 400);
    assert.equal(goEv.level, 5);

    snap = sprint1.getSnapshot();
    assert.equal(snap.status, 'gameover');
    assert.equal(snap.gameOverReason, 'sprint_complete');
    assert.equal(snap.activePiece, null);
    assert.equal(snap.linesRemaining, 0);
    assert.equal(snap.level, 5);
  });

  it('runs Ultra 2-minute countdown mode and ends cleanly on timeout', () => {
    const engine = Engine.createEngine({ rng: makeLcg(19) });
    engine.start(3, { mode: 'ultra', durationMs: 2000 });
    let snap = engine.getSnapshot();
    assert.equal(snap.mode, 'ultra');
    assert.equal(snap.timeRemainingMs, 2000);
    assert.equal(snap.level, 3);

    engine.step(750);
    assert.equal(engine.getSnapshot().timeRemainingMs, 1250);
    engine.pause();
    engine.step(1000);
    assert.equal(engine.getSnapshot().timeRemainingMs, 1250);
    engine.resume();

    // Overshoot past remaining 1250ms -> stops exactly at 2000ms with ultra_complete
    const endRes = engine.step(3000);
    assert.ok(endRes.events.some(e => e.type === 'ultraComplete'));
    const goEv = endRes.events.find(e => e.type === 'gameOver');
    assert.ok(goEv);
    assert.equal(goEv.reason, 'ultra_complete');
    assert.equal(goEv.victory, true);
    snap = engine.getSnapshot();
    assert.equal(snap.status, 'gameover');
    assert.equal(snap.timeRemainingMs, 0);
    assert.equal(snap.activePiece, null);
  });

  it('runs Zen mode infinitely without Game Over and resets board on top-out', () => {
    const engine = Engine.createEngine({ rng: makeLcg(55) });
    engine.start(2, { mode: 'zen' });
    let sawZenReset = false;
    for (let i = 0; i < 60; i++) {
      const res = engine.hardDrop();
      if (res.events.some(e => e.type === 'zenReset')) {
        sawZenReset = true;
      }
      assert.equal(engine.getSnapshot().status, 'playing');
    }
    assert.equal(sawZenReset, true);
    assert.equal(engine.getSnapshot().level, 2);
  });

  it('runs Dig mode with seeded garbage rows and completes when excavated', () => {
    const engine = Engine.createEngine({ rng: () => 0.99 });
    engine.start(1, { mode: 'dig', garbageRows: 1 });
    let snap = engine.getSnapshot();
    assert.equal(snap.mode, 'dig');
    assert.equal(snap.garbageTarget, 1);
    assert.equal(snap.garbageRemaining, 1);

    // Find the single hole column in row 23 (TOTAL_ROWS - 1)
    const bottomRow = snap.board[Constants.TOTAL_ROWS - 1];
    const holeCol = bottomRow.indexOf(null);
    assert.ok(holeCol >= 0 && holeCol < Constants.COLS);
    assert.equal(bottomRow.filter(c => c === Constants.GARBAGE_CELL).length, Constants.COLS - 1);

    // First bag starts with I (customRng=0.99); rotate CW (col+2 of 4x4 matrix) and drop into holeCol!
    assert.equal(snap.activePiece.type, 'I');
    engine.rotateCW();
    const curCol = engine.getSnapshot().activePiece.col + 2;
    const diff = holeCol - curCol;
    for (let i = 0; i < Math.abs(diff); i++) {
      if (diff < 0) engine.moveLeft();
      else engine.moveRight();
    }
    engine.step(250);
    const res = engine.hardDrop();
    assert.ok(res.events.some(e => e.type === 'digComplete'));
    const goEv = res.events.find(e => e.type === 'gameOver');
    assert.ok(goEv);
    assert.equal(goEv.reason, 'dig_complete');
    assert.equal(goEv.victory, true);
    snap = engine.getSnapshot();
    assert.equal(snap.status, 'gameover');
    assert.equal(snap.garbageRemaining, 0);
    assert.equal(snap.elapsedMs, 250);
  });
});
