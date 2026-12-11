// ============================================
// Rendering
// ============================================
import { game, dom } from './game.js?v=124';
import { fmtDisplayBoard, fmtDisplayBriefcase, getCaseGridRows, getModelGridRows, formatNumber, setBriefcaseAmount, isPrizeText, parsePrizeInput } from './helpers.js?v=144';
import { onCaseClick } from './cases.js?v=133';
import { applyInteriorBg, getInteriorBgId, getBoardBgId, applyInteriorAmountStyling, wrapValueSquares, fitWordPlates, refreshCaseCountStrip } from './customization.js?v=148';
import { refreshRandomizer2 } from './randomizer2.js?v=20';
import { getModelImage } from './models.js?v=23';
import { boardEliminateSound } from './sound.js?v=131';

export function renderAll() {
  renderGrid();
  renderBoard();
  renderYourCase();
  updateToolbar();
}

export function refreshCurrencyDisplay() {
  renderGrid();
  renderBoard();
  renderYourCase();
  if (game.lastOffer !== null && dom.bankerOfferDisplay.textContent &&
      dom.bankerOfferDisplay.textContent !== 'NO DEAL' &&
      !dom.bankerOfferDisplay.classList.contains('no-deal') &&
      !dom.bankerOfferDisplay.classList.contains('counter-offer')) {
    dom.bankerOfferDisplay.textContent = fmtDisplayBoard(game.lastOffer);
  }
}

export function renderYourCase() {
  const holder = dom.yourCaseHolder;
  holder.className = 'your-case-holder briefcase';
  const numEl = holder.querySelector('.num');
  const amtEl = holder.querySelector('.amount-val');
  if (game.yourCase === null) {
    numEl.textContent = '?';
    amtEl.textContent = '';
  } else if (game.openedCases.has(game.yourCase)) {
    holder.classList.add('filled', 'opened');
    if (game.hideOpenedCases) holder.classList.add('opened-hidden');
    numEl.textContent = '';
    setBriefcaseAmount(amtEl, game.amounts[game.caseAssignment[game.yourCase - 1]].value);
    applyInteriorAmountStyling(amtEl);
  } else {
    holder.classList.add('filled');
    numEl.textContent = game.yourCase;
    amtEl.textContent = '';
  }
}

export function caseInnerMarkup(n) {
  return `
    <div class="case-glow"></div>
    <div class="case-particles"></div>
    <div class="case-base"></div>
    <div class="case-interior"></div>
    <div class="case-handle"></div>
    <span class="num">${n}</span>
    <span class="amount-val"></span>
  `;
}

/* Custom Models geometry: the picture square is exactly as tall as its case, so
   the pair is 1 + 0.82 = 1.82 cases wide plus the gap between them. */
const MODEL_CELL_GAP = 4;
const CASE_ASPECT = 0.82;

/** Picks the most cases per row that still leaves every case a readable size in
 *  the width the grid actually has, and the case width that fills that row. */
function modelLayout() {
  const gridW = (dom.caseGrid.clientWidth || window.innerWidth) - 36; // minus the grid padding
  const rowGap = 10; // matches --case-gap
  for (let perRow = Math.min(7, game.caseCount); perRow >= 2; perRow--) {
    const cellW = (gridW - rowGap * (perRow - 1)) / perRow;
    const caseW = (cellW - MODEL_CELL_GAP) / (1 + CASE_ASPECT);
    if (caseW >= 52) return { perRow, caseW };
  }
  const perRow = Math.min(2, game.caseCount);
  const cellW = (gridW - rowGap * Math.max(0, perRow - 1)) / perRow;
  return { perRow, caseW: Math.max(28, (cellW - MODEL_CELL_GAP) / (1 + CASE_ASPECT)) };
}

