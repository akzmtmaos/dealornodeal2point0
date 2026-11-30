// ============================================
// Custom Models — a picture square beside each briefcase
// ============================================
/* Each case can carry its own model picture, shown in a small square to the
   right of the briefcase. Nothing is set by default, so the squares start as
   empty placeholders; pictures are added from the 🖼️ button in the bottom dock,
   either by pasting an image link or by copying an image and pressing Ctrl+V on
   a row. Pasted images are shrunk to a thumbnail data URL so a full set still
   fits comfortably in localStorage. */
import { game, dom } from './game.js?v=124';
import { logEvent } from './helpers.js?v=142';

const STORAGE_KEY = 'dnd_model_images';
const THUMB_SIZE = 96;          // pasted pictures are cropped to this square
const STORE_BUDGET = 2_000_000; // rough character budget for all data URLs

let images = {};        // { [caseNumber]: url } — the picture given to each row
let enabled = false;
let disableFixed = false; // "Disable Fixed Case Model"
let dealt = null;        // { [caseNumber]: url } — the shuffled deal, built on demand

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    enabled = !!raw.enabled;
    disableFixed = !!raw.disableFixed;
    images = raw.images && typeof raw.images === 'object' ? raw.images : {};
  } catch (e) {
    enabled = false;
    disableFixed = false;
    images = {};
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ enabled, disableFixed, images }));
  } catch (e) {
    logEvent('Could not save the model pictures — browser storage is full.');
  }
}

/**
 * Deals the pictures to random cases, so no picture is tied to the number it was
 * added to. Called on a new game, when a picture changes and when the setting is
 * switched on, so a deal stays steady for the whole game it belongs to.
 */
export function reshuffleModels() {
  dealt = null;
  if (!disableFixed) return;
  const pool = Object.values(images).filter(Boolean);
  if (!pool.length) return;

  // Fisher–Yates on both decks: which pictures, and which case numbers get one.
  const shuffle = (list) => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const pictures = shuffle(pool);
  const caseNumbers = shuffle(Array.from({ length: Math.max(0, game.caseCount) }, (_, i) => i + 1));
  dealt = {};
  pictures.forEach((url, i) => {
    if (i < caseNumbers.length) dealt[String(caseNumbers[i])] = url;
  });
}

/** Picture shown beside a case, or null for the empty placeholder. */
export function getModelImage(n) {
  if (disableFixed) {
    if (!dealt) reshuffleModels();
    return (dealt && dealt[String(n)]) || null;
  }
  return images[String(n)] || null;
}

/** Picture as added on a panel row (the row keeps the case number the user chose). */
export function getModelSourceImage(n) {
  return images[String(n)] || null;
}

export function isFixedCaseModelDisabled() {
  return disableFixed;
}

/** Turns the "Disable Fixed Case Model" setting on/off and re-deals the pictures. */
export function setFixedCaseModelDisabled(value) {
  disableFixed = !!value;
  if (dom.disableFixedModelToggle) dom.disableFixedModelToggle.checked = disableFixed;
  applyRandomHint();
  persist();
  reshuffleModels();
  document.dispatchEvent(new CustomEvent('dnd:models-changed'));
}

/** Shows the "pictures are random" note in the models panel. */
function applyRandomHint() {
  if (dom.modelsRandomHint) dom.modelsRandomHint.style.display = disableFixed ? '' : 'none';
}

export function isModelsEnabled() {
  return enabled;
}

/** Turns the feature on/off, keeps the settings checkbox in step and repaints. */
export function setModelsEnabled(value) {
  enabled = !!value;
  game.customModels = enabled;
  if (dom.customModelsToggle) dom.customModelsToggle.checked = enabled;
  persist();
  document.dispatchEvent(new CustomEvent('dnd:models-changed'));
}

