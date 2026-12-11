// ============================================
// Customization Picker (case interior + board value backgrounds)
// ============================================
import { game, dom } from './game.js?v=124';
import { offerStripTickSound } from './sound.js?v=131';
import { formatNumber, isPrizeText, fitCaseValue } from './helpers.js?v=144';
import { renderBoard } from './render.js?v=137';

/* ---------- Case Interior Background ---------- */
const BG_OPTIONS = [
  { id: 'default', label: 'Hex Pattern', class: '', swatch: 'linear-gradient(135deg,#000 0%,#161616 100%)' },
  { id: 'usgrid', label: 'US Style', class: 'interior-usgrid', swatch: 'linear-gradient(135deg,#4c525a 30%,#4a4342 30%,#4a4342 70%,#4c525a 70%)' },
];

let currentBgId = localStorage.getItem('dnd_interior_bg') || 'default';

/* ---------- Prize Board Value Background ---------- */
const BOARD_BG_OPTIONS = [
  { id: 'default', label: 'Classic Yellow', class: '', swatch: 'linear-gradient(180deg,#f4d258,#e2b63e)' },
  { id: 'blue', label: 'Blue', class: 'board-bg-blue', swatch: 'linear-gradient(180deg,#2f66ff,#1237b8)' },
  { id: 'gold', label: 'Gold', class: 'board-bg-gold', swatch: 'linear-gradient(180deg,#f7d874,#c99b2e)' },
  { id: 'red', label: 'Red', class: 'board-bg-red', swatch: 'linear-gradient(180deg,#e8505f,#a11f2e)' },
  { id: 'emerald', label: 'Emerald', class: 'board-bg-emerald', swatch: 'linear-gradient(180deg,#1fae6a,#0b6b3d)' },
  { id: 'dark', label: 'Dark', class: 'board-bg-dark', swatch: 'linear-gradient(180deg,#3a3f4a,#1e222b)' },
  { id: 'squares', label: 'Squares', class: 'board-bg-squares', swatch: 'repeating-linear-gradient(90deg,#fff8e0 0 10px,#d9a52e 10px 13px)' },
];

let currentBoardBgId = localStorage.getItem('dnd_board_bg') || 'squares';

/** Returns the active prize-board background id ('default', 'squares', ...). */
export function getBoardBgId() {
  return currentBoardBgId;
}

/** Returns the active case-interior background id ('default', 'usgrid', ...). */
export function getInteriorBgId() {
  return currentBgId;
}

/* ---------- Case Value Font ---------- */
/* Only the two faces the case has ever used: the hex plate's Michroma and the
   US Style display face. Keeping both means neither is lost — the value can be
   compared in the same interior instead of switching backgrounds to change it. */
const CASE_FONT_OPTIONS = [
  { id: 'michroma', label: 'Michroma', stack: "'Michroma'" },
  // The hex plate uses the Bold cut (a weight lighter than the US Black one),
  // which is what the smaller plate wants; US Style pins its own Black face.
  { id: 'eurostile', label: 'Eurostile', stack: "'Librestile Ext', 'Eurostile Extended', 'Archivo Black'" },
];

let currentCaseFontId = localStorage.getItem('dnd_case_font') || 'michroma';

/** Swaps the case value's display face; the stylesheet reads the stack from
 *  --case-value-font, so every case (shelf, center-stage, US plate) follows. */
function applyCaseFont(fontId) {
  const opt = CASE_FONT_OPTIONS.find(o => o.id === fontId) || CASE_FONT_OPTIONS[0];
  const changed = opt.id !== currentCaseFontId;
  currentCaseFontId = opt.id;
  localStorage.setItem('dnd_case_font', opt.id);
  document.documentElement.style.setProperty('--case-value-font', opt.stack);
  // Lets the stylesheet compensate per face (Eurostile is a shorter, heavier cut).
  document.documentElement.dataset.caseFont = opt.id;
  if (changed) refitCaseValues();
}

/* A face is wider or narrower than the one the run was measured against, and the
   value plate clips instead of shrinking, so every value is fitted again. */
function refitCaseValues() {
  document.querySelectorAll('.amount-val').forEach(el => {
    if (!el.textContent.trim()) return;
    if (el.closest('.usgrid-center')) applyInteriorAmountStyling(el);
    else fitCaseValue(el);
  });
}