export function renderGrid() {
  dom.caseGrid.innerHTML = '';
  const useModels = !!game.customModels;
  // The 20-case stagger is a plain-grid layout; the model rows are their own
  // plan, so the two never stack.
  dom.caseGrid.classList.toggle('grid-20', game.caseCount === 20 && !useModels);
  // Custom Models puts a picture square to the right of every briefcase, and the
  // layout gives the case grid more room to hold it.
  dom.caseGrid.classList.toggle('models-on', useModels);
  document.body.classList.toggle('models-on', useModels);

  let rowPlan;
  if (useModels) {
    const layout = modelLayout();
    dom.caseGrid.style.setProperty('--model-case-w', Math.round(layout.caseW) + 'px');
    rowPlan = getModelGridRows(game.caseCount, layout.perRow);
  } else {
    dom.caseGrid.style.removeProperty('--model-case-w');
    rowPlan = getCaseGridRows(game.caseCount);
  }

  rowPlan.forEach((cfg, rowIndex) => {
    const rowDiv = document.createElement('div');
    rowDiv.className = 'case-row' + (cfg.align ? ' ' + cfg.align : '');

    if (rowIndex === 0) {
      const topShelfA = document.createElement('div');
      topShelfA.className = 'case-shelf-top';
      rowDiv.appendChild(topShelfA);

      const topShelfB = document.createElement('div');
      topShelfB.className = 'case-shelf-top secondary-top-shelf';
      rowDiv.appendChild(topShelfB);
    }

    for (let i = 0; i < cfg.count; i++) {
      const n = cfg.start + i;
      const btn = document.createElement('button');
      btn.className = 'briefcase';
      btn.dataset.num = n;
      btn.innerHTML = caseInnerMarkup(n);

      const isYourCase = (n === game.yourCase);
      const isOpened = game.openedCases.has(n);

      if (isYourCase && !isOpened) btn.classList.add('your-pick');
      if (isYourCase && game.hideOpenedCases) btn.classList.add('opened', 'opened-hidden');
      if (isOpened && !game.hideOpenedCases) {
        btn.classList.add('opened');
        const rvEl = btn.querySelector('.amount-val');
        setBriefcaseAmount(rvEl, game.amounts[game.caseAssignment[n - 1]].value);
        applyInteriorAmountStyling(rvEl);
      } else if (isOpened && game.hideOpenedCases) {
        // A case that has just been played stays on the table, dimmed, for a
        // beat before it leaves — long enough to see where it was.
        const lingering = game.lingerCase === n && Date.now() < (game.lingerUntil || 0);
        btn.classList.add('opened');
        if (!lingering) btn.classList.add('opened-hidden');
      } else if (game.nightVisionMode) {
        btn.classList.add('night-vision');
        const tag = document.createElement('span');
        tag.className = 'night-vision-tag';
        setBriefcaseAmount(tag, game.amounts[game.caseAssignment[n - 1]].value);
        btn.appendChild(tag);
      }

      const disabled = game.state === 'ended' || game.state === 'revealing' || game.state === 'offer' ||
                        game.state === 'finalDecision' || isOpened ||
                        (game.state !== 'setup' && isYourCase);

      btn.disabled = disabled;
      btn.addEventListener('click', () => onCaseClick(n));
      // Each case sits in a cell so its model square can ride along on the right.
      const cell = document.createElement('div');
      cell.className = 'case-cell';
      cell.appendChild(btn);
      const model = document.createElement('span');
      model.className = 'model-avatar';
      model.dataset.case = n;
      const modelUrl = getModelImage(n);
      if (modelUrl) {
        model.style.backgroundImage = `url("${modelUrl}")`;
        model.classList.add('has-image');
      }
      cell.appendChild(model);
      rowDiv.appendChild(cell);
    }

    const backShelf = document.createElement('div');
    backShelf.className = 'case-shelf-back';
    rowDiv.appendChild(backShelf);

    dom.caseGrid.appendChild(rowDiv);
  });
  // Re-apply the current interior background to newly created case-interior elements
  applyInteriorBg(getInteriorBgId());
  // The offer strip doubles as the status line, so keep its case count current
  // every time the grid is rebuilt (a case opened, a new game, ...).
  refreshCaseCountStrip();
  // Randomizer Beta Test 2 marks cases on the buttons themselves, so the marks
  // have to be re-applied to the fresh buttons after every rebuild.
  refreshRandomizer2();
}

