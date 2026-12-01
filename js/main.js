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
// size of a shelf case — Custom Models narrows the table cases, a big case count
// packs them tighter. Rows can differ by a few pixels (a staggered row packs one
// more case into the same width), and the slot has to read as the same case as
// the table, so it takes the biggest one on the shelf and copies its width and
// height outright instead of deriving the height from a ratio. Every grid
// rebuild re-measures, so the two always agree.
//
// The slot runs a touch larger than the table: a case packed between a shelf and
// its neighbours reads bigger than the same case standing alone in empty space,
// so a 1:1 copy looked smaller than the table even with identical pixels.
const YOUR_CASE_SCALE = 1.2;

function syncYourCaseSize() {
  let width = 0;
  let height = 0;
  dom.caseGrid.querySelectorAll('.case-row .briefcase').forEach((el) => {
    if (el.offsetWidth > width) {
      width = el.offsetWidth;
      height = el.offsetHeight;
    }
  });
  if (!width) return;
  dom.yourCaseHolder.style.width = Math.round(width * YOUR_CASE_SCALE) + 'px';
  dom.yourCaseHolder.style.height = Math.round(height * YOUR_CASE_SCALE) + 'px';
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