function renderCaseFontPicker() {
  if (!dom.caseFontPickerGrid) return;
  dom.caseFontPickerGrid.innerHTML = '';
  CASE_FONT_OPTIONS.forEach(opt => {
    const div = document.createElement('div');
    div.className = 'bg-option' + (opt.id === currentCaseFontId ? ' active' : '');
    div.innerHTML = `<div class="bg-option-swatch font-swatch" style="font-family:${opt.stack};">234</div><div class="bg-option-label">${opt.label}</div>`;
    div.addEventListener('click', () => {
      applyCaseFont(opt.id);
      renderCaseFontPicker();
    });
    dom.caseFontPickerGrid.appendChild(div);
  });
}

/* Squares style: split a text element into one square cell per character.
   Every prize uses the same width, expanding beyond seven cells when a board
   contains a larger value. Commas get no square. */
const SQ_FULL_WIDTH = 7;
function getBoardSquareWidth() {
  const widths = game.amounts
    .filter(({ value }) => !isPrizeText(value))
    .map(({ value }) => formatNumber(value).replace(/,/g, '').length);
  return Math.max(SQ_FULL_WIDTH, ...widths);
}

export function wrapValueSquares(el, pad) {
  const text = el.textContent;
  el.textContent = '';
  // A prize name (TRUCK, NOTHING) is one container: the whole word sits in a
  // single plate instead of one square per character, and it is never padded
  // out to the board's digit width.
  if (/[A-Za-z]/.test(text)) {
    const plate = document.createElement('span');
    plate.className = 'sq-word';
    const word = document.createElement('span');
    word.className = 'sq-char-value';
    word.textContent = text;
    plate.appendChild(word);
    el.appendChild(plate);
    return;
  }
  const chars = [];
  for (const ch of text) {
    if (ch === ',') continue; // skip commas — no square needed
    chars.push(ch);
  }
  if (pad) {
    const width = getBoardSquareWidth() + (text.trimStart().startsWith('$') ? 1 : 0);
    while (chars.length < width) chars.unshift(' ');
  }
  for (const ch of chars) {
    const span = document.createElement('span');
    span.className = 'sq-char' + (ch === '.' ? ' sq-char-dim' : '') + (ch === ' ' ? ' sq-char-empty' : '');
    if (ch !== ' ') {
      const value = document.createElement('span');
      value.className = 'sq-char-value';
      value.textContent = ch;
      span.appendChild(value);
    }
    el.appendChild(span);
  }
}

/* A long prize name is wider than its plate, so the text is stepped down until
   it sits inside one. The plate itself keeps the same width as the digit cells
   around it — only the type shrinks. */
const WORD_MIN_FONT = 3;
/* Keep a little air either side of the word, so it never presses against the
   plate's edge as it shrinks. */
const WORD_SIDE_MARGIN = 4;
export function fitWordPlates() {
  document.querySelectorAll('#board .sq-word').forEach(plate => {
    const word = plate.querySelector('.sq-char-value');
    if (!word) return;
    plate.style.fontSize = '';
    const cs = getComputedStyle(plate);
    const base = parseFloat(cs.fontSize) || 16.8;
    const avail = plate.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0);
    const target = avail - WORD_SIDE_MARGIN * 2;
    if (!(target > 0)) return;
    let size = base;
    for (let i = 0; i < 8 && word.offsetWidth > target; i++) {
      size = Math.max(WORD_MIN_FONT, size * (target / Math.max(word.offsetWidth, 1)) * 0.99);
      plate.style.fontSize = size.toFixed(2) + 'px';
      if (size <= WORD_MIN_FONT) break;
    }
  });
}

/* ---------- Squares: Banker Offer tile ---------- */
/* In Squares mode the banker offer tile re-renders its plain amount text
   with the same square-grid cells the prize board uses: one yellow square
   per character ($ and commas included), blanks padded to the 7-slot board
   width — e.g. [ ][1][,][5][0][0]. A MutationObserver keeps the cells in
   sync with every writer of the tile (offer reveal, currency refresh, DEAL /
   NO DEAL, counter offer); the counter-offer markup keeps its normal design. */