export function renderBoard() {
  dom.boardColLow.innerHTML = '';
  dom.boardColHigh.innerHTML = '';
  const boardEl = dom.boardColLow.closest('.board');
  const boardSquareWidth = Math.max(7, ...game.amounts.map(({ value }) =>
    isPrizeText(value) ? 0 : formatNumber(value).replace(/,/g, '').length
  ));
  boardEl.classList.toggle('board-squares-wide', boardSquareWidth > 7);
  game.boardRowEls = {};
  const withIndex = game.amounts.map((a, i) => ({ ...a, idx: i }));
  // A prize name (TRUCK, NOTHING) has no amount to sort on, so the money keeps
  // its usual ladder and the names trail after it, in the order they were
  // entered.
  withIndex.sort((a, b) => {
    const aText = isPrizeText(a.value);
    const bText = isPrizeText(b.value);
    if (aText !== bText) return aText ? 1 : -1;
    if (aText) return a.idx - b.idx;
    return a.value - b.value || a.idx - b.idx;
  });
  const mid = Math.ceil(withIndex.length / 2);
  const low = withIndex.slice(0, mid);
  const high = withIndex.slice(mid);

  function buildRow(item) {
    const row = document.createElement('div');
    row.className = 'amount-row';
    row.dataset.idx = item.idx;
    const squares = getBoardBgId() === 'squares';
    if (squares) {
      const removedValue = document.createElement('span');
      removedValue.className = 'removed-value';
      removedValue.textContent = fmtDisplayBoard(item.value);
      wrapValueSquares(removedValue, true);
      row.appendChild(removedValue);
    }
    if (game.editMode && !item.eliminated && game.state === 'setup') {
      // Free text: an amount, or a prize name like TRUCK / NOTHING.
      const input = document.createElement('input');
      input.type = 'text';
      input.value = item.value;
      input.addEventListener('change', commitEdit);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
      function commitEdit() {
        const v = parsePrizeInput(input.value);
        if (v !== null) {
          game.amounts[item.idx].value = v;
        } else {
          input.value = game.amounts[item.idx].value; // revert invalid input, don't touch the rest of the board
        }
        // NOTE: intentionally not calling renderBoard() here - rebuilding the whole
        // board on every single edit would destroy other inputs mid-interaction.
      }
      row.appendChild(input);
    } else if (game.showCurrencyBoard && !isPrizeText(item.value)) {
      const dollar = document.createElement('span');
      dollar.className = 'currency-sym';
      dollar.textContent = '$';
      const num = document.createElement('span');
      num.className = 'currency-num';
      num.textContent = formatNumber(item.value);
      if (squares) { wrapValueSquares(dollar); wrapValueSquares(num, true); }
      row.appendChild(dollar);
      row.appendChild(num);
    } else {
      const val = document.createElement('span');
      val.textContent = fmtDisplayBoard(item.value);
      if (squares) wrapValueSquares(val, true);
      row.appendChild(val);
    }
    game.boardRowEls[item.idx] = row;
    return row;
  }
  low.forEach(item => dom.boardColLow.appendChild(buildRow(item)));
  high.forEach(item => dom.boardColHigh.appendChild(buildRow(item)));
  equalizeRowWidths();
  fitWordPlates();

  const rowsByValue = new Map();
  game.amounts.forEach((amount, idx) => {
    if (!rowsByValue.has(amount.value)) rowsByValue.set(amount.value, []);
    rowsByValue.get(amount.value).push({ idx, row: game.boardRowEls[idx] });
  });
  for (const rows of rowsByValue.values()) {
    const eliminatedCount = rows.filter(({ idx }) => game.amounts[idx].eliminated).length;
    rows.sort(compareBoardRowsInRevealOrder);
    rows.slice(0, eliminatedCount).forEach(({ row }) => {
      row.classList.add('eliminated');
      row.querySelector('.removed-value')?.classList.add('visible');
    });
  }
}

