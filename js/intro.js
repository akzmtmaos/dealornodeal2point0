// ============================================
// Intro — the START gate and the prize-ladder reveal
// ============================================
import { game } from './game.js?v=124';
import { logEvent } from './helpers.js?v=144';
import { introRevealSound, introTravelSound, introRowBlipSound, introFinishSound } from './sound.js?v=131';

const startOverlay = document.getElementById('boardStart');
const startBtn = document.getElementById('startGameBtn');
const boardEl = document.getElementById('board');

/* The board is covered by the START panel until the player starts, so no prize
   value is on show before the game formally begins. */
let pending = true;
let running = false;

/** True while the START panel or its reveal blocks play. */
export function isIntroBlocking() {
  return pending || running;
}

/** The board rows in play, biggest value first; prize names trail after the money. */
function rowsBiggestFirst() {
  const entries = game.amounts
    .map((amount, idx) => ({ value: amount.value, idx }))
    .filter(e => !!game.boardRowEls[e.idx]);
  const numbers = entries
    .filter(e => typeof e.value === 'number')
    .sort((a, b) => b.value - a.value);
  const names = entries.filter(e => typeof e.value !== 'number');
  return [...numbers, ...names].map(e => game.boardRowEls[e.idx]);
}

/** How far the top plate grows at the centre of the board: big enough to read,
 *  small enough to stay inside the board. */
function centreScale(boardRect, rowRect) {
  const fit = Math.min(
    (boardRect.width * 0.82) / rowRect.width,
    (boardRect.height * 0.34) / rowRect.height
  );
  return Math.max(1.15, Math.min(2.4, fit));
}

function clearRowStyles(row) {
  row.classList.remove('intro-fly');
  row.style.transition = '';
  row.style.transform = '';
  row.style.transformOrigin = '';
  row.style.filter = '';
  row.style.opacity = '';
  row.style.zIndex = '';
}

function finishIntro() {
  // Hand the board back exactly as it was: no leftovers from the reveal.
  boardEl.querySelectorAll('.board-col').forEach(col => { col.style.zIndex = ''; });
  introFinishSound();
  running = false;
  logEvent('The game begins. Pick a briefcase to hold as <b>your case</b>.');
}

function runIntro() {
  pending = false;
  running = true;
  startOverlay.classList.add('hide');
  setTimeout(() => { startOverlay.style.display = 'none'; }, 460);

  const rows = rowsBiggestFirst();
  if (!rows.length) {
    finishIntro();
    return;
  }

  const boardRect = boardEl.getBoundingClientRect();
  const centreX = boardRect.left + boardRect.width / 2;
  const centreY = boardRect.top + boardRect.height / 2;

  // Measure every row in its own spot, then park it out of sight.
  const spots = rows.map(row => {
    row.style.transition = 'none';
    row.style.transform = 'none';
    const r = row.getBoundingClientRect();
    const dx = centreX - (r.left + r.width / 2);
    const dy = centreY - (r.top + r.height / 2);
    row.classList.add('intro-fly');
    row.style.opacity = '0';
    return { row, dx, dy, scale: centreScale(boardRect, r) };
  });

  const [top, ...rest] = spots;
  introRevealSound();
  const TOP_HOLD = 2000;   // the biggest amount sits in the middle for this long
  const TOP_TRAVEL = 620;  // then it slides home
  const REST_GAP = 90;     // the other values just light up in their own slots

  // The biggest amount: up in the middle of the board, a good look at it, home.
  top.row.parentElement.style.zIndex = '4';
  top.row.style.transformOrigin = 'center center';
  top.row.style.transition = 'opacity .18s ease, transform .2s cubic-bezier(.2,.9,.3,1.2)';
  top.row.style.transform = `translate(${top.dx}px, ${top.dy}px) scale(${top.scale * 0.8})`;
  top.row.style.opacity = '1';
  void top.row.offsetWidth;
  top.row.style.transform = `translate(${top.dx}px, ${top.dy}px) scale(${top.scale})`;

  setTimeout(() => {
    top.row.style.transition = `transform ${TOP_TRAVEL}ms cubic-bezier(.35,.06,.22,1)`;
    top.row.style.transform = 'translate(0,0) scale(1)';
    introTravelSound(TOP_TRAVEL);

    // The other values only start once the biggest one has landed, so the
    // board never shows two things moving at the same time.
    setTimeout(() => {
      clearRowStyles(top.row);
      rest.forEach(({ row }, i) => {
        setTimeout(() => {
          // Fade and a flash of light only — the row keeps its own board
          // transform, so a Squares board does not jump when the styles clear.
          row.style.transition = 'opacity .28s ease, filter .5s ease';
          row.style.filter = 'brightness(2)';
          row.style.opacity = '1';
          introRowBlipSound(i);
          setTimeout(() => {
            row.style.filter = 'none';
            setTimeout(() => clearRowStyles(row), 260);
          }, 200);
        }, i * REST_GAP);
      });
      setTimeout(finishIntro, rest.length * REST_GAP + 620);
    }, TOP_TRAVEL + 60);
  }, TOP_HOLD);
}

startBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!pending) return;
  runIntro();
});