const OFFER_SQUARES_TEXT = /^[0-9,$.\s]+$/;
/* Board styles whose offer tile is built from square cells: the Squares board
   itself and the default Classic Yellow board. The remaining backgrounds keep
   the plain tile. */
const OFFER_STRIP_BG_IDS = new Set(['squares', 'default']);
/* Decision words keep their own cell layout in the strip:
   DEAL    -> [ ][ ][D][E][A][L][ ]  (centered)
   NO DEAL -> [N][O][ ][D][E][A][L]  (the word gap stays a blank cell) */
const OFFER_DECISION_CELLS = {
  DEAL: ['D', 'E', 'A', 'L'],
  NODEAL: ['N', 'O', ' ', 'D', 'E', 'A', 'L'],
};
/* The strip doubles as the game's status line: with nothing to announce it shows
   how many briefcases are still in play as [#][ ][C][A][S][E][S] (a two-digit
   count simply adds a cell). When the strip is reset for an offer — or a DEAL /
   NO DEAL word is written to it — the count comes back by itself, and a decision
   word holds the strip for a moment first so the two never collide. */
const CASE_COUNT_LABEL = 'CASES';
const DECISION_HOLD_MS = 3000;
const offerSquareObserver = new MutationObserver(() => renderOfferTileSquares());
let lastCaseCountText = null; // strip textContent while it shows the count, else null
let lastStripKind = null;     // 'amount' | 'decision' | 'status' | null
let decisionRevertTimer = null;

/* ---------- Squares: reveal sweep ---------- */
/* The squares never rotate. On reveal a soft light line runs from the top of the
   strip to the bottom while every square spins through its own character run and
   lands on its own beat: 67,500 reads
   [ ] 0,1,...,9, , ,0 then blank
   [6] 0,1,...,9, , ,0,1,...,6
   [,] 0,1,...,9, , ,0,1,...,9, ,
   and so on. Letter states (DEAL / NO DEAL) spin A-Z instead. Every character
   change runs a light line down that one square and clicks once; the container
   itself never moves. */
const DIGIT_ALPHABET = '0123456789,';
const LETTER_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const REVEAL_TICK = 45;     // ms per spin step
const REVEAL_LIMIT = 3000;  // failsafe: always hand the tile back
const CELL_SWEEP_MS = 120;  // light line run per character change
const CELL_SWEEP_IMAGE = 'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.9) 50%, rgba(255,255,255,0) 100%)';
let offerFlipRunning = false;

/** Runs the light line from the top of one square to its bottom. */
function sweepOfferCell(cell) {
  cell.animate([
    { backgroundImage: CELL_SWEEP_IMAGE, backgroundRepeat: 'no-repeat', backgroundSize: '100% 55%', backgroundPosition: 'center -80%' },
    { backgroundImage: CELL_SWEEP_IMAGE, backgroundRepeat: 'no-repeat', backgroundSize: '100% 55%', backgroundPosition: 'center 180%' },
  ], { duration: CELL_SWEEP_MS, easing: 'linear' });
}