function compareBoardRowsInRevealOrder(a, b) {
  const aColumn = a.row.parentElement === dom.boardColLow ? 0 : 1;
  const bColumn = b.row.parentElement === dom.boardColLow ? 0 : 1;
  if (aColumn !== bColumn) return aColumn - bColumn;
  return a.row.getBoundingClientRect().top - b.row.getBoundingClientRect().top;
}

function equalizeRowWidths() {
  const rows = Object.values(game.boardRowEls);
  if (rows.length === 0) return;
  rows.forEach(r => { r.style.width = ''; });
  let maxWidth = 0;
  rows.forEach(r => { maxWidth = Math.max(maxWidth, r.offsetWidth); });
  rows.forEach(r => { r.style.width = maxWidth + 'px'; });
}

/** Animate a single board value being crossed off. */
export function eliminateBoardValue(idx) {
  const value = game.amounts[idx].value;
  const matchingRows = game.amounts
    .map((amount, rowIdx) => ({ amount, row: game.boardRowEls[rowIdx] }))
    .filter(({ amount, row }) => amount.value === value && row &&
      !row.classList.contains('eliminated') && !row.classList.contains('eliminating'));
  matchingRows.sort(compareBoardRowsInRevealOrder);
  const el = matchingRows[0]?.row || game.boardRowEls[idx];
  if (!el) return;
  el.classList.add('eliminating');
  if (getBoardBgId() === 'squares') {
    setTimeout(() => {
      el.classList.add('squares-flip-complete');
    }, 680);
    setTimeout(() => {
      el.classList.add('squares-after-glow');
    }, 1400);
  }
  boardEliminateSound(game.amounts[idx].value);
  setTimeout(() => {
    el.classList.remove('eliminating');
    el.classList.add('eliminated');
  }, 1750);
}

export function updateToolbar() {
  const preGame = (game.state === 'setup' && game.yourCase === null);
  dom.editToggle.disabled = !preGame || game.editMode;
  dom.editToggle.style.display = game.editMode ? 'none' : '';
  dom.saveValuesBtn.style.display = game.editMode ? '' : 'none';
  dom.shuffleBtn.disabled = !preGame;
  dom.resetValuesBtn.disabled = !preGame;
  if (!preGame && game.editMode) {
    game.editMode = false;
    dom.editToggle.textContent = '✎';
  }
}

/** Washes the whole case table's shelf rails a single solid color the moment
 *  a case value is revealed: all red when the elimination was bad news, all
 *  yellow when it was good news. `isDanger` carries the caller's verdict, which
 *  is judged against the amounts still on the board; when it is omitted the
 *  rails fall back to the plain $100K tier. The wash holds until the reveal is
 *  dismissed — the Continue button in manual mode, or the end of the stage
 *  animation otherwise — so the result stays readable instead of vanishing on a
 *  timer. The gradient loops keep running underneath, so the rails resume
 *  seamlessly once it lifts. */
export function flashTableShelves(value, isDanger) {
  dom.caseGrid.classList.remove('shelf-red-all', 'shelf-flash-yellow');
  const danger = typeof isDanger === 'boolean' ? isDanger : value >= 100000;
  if (danger) {
    dom.caseGrid.classList.add('shelf-red-all');
  } else {
    dom.caseGrid.classList.add('shelf-flash-yellow');
  }
}

export function clearShelfFlash() {
  dom.caseGrid.classList.remove('shelf-red-all', 'shelf-flash-yellow');
}

let shelfBlinkTimers = [];
/** Two quick washes of yellow over the shelf rails, fired while the banker's
 *  offer flips into its container. The class is toggled on/off rather than
 *  animated so the rails drop straight back to their own gradient between
 *  flashes; calling it again continues the blinking. */
export function blinkTableShelves() {
  shelfBlinkTimers.forEach(clearTimeout);
  shelfBlinkTimers = [];
  const toggle = (on, delay) => {
    shelfBlinkTimers.push(setTimeout(() => {
      dom.caseGrid.classList.toggle('shelf-blink-yellow', on);
    }, delay));
  };
  toggle(true, 0);
  toggle(false, 130);
  toggle(true, 210);
  toggle(false, 340);
}