function setImage(n, url) {
  const key = String(n);
  if (!url) {
    delete images[key];
  } else {
    const total = Object.values(images).reduce((sum, v) => sum + String(v).length, 0);
    const previous = String(images[key] || '').length;
    if (total - previous + url.length > STORE_BUDGET) {
      logEvent('Picture skipped — the model pictures are out of storage space.');
      return;
    }
    images[key] = url;
  }
  persist();
  // The pool changed, so a random deal no longer matches it.
  reshuffleModels();
  document.dispatchEvent(new CustomEvent('dnd:models-changed'));
  updateRow(n);
}

/* ---------- Panel ---------- */
/* One row per case: number, the square preview, an image-link field and a clear
   button. The rows are rebuilt from the current case count each time the panel
   opens, so changing the number of briefcases never leaves stale rows. */

function rowFor(n) {
  const row = document.createElement('div');
  row.className = 'model-row';
  row.dataset.case = n;
  row.innerHTML = `
    <span class="model-row-num">#${n}</span>
    <span class="model-preview" data-preview="${n}"></span>
    <input class="model-url" type="url" inputmode="url" placeholder="Paste an image link…" data-url="${n}">
    <button class="model-clear" type="button" title="Remove picture" data-clear="${n}">✕</button>
  `;
  const input = row.querySelector('input');
  // Rows always show the picture added to that row, even while the board deals
  // them out to random cases.
  input.value = getModelSourceImage(n) || '';

  let debounce = null;
  input.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => setImage(n, input.value.trim()), 300);
  });

  // A copied image wins over an image link: crop it into a thumbnail.
  input.addEventListener('paste', (e) => {
    const item = e.clipboardData && [...e.clipboardData.items].find(i => i.type.startsWith('image/'));
    if (!item) return; // plain text paste falls through to the link handler
    e.preventDefault();
    const file = item.getAsFile();
    if (file) shrinkToThumbnail(file, (url) => setImage(n, url));
  });

  row.querySelector('[data-clear]').addEventListener('click', () => {
    input.value = '';
    setImage(n, null);
  });

  return row;
}

/** Redraws one row's square (and its link field) after a change. */
function updateRow(n) {
  if (!dom.modelsList) return;
  const row = dom.modelsList.querySelector(`.model-row[data-case="${n}"]`);
  if (!row) return;
  const url = getModelSourceImage(n);
  const preview = row.querySelector('.model-preview');
  if (preview) {
    preview.style.backgroundImage = url ? `url("${url}")` : '';
    preview.classList.toggle('has-image', !!url);
  }
  const input = row.querySelector('input');
  if (input && url && url.startsWith('data:') && input.value !== url) input.value = '';
}

function buildRows() {
  if (!dom.modelsList) return;
  dom.modelsList.innerHTML = '';
  for (let n = 1; n <= game.caseCount; n++) {
    const row = rowFor(n);
    dom.modelsList.appendChild(row);
    updateRow(n);
    const preview = row.querySelector('.model-preview');
    const url = getModelSourceImage(n);
    if (preview) {
      preview.style.backgroundImage = url ? `url("${url}")` : '';
      preview.classList.toggle('has-image', !!url);
    }
  }
}

/* ---------- Saved kits ---------- */
/* A kit is a snapshot of the whole set of pictures, kept under a name. Saving
   the current batch leaves it in the shelf, "New batch" empties the rows so the
   next set can be built from scratch, and Load swaps a saved kit back in. Each
   kit holds a full copy of the images map, so loading never depends on whatever
   the rows happen to contain at the time. */
const KITS_KEY = 'dnd_model_kits';
const KIT_BUDGET = 4_000_000; // rough character budget across every saved kit
const MAX_KITS = 20;

let kits = [];

function loadKits() {
  try {
    const raw = JSON.parse(localStorage.getItem(KITS_KEY) || '[]');
    kits = Array.isArray(raw)
      ? raw.filter(k => k && typeof k.name === 'string' && k.images && typeof k.images === 'object')
      : [];
  } catch (e) {
    kits = [];
  }
}