/** Sweeps each square and clicks as its character changes while the strip spins. */
function animateOfferCells(tile) {
  const cells = [...tile.children].filter(el => el.classList.contains('offer-sq-char'));
  if (!cells.length) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const isWord = cells.some(cell => /[A-Za-z]/.test(cell.textContent));
  const alphabet = isWord ? LETTER_ALPHABET : DIGIT_ALPHABET;
  // A-Z is a longer run than 0-9, so letters spin a little faster to keep the
  // whole reveal around a second.
  const tick = isWord ? 30 : REVEAL_TICK;
  // Every square spins through one full pass before it may stop, so short runs
  // still read as a spin rather than a flicker.
  const firstLandStep = alphabet.length;
  const spinners = cells.map(cell => {
    let value = cell.querySelector('.sq-char-value');
    const target = value ? value.textContent : ' ';
    if (!value) {
      // Blank squares spin too, then empty out again when they land.
      value = document.createElement('span');
      value.className = 'sq-char-value';
      value.style.fontSize = '0.85em';
      value.style.padding = '4px 2px';
      cell.appendChild(value);
    }
    return { cell, value, target, spun: false };
  });

  offerFlipRunning = true;
  let step = 0;
  let remaining = spinners.length;
  let done = false;

  const finish = () => {
    if (done) return;
    done = true;
    clearInterval(timer);
    clearTimeout(failsafe);
    spinners.forEach(({ value, target }) => {
      if (target === ' ') value.remove();
      else value.textContent = target;
    });
    offerFlipRunning = false;
    // Re-sync in case something wrote to the tile while it was spinning.
    renderOfferTileSquares();
  };

  const timer = setInterval(() => {
    let changed = false;
    spinners.forEach(s => {
      if (s.spun) return;
      const ch = alphabet[step % alphabet.length];
      if (step >= firstLandStep) {
        const idx = alphabet.indexOf(s.target);
        // Blanks land one step later so they clear after the line passes; a
        // character outside the run (like '.') lands after a second pass.
        const landing = s.target === ' '
          ? step >= firstLandStep + 1
          : idx === -1
            ? step >= firstLandStep * 2
            : ch === s.target;
        if (landing) {
          if (s.target === ' ') s.value.remove();
          else s.value.textContent = s.target;
          s.spun = true;
          remaining--;
          changed = true;
          sweepOfferCell(s.cell);
          return;
        }
      }
      if (s.value.textContent !== ch) {
        s.value.textContent = ch;
        changed = true;
        sweepOfferCell(s.cell);
      }
    });
    // One click per strip change, not one per square.
    if (changed) offerStripTickSound(step);
    step++;
    if (remaining <= 0) finish();
  }, tick);

  const failsafe = setTimeout(finish, REVEAL_LIMIT);
}

/** How many briefcases still have to be opened this round — the same count the
 *  round prompt used to show ("open 5 more cases"), so it drops by one every
 *  time a case is opened and restarts at the round's size when the next round
 *  begins.
 *
 *  The count is held rather than read straight off the game: finishing a round
 *  resets openedInRound to 0 a few seconds before roundIndex moves on, so a
 *  plain subtraction would jump from 0 back to the round's size while the
 *  banker is calling. Only a drop is taken from the game state, and a new count
 *  is adopted when the round (or the game) really changes. */
let countRound = null; // round the held count belongs to
let countLeft = null;  // the number the strip shows

function remainingCaseCount() {
  const need = Math.max(0, (game.schedule[game.roundIndex] || 0) - game.openedInRound);
  const freshGame = game.openedCases.size === 0 && game.openedInRound === 0;
  if (freshGame || countRound !== game.roundIndex || countLeft === null || need < countLeft) {
    countRound = game.roundIndex;
    countLeft = need;
  }
  return countLeft;
}

/** The status the strip shows when it has no offer to display: '6CASES'. */
function caseCountText() {
  return String(remainingCaseCount()) + CASE_COUNT_LABEL;
}

/** Same status as a cell row: [6][ ][C][A][S][E][S] (a two-digit count adds a cell). */
function caseCountCells() {
  return [...String(remainingCaseCount()), ' ', ...CASE_COUNT_LABEL];
}

/** Clears the pending "decision word has had its moment" timer. */
function clearDecisionRevert() {
  if (decisionRevertTimer === null) return;
  clearTimeout(decisionRevertTimer);
  decisionRevertTimer = null;
}

/** DEAL / NO DEAL keeps the strip for a few seconds, then the strip animates
 *  back to the case count so the two never fight over the same squares. */
function scheduleDecisionRevert() {
  clearDecisionRevert();
  decisionRevertTimer = setTimeout(() => {
    decisionRevertTimer = null;
    const tile = dom.bankerOfferDisplay;
    if (!tile || offerFlipRunning) return;
    // Something newer (a counter offer, a fresh amount) took the strip — leave it.
    if (!OFFER_DECISION_CELLS[tile.textContent.replace(/\s/g, '')]) return;
    tile.classList.remove('no-deal');
    tile.textContent = '';
    renderOfferTileSquares();
  }, DECISION_HOLD_MS);
}

/** Keeps the case-count strip current. Cheap: exported for the render pass, which
 *  runs on every case open, and does nothing while an offer owns the tile. */
export function refreshCaseCountStrip() {
  const tile = dom.bankerOfferDisplay;
  if (!tile || offerFlipRunning) return;
  if (tile.textContent.replace(/\s/g, '') !== lastCaseCountText) return;
  renderOfferTileSquares();
}

