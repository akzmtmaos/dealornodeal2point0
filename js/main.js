// ============================================
// Main — Entry Point
// Imports all modules and starts the game
// ============================================

// Import all modules (side effects wire up event listeners)
import './settings.js?v=133';
import './toolbar.js?v=130';
import './banker.js?v=136';
import './counter.js?v=125';
import './prize-board.js?v=133';
import './suggest.js?v=131';
import './randomizer2.js?v=20';
import './customization.js?v=145';

// Import init for startup
import { game, dom } from './game.js?v=124';
import { initValues, newGame } from './init.js?v=128';
import { initModels } from './models.js?v=23';
import { initWheel } from './wheel.js?v=28';
import { initColorController } from './color-controller.js?v=20';
import { renderGrid } from './render.js?v=133';

// ---- Go ----
dom.caseCountInput.value = dom.caseCountInput.defaultValue;
// Models load first so the very first grid render already has its pictures.
initModels();
initWheel();
// Colours first, so the very first paint is already in the chosen room.
initColorController();
initValues();
newGame();

// Model pictures live in their own module; it asks for a repaint through this
// event so it never has to import the renderer back.
document.addEventListener('dnd:models-changed', () => renderGrid());

// ---- Your Case: the size of a case on the shelf ----
// The slot shows the same briefcase the table does, so it copies the measured
// width of an actual shelf case — Custom Models narrows the table cases, a big
// case count packs them tighter — and the case face's own ratio gives the
// matching height. Every grid rebuild re-measures, so the two always agree.
function syncYourCaseSize() {
  const first = dom.caseGrid.querySelector('.case-row .briefcase');
  const width = first ? first.getBoundingClientRect().width : 0;
  if (!width) return;
  dom.yourCaseHolder.style.width = width + 'px';
}
syncYourCaseSize();
new MutationObserver(syncYourCaseSize).observe(dom.caseGrid, { childList: true });
let yourCaseResizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(yourCaseResizeTimer);
  yourCaseResizeTimer = setTimeout(syncYourCaseSize, 200);
});

// How many cases fit per row with the picture squares depends on the width, so a
// resize re-plans the grid (never mid-reveal, which would cut the animation).
let modelResizeTimer = null;
window.addEventListener('resize', () => {
  if (!game.customModels) return;
  clearTimeout(modelResizeTimer);
  modelResizeTimer = setTimeout(() => {
    if (game.state !== 'revealing') renderGrid();
  }, 200);
});