function persistKits() {
  try {
    localStorage.setItem(KITS_KEY, JSON.stringify(kits));
    return true;
  } catch (e) {
    logEvent('Could not save the kit — browser storage is full.');
    return false;
  }
}

function countPictures(list) {
  return Object.values(list || {}).filter(Boolean).length;
}

const kitNameEl = () => document.getElementById('modelKitName');
const kitListEl = () => document.getElementById('modelKitsList');
const kitGridEl = () => document.getElementById('modelKitsGrid');
const kitPanelEl = () => document.getElementById('modelKitsPanel');

/** True when a kit's pictures are exactly the ones on the rows right now. */
function isKitLoaded(kit) {
  const kitUrls = kit.images || {};
  const keys = Object.keys(images);
  if (keys.length !== Object.keys(kitUrls).length) return false;
  return keys.every(key => images[key] === kitUrls[key]);
}

/** Redraws the shelf of saved kits (hidden while nothing is saved). */
function refreshKitsUI() {
  renderKitsPanel();
  const list = kitListEl();
  if (!list) return;
  list.innerHTML = '';
  kits.forEach(kit => {
    const row = document.createElement('div');
    row.className = 'model-kit-row';
    const label = document.createElement('span');
    label.className = 'model-kit-label';
    label.textContent = kit.name;
    const count = document.createElement('span');
    count.className = 'model-kit-count';
    count.textContent = countPictures(kit.images);
    const loadBtn = document.createElement('button');
    loadBtn.className = 'model-kit-btn';
    loadBtn.type = 'button';
    loadBtn.dataset.load = kit.id;
    loadBtn.textContent = 'Load';
    const delBtn = document.createElement('button');
    delBtn.className = 'model-kit-del';
    delBtn.type = 'button';
    delBtn.title = 'Delete kit';
    delBtn.dataset.del = kit.id;
    delBtn.textContent = '✕';
    row.append(label, count, loadBtn, delBtn);
    list.appendChild(row);
  });
  list.style.display = kits.length ? '' : 'none';
}

/* ---------- Kits view ---------- */
/* The View kits button opens this card: one tile per saved kit, with a strip of
   picture previews, the name and its picture count. Clicking a tile loads that
   batch onto the rows and closes the view; the tile showing the batch already
   on the rows reads "Loaded". */
const KIT_PREVIEWS = 4;

function renderKitsPanel() {
  const grid = kitGridEl();
  if (!grid) return;
  grid.innerHTML = '';
  kits.forEach(kit => {
    const urls = Object.values(kit.images || {}).filter(Boolean);
    const loaded = isKitLoaded(kit);
    const card = document.createElement('div');
    card.className = 'kit-card' + (loaded ? ' is-active' : '');
    card.dataset.kit = kit.id;
    card.setAttribute('role', 'button');
    card.tabIndex = 0;

    const thumbs = document.createElement('div');
    thumbs.className = 'kit-thumbs';
    urls.slice(0, KIT_PREVIEWS).forEach(url => {
      const thumb = document.createElement('span');
      thumb.className = 'kit-thumb';
      thumb.style.backgroundImage = `url("${url}")`;
      thumbs.appendChild(thumb);
    });
    if (urls.length > KIT_PREVIEWS) {
      const more = document.createElement('span');
      more.className = 'kit-thumb-more';
      more.textContent = `+${urls.length - KIT_PREVIEWS}`;
      thumbs.appendChild(more);
    }
    if (!urls.length) {
      const empty = document.createElement('span');
      empty.className = 'kit-thumb';
      thumbs.appendChild(empty);
    }

    const foot = document.createElement('div');
    foot.className = 'kit-card-foot';
    const name = document.createElement('span');
    name.className = 'kit-name';
    name.textContent = kit.name;
    name.title = kit.name;
    const meta = document.createElement('span');
    meta.className = 'kit-meta';
    meta.textContent = loaded ? 'Loaded' : `${urls.length} · Load`;
    foot.append(name, meta);

    const del = document.createElement('button');
    del.className = 'kit-del';
    del.type = 'button';
    del.title = 'Delete kit';
    del.dataset.del = kit.id;
    del.textContent = '✕';

    card.append(thumbs, foot, del);
    grid.appendChild(card);
  });
  const empty = document.getElementById('modelKitsEmpty');
  if (empty) empty.style.display = kits.length ? 'none' : '';
}