/** Re-renders the offer tile's amount into per-character yellow squares (Squares mode).
 *  Before the first offer is revealed the tile has no text at all, so the strip
 *  reports the briefcases still in play instead of sitting empty. */
function renderOfferTileSquares() {
  const tile = dom.bankerOfferDisplay;
  if (!tile) return;
  if (offerFlipRunning) return; // the flip owns the cells until it finishes
  const rawText = tile.textContent.replace(/\s/g, '');
  // The strip showing the case count is the tile's "empty" state: normalise it
  // away so every branch below behaves as if no offer had been written yet.
  const statusShown = lastCaseCountText !== null && rawText === lastCaseCountText;
  const text = statusShown ? '' : rawText;
  // With the prize board's own dollar sign switched on, the board already
  // carries the mark on every row — the offer strip leaves it out and shows
  // the figures alone, so the tile isn't a second, competing dollar sign.
  const stripText = game.showCurrencyBoard && text.startsWith('$') ? text.slice(1) : text;
  const bgId = getBoardBgId();
  const squaresMode = OFFER_STRIP_BG_IDS.has(bgId);
  // Classic Yellow sets its strip's characters a touch smaller than Squares
  // does, so the tile carries the board it belongs to.
  tile.classList.toggle('offer-strip-classic', bgId === 'default');
  const isAmount = !!stripText && OFFER_SQUARES_TEXT.test(stripText);
  const decisionCells = OFFER_DECISION_CELLS[text];
  // While the banker is on the line the strip is either about to show an offer
  // or a decision, so the count gets out of the way and the strip sits blank
  // instead of holding onto the finished round's 0 CASES.
  const bankIsCalling = game.state === 'offer';
  const statusCells = text === '' && !bankIsCalling ? caseCountCells() : null;
  const blankStrip = text === '' && bankIsCalling;
  // Empty tile = no offer to show: report the case count, not nothing.
  const showGrid = squaresMode && (isAmount || !!decisionCells || !!statusCells || blankStrip);
  if (!showGrid) {
    // Leaving squares mode (or a state that is not an amount, decision word or
    // status, e.g. the counter offer): restore the tile's normal look.
    const cells = [...tile.querySelectorAll('.offer-sq-char .sq-char-value')].map(v => v.textContent);
    if (tile.dataset.squaresApplied === '1') {
      delete tile.dataset.squaresApplied;
      tile.classList.remove('offer-squares');
      if (cells.length) tile.textContent = cells.join('');
    } else {
      tile.classList.remove('offer-squares');
    }
    lastStripKind = null;
    // Not in Squares mode: there is no strip, so the count shows as plain text.
    if (statusCells) {
      const countLabel = String(remainingCaseCount()) + ' ' + CASE_COUNT_LABEL;
      if (tile.textContent !== countLabel) {
        tile.textContent = countLabel;
        tile.classList.add('offer-cases-plain');
        lastStripKind = 'status';
      }
      lastCaseCountText = countLabel.replace(/\s/g, '');
    } else {
      tile.classList.remove('offer-cases-plain');
      if (blankStrip && tile.textContent !== '') tile.textContent = '';
      lastCaseCountText = null;
    }
    return;
  }
  // Target cell row: amount, decision word, or the case count. Anything shorter
  // than the 7-slot strip is centered, with the odd blank on the left
  // (55,500 -> [ ][5][5][,][5][0][0], 299 -> [ ][ ][2][9][9][ ][ ],
  // DEAL -> [ ][ ][D][E][A][L][ ]). Amounts of 7+ characters (like 1,000,000)
  // render at natural width with no padding.
  const chars = isAmount ? stripText.split('') : decisionCells ? [...decisionCells] : statusCells ? [...statusCells] : [];
  if (chars.length < SQ_FULL_WIDTH) {
    const padTotal = SQ_FULL_WIDTH - chars.length;
    const padLeft = Math.ceil(padTotal / 2);
    const padRight = padTotal - padLeft;
    for (let i = 0; i < padLeft; i++) chars.unshift(' ');
    for (let i = 0; i < padRight; i++) chars.push(' ');
  }
  lastCaseCountText = statusCells ? caseCountText() : null;
  // Skip the rebuild when the tile already shows exactly these cells — keeps the
  // observer from looping on its own mutations.
  const rendered = [...tile.children].filter(el => el.classList.contains('offer-sq-char'));
  const renderedChars = rendered.map(sp => {
    const value = sp.querySelector('.sq-char-value');
    return value ? value.textContent : ' ';
  });
  if (renderedChars.length === chars.length && renderedChars.join('') === chars.join('')) return;
  // A case was just opened: only the leading number cells change, so the count
  // ticks down by one step — the number cell takes its new digit with a single
  // light-line pass and CASES never moves. No 0-9 run here; the full spin stays
  // reserved for the banker offer display.
  const digitCount = statusCells ? String(remainingCaseCount()).length : 0;
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const oldDigits = renderedChars.slice(0, digitCount).join('');
  const newDigits = chars.slice(0, digitCount).join('');
  if (statusCells && lastStripKind === 'status' && !reducedMotion &&
      renderedChars.length === chars.length &&
      renderedChars.slice(digitCount).join('') === chars.slice(digitCount).join('') &&
      Number(oldDigits) > Number(newDigits)) {
    const digitCells = rendered.slice(0, digitCount);
    digitCells.forEach((cell, i) => {
      let value = cell.querySelector('.sq-char-value');
      if (!value) {
        value = document.createElement('span');
        value.className = 'sq-char-value';
        value.style.fontSize = '0.85em';
        value.style.padding = '4px 2px';
        cell.appendChild(value);
      }
      value.textContent = chars[i];
      sweepOfferCell(cell);
    });
    offerStripTickSound(0);
    return;
  }
  // Writers assign textContent, which wipes the cells before this runs, so the
  // grid left behind is remembered on the tile itself rather than read from DOM.
  const hadGrid = tile.dataset.squaresApplied === '1';
  tile.dataset.squaresApplied = '1';
  tile.classList.add('offer-squares');
  tile.classList.remove('offer-cases-plain');
  tile.textContent = '';
  tile.style.padding = '4px 2px';
  for (const ch of chars) {
    const span = document.createElement('span');
    span.className = 'offer-sq-char' + (ch === ' ' ? ' sq-char-empty' : '');
    if (ch !== ' ') {
      const value = document.createElement('span');
      value.className = 'sq-char-value';
      value.textContent = ch;
      span.appendChild(value);
      // Make font size a bit small in offer container
      value.style.fontSize = '0.85em';
      value.style.padding = '4px 2px';
    }
    tile.appendChild(span);
  }
  // A fresh amount or decision word sweeps the strip instead of flipping the
  // whole container. The count lands quietly on every case open, and spins back
  // only when it is taking the strip over from a decision word.
  const spin = isAmount || decisionCells || (statusCells && lastStripKind === 'decision');
  lastStripKind = isAmount ? 'amount' : decisionCells ? 'decision' : 'status';
  if (hadGrid && spin) animateOfferCells(tile);
  // A decision word owns the strip for a moment, then it hands it back.
  if (decisionCells) scheduleDecisionRevert();
  else clearDecisionRevert();
}

/** Wires up the offer-tile squares sync. Called once at startup. */
export function initOfferTileSquares() {
  if (!dom.bankerOfferDisplay) return;
  offerSquareObserver.observe(dom.bankerOfferDisplay, { childList: true, characterData: true, subtree: true });
  renderOfferTileSquares();
}

function applyBoardBg(bgId) {
  const opt = BOARD_BG_OPTIONS.find(o => o.id === bgId);
  if (!opt) return;
  const changed = bgId !== currentBoardBgId;
  currentBoardBgId = bgId;
  localStorage.setItem('dnd_board_bg', bgId);
  const boardEl = dom.boardColLow ? dom.boardColLow.closest('.board') : document.getElementById('board');
  if (!boardEl) return;
  BOARD_BG_OPTIONS.forEach(o => { if (o.class) boardEl.classList.remove(o.class); });
  if (opt.class) boardEl.classList.add(opt.class);
  // Squares mode changes row markup (per-digit cells) — rebuild the tiles.
  if (changed) renderBoard();
  // Keep the offer tile in sync even when its own DOM didn't change.
  renderOfferTileSquares();
}

function renderBoardBgPicker() {
  dom.boardBgPickerGrid.innerHTML = '';
  BOARD_BG_OPTIONS.forEach(opt => {
    const div = document.createElement('div');
    div.className = 'bg-option' + (opt.id === currentBoardBgId ? ' active' : '');
    div.innerHTML = `<div class="bg-option-swatch" style="background:${opt.swatch};"></div><div class="bg-option-label">${opt.label}</div>`;
    div.addEventListener('click', () => {
      applyBoardBg(opt.id);
      renderBoardBgPicker();
    });
    dom.boardBgPickerGrid.appendChild(div);
  });
}