function openKitsPanel() {
  const panel = kitPanelEl();
  if (!panel) return;
  renderKitsPanel();
  panel.style.display = 'flex';
}

function closeKitsPanel() {
  const panel = kitPanelEl();
  if (panel) panel.style.display = 'none';
}

/** Saves the current pictures under the typed name (or "Kit N" when blank).
 *  A name already in the shelf is overwritten, so re-saving a kit is a tap. */
function saveKit() {
  const pictures = countPictures(images);
  if (!pictures) {
    logEvent('Add a picture before saving a kit.');
    return;
  }
  const nameEl = kitNameEl();
  const typed = nameEl ? nameEl.value.trim() : '';
  const name = typed || `Kit ${kits.length + 1}`;
  const snapshot = { ...images };
  const existing = kits.find(k => k.name.toLowerCase() === name.toLowerCase());
  if (!existing && kits.length >= MAX_KITS) {
    logEvent(`Only ${MAX_KITS} kits can be saved — delete one first.`);
    return;
  }
  // Every kit stores a full copy of the pictures, so the shelf gets its own
  // budget on top of the live rows' one.
  const used = kits.reduce((sum, k) => (k === existing ? sum : sum + JSON.stringify(k.images).length), 0);
  if (used + JSON.stringify(snapshot).length > KIT_BUDGET) {
    logEvent('Kit not saved — the saved kits are out of storage space.');
    return;
  }
  if (existing) {
    existing.images = snapshot;
    existing.savedAt = new Date().toISOString();
  } else {
    kits.push({
      id: 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name,
      images: snapshot,
      savedAt: new Date().toISOString(),
    });
  }
  // On a full storage the shelf falls back to whatever really got written.
  if (!persistKits()) loadKits();
  if (nameEl) nameEl.value = '';
  refreshKitsUI();
  logEvent(existing
    ? `Kit "${name}" updated with ${pictures} picture${pictures === 1 ? '' : 's'}.`
    : `Kit "${name}" saved with ${pictures} picture${pictures === 1 ? '' : 's'}.`);
}

/** Swaps a saved kit's pictures in as the live set. */
function loadKit(id) {
  const kit = kits.find(k => k.id === id);
  if (!kit) return;
  images = { ...kit.images };
  persist();
  reshuffleModels();
  document.dispatchEvent(new CustomEvent('dnd:models-changed'));
  buildRows();
  refreshKitsUI();
  logEvent(`Kit "${kit.name}" loaded.`);
}

function deleteKit(id) {
  const index = kits.findIndex(k => k.id === id);
  if (index === -1) return;
  const [gone] = kits.splice(index, 1);
  if (!persistKits()) loadKits();
  refreshKitsUI();
  logEvent(`Kit "${gone.name}" deleted.`);
}

/** Empties the rows for a fresh set; the saved kits stay in the shelf. */
function startNewBatch() {
  images = {};
  persist();
  reshuffleModels();
  document.dispatchEvent(new CustomEvent('dnd:models-changed'));
  buildRows();
  refreshKitsUI();
  logEvent('New empty batch ready — the saved kits are untouched.');
}

function openPanel() {
  if (!dom.modelsPanel) return;
  // Opening the panel is the point of the feature, so it switches itself on.
  if (!enabled) setModelsEnabled(true);
  buildRows();
  refreshKitsUI();
  dom.modelsPanel.style.display = 'flex';
}

function closePanel() {
  if (dom.modelsPanel) dom.modelsPanel.style.display = 'none';
}