function fitUsGridText(el) {
  const container = el.parentElement;
  if (!container) return;
  el.style.setProperty('font-size', '', 'important');
  el.style.setProperty('transform', '', 'important');
  const maxW = container.clientWidth;
  const maxH = container.clientHeight;
  if (!maxW || !maxH) return;
  // The plate's max-width is !important in the stylesheet, so the inline lift
  // has to be !important too or the run would still be measured clamped.
  const previousMax = el.style.getPropertyValue('max-width');
  const previousPriority = el.style.getPropertyPriority('max-width');
  el.style.setProperty('max-width', 'none', 'important');
  // The digits are sized by HEIGHT first — tall figures, like the show's — and
  // only then squeezed sideways if the run would cross the plate's ends. That
  // keeps them tall and narrow instead of shrinking to fit the width.
  const heightRatio = el.textContent.length >= 8 ? 1 : 0.99;
  const widthRatio = 0.94;
  // Every value is squeezed by default, not just the long ones: the plate's
  // figures are tall and narrow on the show, so even "5" or ".01" is set
  // slightly condensed. Long runs are squeezed further, but never past the
  // minimum or they turn into a thin smear of strokes.
  const defaultSqueeze = 0.45;
  const minSqueeze = 0.38;
  const budget = maxW * widthRatio;
  const maxFontSize = 220;
  let lo = 10, hi = maxFontSize, best = Math.min(10, maxFontSize);
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    el.style.setProperty('font-size', mid + 'px', 'important');
    // offsetWidth/offsetHeight are LAYOUT sizes: getBoundingClientRect() would
    // report the run through any transform on the case (the center-stage pop
    // scales the case to 0.88 mid-animation), and a measured-smaller box fits
    // a much bigger font than the plate can hold.
    if (el.offsetHeight <= maxH * heightRatio && el.offsetWidth * minSqueeze <= budget) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  el.style.setProperty('font-size', best + 'px', 'important');
  // Squeeze horizontally, never stretch: by default, and further when the run
  // would otherwise sit outside the plate.
  const natural = el.offsetWidth;
  if (natural > 0) {
    const needed = budget / natural;
    const squeeze = Math.max(minSqueeze, Math.min(defaultSqueeze, needed));
    el.style.setProperty('transform', `scaleX(${squeeze.toFixed(3)})`, 'important');
    // The separators undo this squeeze, so they keep their normal shape.
    el.style.setProperty('--us-squeeze', squeeze.toFixed(3));
  }
  if (previousMax) el.style.setProperty('max-width', previousMax, previousPriority);
  else el.style.removeProperty('max-width');
  el.style.marginTop = '';
}

/** Sizes a briefcase's amount text for the active interior background.
 *  Call after setting .amount-val content on a freshly built case. */
export function applyInteriorAmountStyling(el) {
  if (!el) return;
  if (currentBgId !== 'usgrid') {
    el.classList.toggle('big-val', el.textContent.length > 8);
  } else {
    fitUsGridText(el);
    observeUsGridPlate(el);
  }
}

/* The fit is measured from the plate's own box, so a plate that changes size
   after it was fitted keeps a stale size — the value reads too small on a
   grown case and too cramped on a shrunk one (and the same page looks right
   the moment a zoom triggers a re-render). Watching every plate keeps the
   fit honest at any viewport size, zoom level or layout swap. */
const usGridPlateObserver = typeof ResizeObserver === 'function'
  ? new ResizeObserver(entries => {
      for (const entry of entries) {
        const el = entry.target.querySelector('.amount-val');
        if (el && el.textContent.trim()) fitUsGridText(el);
      }
    })
  : null;

function observeUsGridPlate(el) {
  const plate = el.closest('.usgrid-center');
  if (plate && usGridPlateObserver) usGridPlateObserver.observe(plate);
}

function buildUsGridHTML() {
  const cols = 8, rows = 6;
  let html = '';
  // Top 2 rows: all blue cells
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < cols; c++) {
      html += '<div class="usgrid-cell blue"></div>';
    }
  }
  // Middle: blue cells on edges + single wide center container
  for (let r = 2; r < 4; r++) {
    html += '<div class="usgrid-cell blue"></div>';
    if (r === 2) html += '<div class="usgrid-center"></div>';
    html += '<div class="usgrid-cell blue"></div>';
  }
  // Bottom 2 rows: all blue cells
  for (let r = 4; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      html += '<div class="usgrid-cell blue"></div>';
    }
  }
  return html;
}

export function applyInteriorBg(bgId) {
  const opt = BG_OPTIONS.find(o => o.id === bgId);
  if (!opt) return;
  currentBgId = bgId;
  localStorage.setItem('dnd_interior_bg', bgId);
  document.querySelectorAll('.case-interior').forEach(el => {
    // Remove all interior classes and grid markup
    const briefcase = el.closest('.briefcase');
    BG_OPTIONS.forEach(o => { if (o.class) el.classList.remove(o.class); });
    if (briefcase) briefcase.classList.remove('interior-usgrid-active');
    el.querySelectorAll('.usgrid-row').forEach(r => r.remove());
    // Apply new class
    if (opt.class) el.classList.add(opt.class);
    // If US Grid, inject the grid cells and mark the briefcase
    if (bgId === 'usgrid') {
      el.insertAdjacentHTML('beforeend', buildUsGridHTML());
      if (briefcase) briefcase.classList.add('interior-usgrid-active');
      // Move amount-val inside the center container
      const center = el.querySelector('.usgrid-center');
      const amountVal = briefcase ? briefcase.querySelector('.amount-val') : null;
      if (center && amountVal) center.appendChild(amountVal);
    } else {
      // Move amount-val back to briefcase if it was in the center
      const amountVal = el.querySelector('.amount-val');
      if (amountVal && amountVal.parentElement !== el.closest('.briefcase')) {
        el.closest('.briefcase').appendChild(amountVal);
      }
    }
  });
}

function renderBgPicker() {
  dom.bgPickerGrid.innerHTML = '';
  BG_OPTIONS.forEach(opt => {
    const div = document.createElement('div');
    div.className = 'bg-option' + (opt.id === currentBgId ? ' active' : '');
    div.innerHTML = `<div class="bg-option-swatch" style="background:${opt.swatch};"></div><div class="bg-option-label">${opt.label}</div>`;
    div.addEventListener('click', () => {
      applyInteriorBg(opt.id);
      renderBgPicker();
    });
    dom.bgPickerGrid.appendChild(div);
  });
}

/* ---------- Customization tabs ---------- */
const custTabs = document.querySelectorAll('.cust-tab');
const custTabContents = {
  interior: document.getElementById('custTabContentInterior'),
  board: document.getElementById('custTabContentBoard'),
};
custTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    custTabs.forEach(t => t.classList.toggle('active', t === tab));
    const name = tab.dataset.tab;
    Object.entries(custTabContents).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });
  });
});

dom.bgPickerBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  const visible = dom.bgPickerPanel.style.display !== 'none';
  dom.bgPickerPanel.style.display = visible ? 'none' : 'flex';
  if (!visible) {
    renderBgPicker();
    renderBoardBgPicker();
    renderCaseFontPicker();
  }
});

dom.closeBgPickerBtn.addEventListener('click', () => {
  dom.bgPickerPanel.style.display = 'none';
});

/* A web font that lands after the first measure changes the run's width — the
   plate was fitted against the fallback and the real face is much wider — so
   every US plate is fitted again once the fonts are ready. */
function refitUsGridText() {
  refitCaseValues();
}
if (document.fonts && document.fonts.addEventListener) {
  document.fonts.addEventListener('loadingdone', refitUsGridText);
}
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(refitUsGridText).catch(() => {});
}

// Apply saved backgrounds and the saved case font on page load
applyCaseFont(currentCaseFontId);
applyInteriorBg(currentBgId);
applyBoardBg(currentBoardBgId);
initOfferTileSquares();