/* ---------- Images ---------- */
/** Centre-crops a copied image to a small square data URL. */
function shrinkToThumbnail(file, done) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = THUMB_SIZE;
        canvas.height = THUMB_SIZE;
        const ctx = canvas.getContext('2d');
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, THUMB_SIZE, THUMB_SIZE);
        done(canvas.toDataURL('image/jpeg', 0.82));
      } catch (e) {
        done(String(reader.result));
      }
    };
    img.onerror = () => done('');
    img.src = String(reader.result);
  };
  reader.onerror = () => done('');
  reader.readAsDataURL(file);
}

/* ---------- Wiring ---------- */
export function initModels() {
  load();
  loadKits();
  game.customModels = enabled;
  if (dom.customModelsToggle) dom.customModelsToggle.checked = enabled;
  if (dom.disableFixedModelToggle) dom.disableFixedModelToggle.checked = disableFixed;
  applyRandomHint();
  reshuffleModels();

  if (dom.modelsBtn) dom.modelsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (dom.modelsPanel.style.display === 'flex') closePanel();
    else openPanel();
  });
  if (dom.closeModelsBtn) dom.closeModelsBtn.addEventListener('click', closePanel);

  // Saved kits: save the live set, load a shelf entry back, or start empty.
  refreshKitsUI();
  const kitName = kitNameEl();
  if (kitName) {
    kitName.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      saveKit();
    });
  }
  const kitSaveBtn = document.getElementById('modelKitSaveBtn');
  if (kitSaveBtn) kitSaveBtn.addEventListener('click', saveKit);
  const kitNewBtn = document.getElementById('modelKitNewBtn');
  if (kitNewBtn) kitNewBtn.addEventListener('click', startNewBatch);
  const kitViewBtn = document.getElementById('modelKitViewBtn');
  if (kitViewBtn) kitViewBtn.addEventListener('click', openKitsPanel);
  const kitsCloseBtn = document.getElementById('closeModelKitsBtn');
  if (kitsCloseBtn) kitsCloseBtn.addEventListener('click', closeKitsPanel);
  const kitGrid = kitGridEl();
  if (kitGrid) {
    const chooseKit = (card) => {
      loadKit(card.dataset.kit);
      closeKitsPanel();
    };
    kitGrid.addEventListener('click', (e) => {
      // These clicks redraw the cards, which unmounts the button that was hit;
      // keeping the event here stops the panels' outside-click handlers from
      // reading the now-detached target as a click outside their card.
      e.stopPropagation();
      const delBtn = e.target.closest('[data-del]');
      if (delBtn) { deleteKit(delBtn.dataset.del); return; }
      const card = e.target.closest('[data-kit]');
      if (card) chooseKit(card);
    });
    kitGrid.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest('[data-del]')) return;
      const card = e.target.closest('[data-kit]');
      if (!card) return;
      e.preventDefault();
      chooseKit(card);
    });
  }
  const kitList = kitListEl();
  if (kitList) kitList.addEventListener('click', (e) => {
    e.stopPropagation();
    const loadBtn = e.target.closest('[data-load]');
    if (loadBtn) { loadKit(loadBtn.dataset.load); return; }
    const delBtn = e.target.closest('[data-del]');
    if (delBtn) deleteKit(delBtn.dataset.del);
  });

  // Clicking anywhere outside the kits view closes it, like the other panels.
  document.addEventListener('click', (e) => {
    const panel = kitPanelEl();
    if (!panel || panel.style.display !== 'flex') return;
    if (e.target === kitViewBtn) return;
    if (panel.querySelector('.kits-card').contains(e.target)) return;
    closeKitsPanel();
  });

  // Clicking anywhere outside the card closes it, like the other panels.
  document.addEventListener('click', (e) => {
    if (dom.modelsPanel.style.display !== 'flex') return;
    // The kits view sits on top of this card; clicks in it are not "outside".
    const kitsPanel = kitPanelEl();
    if (kitsPanel && kitsPanel.contains(e.target)) return;
    if (e.target === dom.modelsBtn) return;
    if (dom.modelsPanel.querySelector('.models-card').contains(e.target)) return;
    closePanel();
  });
}
