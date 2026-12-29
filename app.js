'use strict';

const BETA = true;
const el = id => document.getElementById(id);
const langStorageKey = 'mind-map.language';
const language = el('language');
const helpDialog = el('helpDialog');
const mapsDialog = el('mapsDialog');
const exportDialog = el('exportDialog');
const toast = el('toast');
const canvasPane = el('canvasPane');
const stage = el('stage');
const linksLayer = el('linksLayer');
const nodesLayer = el('nodesLayer');
const outlinePane = el('outlinePane');
const outlineList = el('outlineList');
const searchBar = el('searchBar');
const searchInput = el('searchInput');

let toastTimer = 0;
function showToast(message, durationMs = 2000) {
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = String(message ?? '');
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    if (typeof toast.hidePopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    }
  }, durationMs);
}

// Language resolution (URL ?lang -> saved -> browser primary -> English)
let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(langStorageKey)); } catch {}
function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}
function tDict() {
  return messages[currentLang()] || messages.en;
}
function tr(key, vars) {
  let str = tDict()[key] ?? messages.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) str = str.replaceAll(`{${k}}`, String(v));
  }
  return str;
}

el('version').textContent = RELEASE + (BETA ? ' · Beta' : '');
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) {
  language.add(new Option(text.name, code));
}

// Offscreen measurer for crisp wrapping across CJK & Latin fonts
const measurer = document.createElement('div');
measurer.className = 'mm-measure';
measurer.setAttribute('aria-hidden', 'true');
document.body.appendChild(measurer);

function measureNodeBox(text, depth) {
  const isRoot = depth === 0;
  const isBranch = depth === 1;
  measurer.style.maxWidth = isRoot ? '260px' : isBranch ? '220px' : '206px';
  measurer.style.minWidth = isRoot ? '118px' : '72px';
  measurer.style.padding = isRoot ? '12px 22px' : isBranch ? '9px 16px' : '6px 12px';
  measurer.style.fontSize = isRoot ? '1.12rem' : isBranch ? '0.96rem' : '0.89rem';
  measurer.style.fontWeight = isRoot ? '700' : isBranch ? '600' : '500';
  measurer.textContent = (text && text.trim()) ? text : ' ';
  const rect = measurer.getBoundingClientRect();
  return {
    width: Math.max(isRoot ? 118 : 74, Math.ceil(rect.width) + 4),
    height: Math.max(isRoot ? 50 : isBranch ? 38 : 32, Math.ceil(rect.height) + 2)
  };
}

// Workspace State & History
let workspace = MindMapCore.loadWorkspace(currentLang()) || MindMapCore.createDefaultWorkspace(currentLang());
let selectedId = activeMap().root.id;
let editingId = null;
let editingOriginalText = '';
let lastLayout = null;
let undoStack = [];
let redoStack = [];
const MAX_HISTORY = 60;

// Viewport transform (pan & zoom)
let view = { x: 0, y: 0, scale: 1 };
let outlineOpen = false;
let searchQuery = '';
let searchMatches = [];
let searchCursor = 0;

function activeMap() {
  return workspace.maps.find(m => m.id === workspace.activeId) || workspace.maps[0];
}

function isMindMapEditing() {
  return unsaved || Boolean(editingId) || mapsDialog.open || exportDialog.open;
}

let saveRequested = false;
let saving = false;
let unsaved = false;
const settleStorage = () => new Promise(resolve => setTimeout(resolve, 15));

async function saveMaps() {
  saveRequested = unsaved = true;
  if (saving) return;
  saving = true;
  try {
    while (saveRequested) {
      await navigator.locks.request(MindMapCore.STORAGE_KEY, async () => {
        await settleStorage();
        saveRequested = false;
        const old = activeMap();
        const result = MindMapCore.saveWorkspace(workspace);
        unsaved = false;
        workspace = { activeId: result.activeId, maps: result.maps };
        if (old.root.id !== activeMap().root.id ||
            JSON.stringify(old.root) !== JSON.stringify(activeMap().root)) {
          selectedId = activeMap().root.id;
          resetHistory();
          renderAll(true);
        }
        if (mapsDialog.open) renderMapList();
        if (result.conflict) showToast(tr('versionsKept'), 5000);
        await settleStorage();
      });
    }
  } catch {
    showToast(tr('saveFailed'), 5200);
  } finally {
    saving = false;
  }
}

window.addEventListener('storage', event => {
  try {
    const change = MindMapCore.observeStorage(event);
    if (change === 'retry') saveMaps();
    else if (change) showToast(tr(change === 'removed' ? 'saveFailed' : 'tabChanged'), 4400);
  } catch { showToast(tr('saveFailed'), 5200); }
});
window.addEventListener('beforeunload', event => {
  if (!unsaved) return;
  event.preventDefault();
  event.returnValue = true;
});

function persist() {
  const m = activeMap();
  m.updatedAt = Date.now();
  m.title = (m.root.text || '').trim().replaceAll('\n', ' ').slice(0, 80) || tr('centralTopic');
  saveMaps();
}

function pushUndo() {
  const snap = { root: MindMapCore.clone(activeMap().root), selectedId };
  undoStack.push(snap);
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack = [];
  updateUndoButtons();
}

function resetHistory() {
  undoStack = [];
  redoStack = [];
  updateUndoButtons();
}

function updateUndoButtons() {
  el('undoBtn').disabled = undoStack.length === 0;
  el('redoBtn').disabled = redoStack.length === 0;
}

function markMapModified(map) {
  if (map.isSample) map.isSample = false;
}

// Localization & UI labels
function applyTranslations() {
  const code = currentLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.docTitle;
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';

  el('language').setAttribute('aria-label', t.language);
  el('help').setAttribute('aria-label', t.help);
  el('close').setAttribute('aria-label', t.close);
  el('mapsClose').setAttribute('aria-label', t.close);
  el('exportClose').setAttribute('aria-label', t.close);

  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (t[key] !== undefined) node.textContent = t[key];
  }
  for (const node of document.querySelectorAll('[data-title]')) {
    const key = node.dataset.title;
    if (t[key] !== undefined) node.title = t[key];
  }
  for (const node of document.querySelectorAll('[data-aria]')) {
    const key = node.dataset.aria;
    if (t[key] !== undefined) node.setAttribute('aria-label', t[key]);
  }
  for (const node of document.querySelectorAll('[data-placeholder]')) {
    const key = node.dataset.placeholder;
    if (t[key] !== undefined) node.setAttribute('placeholder', t[key]);
  }

  const fb = el('feedback');
  if (fb) {
    const params = new URLSearchParams({ app: 'mind-map', v: typeof RELEASE === 'string' ? RELEASE : '', lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }

  // If the sole open map is still the untouched default sample, localize it automatically for convenience.
  const m = activeMap();
  if (m && m.isSample && m.sampleKind === 'plan' && m.sampleLang !== (code === 'zh-TW' ? 'zh-TW' : 'en')) {
    const refreshed = MindMapCore.createSamplePlan(code);
    refreshed.id = m.id;
    const idx = workspace.maps.indexOf(m);
    if (idx !== -1) workspace.maps[idx] = refreshed;
    selectedId = refreshed.root.id;
    resetHistory();
    renderAll(true);
    return;
  }

  updateChrome();
}

function updateChrome() {
  const m = activeMap();
  const total = MindMapCore.countNodes(m.root);
  el('currentMapName').textContent = m.title;
  el('nodeStats').textContent = tr('nodesCount', { n: total });
  el('layoutSelect').value = m.layout;
  const anyExpanded = MindMapCore.hasAnyExpandedBranch(m.root);
  const foldSpan = el('toggleFoldAllBtn').querySelector('span');
  if (foldSpan) foldSpan.textContent = tr(anyExpanded ? 'btnFoldAll' : 'btnUnfoldAll');
  el('deleteNodeBtn').disabled = selectedId === m.root.id;
  updateUndoButtons();
}

// Canvas Rendering
function applyTransform() {
  stage.style.setProperty('--fold-hit', Math.min(54, 46 / view.scale) + 'px');
  stage.style.transform = `translate3d(${view.x.toFixed(1)}px, ${view.y.toFixed(1)}px, 0) scale(${view.scale.toFixed(3)})`;
  el('zoomFitBtn').textContent = `${Math.round(view.scale * 100)}%`;
}

function fitToView(animated = false, allowTiny = false) {
  if (!lastLayout) return;
  const cw = canvasPane.clientWidth;
  const ch = canvasPane.clientHeight;
  if (cw < 10 || ch < 10) return;
  const padX = cw < 600 ? 28 : 48;
  const padY = cw < 600 ? 44 : 48;
  const scaleX = (cw - padX) / Math.max(lastLayout.width, 1);
  const scaleY = (ch - padY) / Math.max(lastLayout.height, 1);
  const fitScale = Math.max(0.18, Math.min(1.18, Math.min(scaleX, scaleY)));
  // On narrow phone screens, keep initial view readable (>= 82%) centered on selected/root node instead of 23% ant text.
  if (!allowTiny && cw < 640 && fitScale < 0.82) {
    const targetScale = 0.85;
    view.scale = targetScale;
    const focusNode = lastLayout.nodes.find(n => n.id === selectedId) || lastLayout.nodes[0];
    if (focusNode) {
      view.x = cw / 2 - (focusNode.x + focusNode.width / 2) * targetScale;
      view.y = ch / 2 - (focusNode.y + focusNode.height / 2) * targetScale;
    } else {
      view.x = (cw - lastLayout.width * targetScale) / 2;
      view.y = (ch - lastLayout.height * targetScale) / 2;
    }
  } else {
    view.scale = fitScale;
    view.x = (cw - lastLayout.width * fitScale) / 2;
    view.y = (ch - lastLayout.height * fitScale) / 2;
  }
  if (animated) {
    stage.style.transition = 'transform 0.18s ease-out';
    setTimeout(() => { stage.style.transition = ''; }, 200);
  }
  applyTransform();
}

function ensureNodeVisible(nodeId) {
  if (!lastLayout) return;
  const placed = lastLayout.nodes.find(n => n.id === nodeId);
  if (!placed) return;
  const cw = canvasPane.clientWidth;
  const ch = canvasPane.clientHeight;
  const left = placed.x * view.scale + view.x;
  const right = (placed.x + placed.width) * view.scale + view.x;
  const top = placed.y * view.scale + view.y;
  const bottom = (placed.y + placed.height) * view.scale + view.y;
  const m = 48;
  let moved = false;
  if (left < m) { view.x += (m - left); moved = true; }
  else if (right > cw - m) { view.x -= (right - (cw - m)); moved = true; }
  if (top < m) { view.y += (m - top); moved = true; }
  else if (bottom > ch - m) { view.y -= (bottom - (ch - m)); moved = true; }
  if (moved) applyTransform();
}

function computeSearchMatches() {
  const q = searchQuery.trim().toLowerCase();
  searchMatches = [];
  if (!q) {
    el('searchCount').textContent = '';
    return;
  }
  const walk = node => {
    if (String(node.text || '').toLowerCase().includes(q)) searchMatches.push(node.id);
    for (const c of node.children || []) walk(c);
  };
  walk(activeMap().root);
  if (searchCursor >= searchMatches.length) searchCursor = 0;
  el('searchCount').textContent = searchMatches.length
    ? `${searchCursor + 1} / ${searchMatches.length}`
    : tr('noMatch');
}

function renderCanvas() {
  const m = activeMap();
  const layout = MindMapCore.computeLayout(m, measureNodeBox);
  lastLayout = layout;

  stage.style.width = layout.width + 'px';
  stage.style.height = layout.height + 'px';
  linksLayer.setAttribute('width', String(layout.width));
  linksLayer.setAttribute('height', String(layout.height));
  linksLayer.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);

  // Render SVG edges
  const svgNs = 'http://www.w3.org/2000/svg';
  const edgeFrag = document.createDocumentFragment();
  for (const e of layout.edges) {
    const path = document.createElementNS(svgNs, 'path');
    path.setAttribute('d', MindMapCore.edgePath(e));
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', e.color);
    path.setAttribute('stroke-width', e.depth === 1 ? '2.8' : e.depth === 2 ? '2' : '1.5');
    path.setAttribute('stroke-opacity', '0.78');
    path.setAttribute('stroke-linecap', 'round');
    edgeFrag.appendChild(path);
  }
  linksLayer.replaceChildren(edgeFrag);

  // Render HTML nodes
  const matchSet = new Set(searchMatches);
  const activeMatchId = searchMatches.length ? searchMatches[searchCursor] : null;
  const nodeFrag = document.createDocumentFragment();

  for (const n of layout.nodes) {
    const card = document.createElement('div');
    card.className = 'mm-node ' + (n.depth === 0 ? 'depth-0' : n.depth === 1 ? 'depth-1' : 'depth-deep');
    if (n.id === selectedId) card.classList.add('is-selected');
    if (matchSet.has(n.id)) card.classList.add('is-match');
    if (n.id === activeMatchId) card.classList.add('is-active-match');
    card.dataset.id = n.id;
    card.setAttribute('role', 'treeitem');
    card.setAttribute('aria-selected', n.id === selectedId ? 'true' : 'false');
    card.style.left = n.x + 'px';
    card.style.top = n.y + 'px';
    card.style.width = n.width + 'px';
    card.style.height = n.height + 'px';
    card.style.setProperty('--node-color', n.color);

    if (n.id === editingId) {
      card.classList.add('is-editing');
      const input = document.createElement('textarea');
      input.className = 'mm-node-input';
      input.value = n.text;
      input.rows = Math.max(1, n.text.split('\n').length);
      input.setAttribute('aria-label', n.text || tr('newTopic'));
      input.addEventListener('pointerdown', ev => ev.stopPropagation());
      input.addEventListener('input', () => {
        const info = MindMapCore.findNodeInfo(activeMap().root, n.id);
        if (info) {
          info.node.text = input.value;
          markMapModified(activeMap());
          const sz = measureNodeBox(input.value, n.depth);
          card.style.width = Math.max(n.width, sz.width) + 'px';
          card.style.height = Math.max(n.height, sz.height) + 'px';
        }
      });
      input.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
          ev.preventDefault();
          commitEdit(true);
        } else if (ev.key === 'Tab' && !ev.isComposing) {
          ev.preventDefault();
          commitEdit(true);
          addChildNode(selectedId);
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          cancelEdit();
        }
      });
      input.addEventListener('blur', () => {
        if (editingId === n.id) commitEdit(false);
      });
      card.appendChild(input);
      nodeFrag.appendChild(card);
    } else {
      const span = document.createElement('span');
      span.className = 'mm-node-label';
      span.textContent = n.text || ' ';
      card.appendChild(span);

      card.addEventListener('pointerdown', ev => {
        // Allow canvas pan if dragging far; otherwise click selects
        if (ev.button !== 0 && ev.pointerType === 'mouse') return;
        if (selectedId !== n.id) {
          selectNode(n.id, false);
        }
      });
      card.addEventListener('dblclick', ev => {
        ev.stopPropagation();
        startEdit(n.id, true);
      });
      nodeFrag.appendChild(card);
    }

    // Fold / Expand button on non-root nodes that have children
    if (n.depth > 0 && n.hasChildren) {
      const fold = document.createElement('button');
      fold.type = 'button';
      fold.className = 'mm-fold-btn' + (n.collapsed ? ' is-collapsed' : '');
      fold.style.setProperty('--node-color', n.color);
      fold.dataset.side = m.layout === 'org' ? 'bottom' : n.dir < 0 ? 'left' : 'right';
      if (m.layout === 'org') {
        fold.style.left = (n.cx - 12) + 'px';
        fold.style.top = (n.y + n.height - 6) + 'px';
      } else {
        fold.style.left = (n.dir < 0 ? n.x - 16 : n.x + n.width - 8) + 'px';
        fold.style.top = (n.cy - 12) + 'px';
      }
      fold.textContent = n.collapsed ? `+${n.descendantCount}` : '−';
      fold.setAttribute('aria-label', tr(n.collapsed ? 'expandAria' : 'foldAria'));
      fold.addEventListener('pointerdown', ev => ev.stopPropagation());
      fold.addEventListener('click', ev => {
        ev.stopPropagation();
        // Reflow may move an organisation branch by more than a screen.
        // Keep the tapped control under the pointer so it can be reopened.
        const before = fold.getBoundingClientRect();
        toggleFold(n.id);
        const next = [...nodesLayer.querySelectorAll('.mm-fold-btn')]
          .find(btn => btn.previousElementSibling?.dataset.id === n.id);
        if (next) {
          const after = next.getBoundingClientRect();
          view.x += before.left - after.left;
          view.y += before.top - after.top;
          applyTransform();
        }
      });
      nodeFrag.appendChild(fold);
    }
  }

  nodesLayer.replaceChildren(nodeFrag);

  if (editingId) {
    const activeInput = nodesLayer.querySelector('.mm-node-input');
    if (activeInput) {
      activeInput.focus({ preventScroll: true });
      activeInput.select();
    }
  }
  applyTransform();
}

function renderOutline() {
  if (!outlineOpen) return;
  const frag = document.createDocumentFragment();
  const root = activeMap().root;

  const walk = (node, depth, color) => {
    const row = document.createElement('div');
    row.className = 'outline-item' + (node.id === selectedId ? ' is-selected' : '');
    row.style.paddingInlineStart = (8 + depth * 18) + 'px';
    row.style.setProperty('--item-color', color);

    const dot = document.createElement('span');
    dot.className = 'outline-bullet';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'outline-input';
    input.value = node.text.replaceAll('\n', ' ');
    input.setAttribute('aria-label', node.text || tr('newTopic'));
    input.addEventListener('focus', () => {
      if (selectedId !== node.id) {
        selectedId = node.id;
        renderCanvas();
        updateChrome();
        for (const r of outlineList.querySelectorAll('.outline-item')) r.classList.remove('is-selected');
        row.classList.add('is-selected');
      }
    });
    input.addEventListener('input', () => {
      node.text = input.value;
      markMapModified(activeMap());
      persist();
      renderCanvas();
      updateChrome();
    });
    input.addEventListener('keydown', ev => {
      if (ev.key === 'Tab' && !ev.shiftKey && !ev.isComposing) {
        ev.preventDefault();
        addChildNode(node.id, true);
      } else if (ev.key === 'Enter' && !ev.isComposing) {
        ev.preventDefault();
        addSiblingNode(node.id, true);
      }
    });

    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'outline-add';
    add.textContent = '+';
    add.setAttribute('aria-label', tr('addChildAria'));
    add.onclick = () => addChildNode(node.id, true);

    row.append(dot, input, add);
    frag.appendChild(row);

    const kids = node.children || [];
    for (let i = 0; i < kids.length; i++) {
      const cColor = depth === 0 ? MindMapCore.BRANCH_COLORS[i % MindMapCore.BRANCH_COLORS.length] : color;
      walk(kids[i], depth + 1, cColor);
    }
  };

  walk(root, 0, MindMapCore.BRANCH_COLORS[0]);
  outlineList.replaceChildren(frag);
}

function renderAll(shouldFit = false) {
  computeSearchMatches();
  renderCanvas();
  renderOutline();
  updateChrome();
  if (shouldFit) fitToView(false);
}

// Node Operations
function selectNode(id, shouldScroll = true) {
  const info = MindMapCore.findNodeInfo(activeMap().root, id);
  if (!info) return;
  if (editingId && editingId !== id) commitEdit(false);
  selectedId = id;
  renderCanvas();
  renderOutline();
  updateChrome();
  if (shouldScroll) ensureNodeVisible(id);
}

function startEdit(id, focusOutline = false) {
  const info = MindMapCore.findNodeInfo(activeMap().root, id);
  if (!info) return;
  if (outlineOpen && focusOutline) {
    const idx = findOutlineInputIndex(id);
    const inputs = outlineList.querySelectorAll('.outline-input');
    if (inputs[idx]) {
      inputs[idx].focus();
      inputs[idx].select();
      return;
    }
  }
  editingId = id;
  editingOriginalText = info.node.text;
  renderCanvas();
}

function findOutlineInputIndex(id) {
  let idx = -1;
  let count = 0;
  const walk = node => {
    if (node.id === id) idx = count;
    count++;
    for (const c of node.children || []) walk(c);
  };
  walk(activeMap().root);
  return idx;
}

function commitEdit(refocusCanvas = true) {
  if (!editingId) return;
  const id = editingId;
  const info = MindMapCore.findNodeInfo(activeMap().root, id);
  editingId = null;
  if (info) {
    const trimmed = info.node.text.trim();
    if (!trimmed) {
      info.node.text = editingOriginalText || tr('newTopic');
    } else if (trimmed !== editingOriginalText) {
      markMapModified(activeMap());
      persist();
    }
  }
  renderAll(false);
  if (refocusCanvas) canvasPane.focus({ preventScroll: true });
}

function cancelEdit() {
  if (!editingId) return;
  const info = MindMapCore.findNodeInfo(activeMap().root, editingId);
  if (info) info.node.text = editingOriginalText;
  editingId = null;
  renderAll(false);
  canvasPane.focus({ preventScroll: true });
}

function addChildNode(parentId = selectedId, focusOutline = false) {
  if (editingId) commitEdit(false);
  const m = activeMap();
  const info = MindMapCore.findNodeInfo(m.root, parentId);
  if (!info) return;
  pushUndo();
  info.node.collapsed = false;
  const child = MindMapCore.makeNode(tr('newTopic'));
  info.node.children.push(child);
  markMapModified(m);
  selectedId = child.id;
  persist();
  renderAll(false);
  ensureNodeVisible(child.id);
  startEdit(child.id, focusOutline && outlineOpen);
}

function addSiblingNode(nodeId = selectedId, focusOutline = false) {
  if (editingId) commitEdit(false);
  const m = activeMap();
  const info = MindMapCore.findNodeInfo(m.root, nodeId);
  if (!info) return;
  if (!info.parent) {
    addChildNode(m.root.id, focusOutline);
    return;
  }
  pushUndo();
  const sibling = MindMapCore.makeNode(tr('newTopic'));
  info.parent.children.splice(info.index + 1, 0, sibling);
  markMapModified(m);
  selectedId = sibling.id;
  persist();
  renderAll(false);
  ensureNodeVisible(sibling.id);
  startEdit(sibling.id, focusOutline && outlineOpen);
}

function deleteSelectedNode() {
  if (editingId) cancelEdit();
  const m = activeMap();
  const info = MindMapCore.findNodeInfo(m.root, selectedId);
  if (!info) return;
  if (!info.parent) {
    showToast(tr('rootCannotDelete'));
    return;
  }
  pushUndo();
  const siblings = info.parent.children;
  siblings.splice(info.index, 1);
  selectedId = siblings[info.index]?.id || siblings[info.index - 1]?.id || info.parent.id;
  markMapModified(m);
  persist();
  renderAll(false);
  showToast(tr('nodeDeleted'));
}

function moveSibling(delta) {
  const m = activeMap();
  const info = MindMapCore.findNodeInfo(m.root, selectedId);
  if (!info || !info.parent) return;
  const nextIdx = info.index + delta;
  if (nextIdx < 0 || nextIdx >= info.parent.children.length) return;
  pushUndo();
  const arr = info.parent.children;
  const [moved] = arr.splice(info.index, 1);
  arr.splice(nextIdx, 0, moved);
  markMapModified(m);
  persist();
  renderAll(false);
  ensureNodeVisible(selectedId);
}

function toggleFold(nodeId = selectedId) {
  const m = activeMap();
  const info = MindMapCore.findNodeInfo(m.root, nodeId);
  if (!info || !info.parent || !info.node.children?.length) return;
  pushUndo();
  info.node.collapsed = !info.node.collapsed;
  persist();
  renderAll(false);
}

function toggleFoldAll() {
  const m = activeMap();
  const shouldCollapse = MindMapCore.hasAnyExpandedBranch(m.root);
  pushUndo();
  MindMapCore.setAllCollapsed(m.root, shouldCollapse);
  selectedId = m.root.id;
  persist();
  renderAll(true);
}

function undo() {
  if (!undoStack.length) return;
  if (editingId) editingId = null;
  redoStack.push({ root: MindMapCore.clone(activeMap().root), selectedId });
  const prev = undoStack.pop();
  activeMap().root = prev.root;
  selectedId = (prev.selectedId && MindMapCore.findNodeInfo(activeMap().root, prev.selectedId))
    ? prev.selectedId : activeMap().root.id;
  markMapModified(activeMap());
  persist();
  renderAll(false);
}

function redo() {
  if (!redoStack.length) return;
  if (editingId) editingId = null;
  undoStack.push({ root: MindMapCore.clone(activeMap().root), selectedId });
  const next = redoStack.pop();
  activeMap().root = next.root;
  selectedId = (next.selectedId && MindMapCore.findNodeInfo(activeMap().root, next.selectedId))
    ? next.selectedId : activeMap().root.id;
  markMapModified(activeMap());
  persist();
  renderAll(false);
}

// Spatial keyboard navigation between rendered node centers
function navigateByDirection(key) {
  if (!lastLayout) return;
  const current = lastLayout.nodes.find(n => n.id === selectedId);
  if (!current) return;
  const dxWant = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
  const dyWant = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0;
  let best = null;
  let bestScore = Infinity;

  for (const n of lastLayout.nodes) {
    if (n.id === current.id) continue;
    const dx = n.cx - current.cx;
    const dy = n.cy - current.cy;
    const proj = dx * dxWant + dy * dyWant;
    if (proj <= 6) continue;
    const perp = Math.abs(dx * dyWant - dy * dxWant);
    const score = proj + perp * 2.1;
    if (score < bestScore) {
      bestScore = score;
      best = n;
    }
  }
  if (best) selectNode(best.id, true);
}

// Zoom / Pan with pointer events (single-finger pan, two-finger pinch zoom)
const activePointers = new Map();
let panStart = null;
let pinchStart = null;

function zoomAt(clientX, clientY, factor) {
  const rect = canvasPane.getBoundingClientRect();
  const px = clientX - rect.left;
  const py = clientY - rect.top;
  const nextScale = Math.max(0.25, Math.min(2.6, view.scale * factor));
  const ratio = nextScale / view.scale;
  view.x = px - (px - view.x) * ratio;
  view.y = py - (py - view.y) * ratio;
  view.scale = nextScale;
  applyTransform();
}

canvasPane.addEventListener('pointerdown', ev => {
  if (ev.target.closest('.mm-fold-btn, .zoom-dock, .canvas-status, .mm-node-input')) return;
  activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (activePointers.size === 1) {
    panStart = { x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y, moved: false };
    pinchStart = null;
  } else if (activePointers.size === 2) {
    const pts = [...activePointers.values()];
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
    const midX = (pts[0].x + pts[1].x) / 2;
    const midY = (pts[0].y + pts[1].y) / 2;
    pinchStart = { dist, scale: view.scale, midX, midY, vx: view.x, vy: view.y };
    panStart = null;
  }
});

canvasPane.addEventListener('pointermove', ev => {
  if (!activePointers.has(ev.pointerId)) return;
  activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

  if (activePointers.size === 2 && pinchStart) {
    const pts = [...activePointers.values()];
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
    const rect = canvasPane.getBoundingClientRect();
    const px = pinchStart.midX - rect.left;
    const py = pinchStart.midY - rect.top;
    const nextScale = Math.max(0.25, Math.min(2.6, pinchStart.scale * (dist / pinchStart.dist)));
    const ratio = nextScale / pinchStart.scale;
    view.scale = nextScale;
    view.x = px - (px - pinchStart.vx) * ratio;
    view.y = py - (py - pinchStart.vy) * ratio;
    applyTransform();
    return;
  }

  if (panStart) {
    const dx = ev.clientX - panStart.x;
    const dy = ev.clientY - panStart.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      panStart.moved = true;
      canvasPane.classList.add('is-panning');
      view.x = panStart.vx + dx;
      view.y = panStart.vy + dy;
      applyTransform();
    }
  }
});

function endPointer(ev) {
  activePointers.delete(ev.pointerId);
  if (activePointers.size < 2) pinchStart = null;
  if (activePointers.size === 0) {
    panStart = null;
    canvasPane.classList.remove('is-panning');
  }
}
canvasPane.addEventListener('pointerup', endPointer);
canvasPane.addEventListener('pointercancel', endPointer);

canvasPane.addEventListener('wheel', ev => {
  ev.preventDefault();
  if (ev.ctrlKey || ev.metaKey || Math.abs(ev.deltaY) > Math.abs(ev.deltaX)) {
    const factor = ev.deltaY < 0 ? 1.1 : 0.91;
    zoomAt(ev.clientX, ev.clientY, factor);
  } else {
    view.x -= ev.deltaX;
    view.y -= ev.deltaY;
    applyTransform();
  }
}, { passive: false });

// Search
function openSearch() {
  searchBar.hidden = false;
  searchInput.focus();
  searchInput.select();
}

function closeSearch() {
  searchBar.hidden = true;
  searchQuery = '';
  searchInput.value = '';
  searchMatches = [];
  searchCursor = 0;
  renderCanvas();
}

function jumpSearch(step) {
  if (!searchMatches.length) return;
  searchCursor = (searchCursor + step + searchMatches.length) % searchMatches.length;
  const id = searchMatches[searchCursor];
  MindMapCore.expandAncestors(activeMap().root, id);
  selectedId = id;
  renderAll(false);
  ensureNodeVisible(id);
}

searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value;
  searchCursor = 0;
  computeSearchMatches();
  if (searchMatches.length) {
    const id = searchMatches[0];
    MindMapCore.expandAncestors(activeMap().root, id);
    selectedId = id;
    renderCanvas();
    ensureNodeVisible(id);
  } else {
    renderCanvas();
  }
});
searchInput.addEventListener('keydown', ev => {
  if (ev.key === 'Enter') {
    ev.preventDefault();
    jumpSearch(ev.shiftKey ? -1 : 1);
  } else if (ev.key === 'Escape') {
    ev.preventDefault();
    closeSearch();
    canvasPane.focus({ preventScroll: true });
  }
});

// Outline toggle
function setOutlineOpen(next) {
  outlineOpen = Boolean(next);
  outlinePane.hidden = !outlineOpen;
  el('outlineToggleBtn').setAttribute('aria-pressed', outlineOpen ? 'true' : 'false');
  el('mobOutlineBtn').setAttribute('aria-pressed', outlineOpen ? 'true' : 'false');
  if (outlineOpen) renderOutline();
  else fitToView(false);
}

// Download helper
function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.setAttribute('download', filename);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// Exporters (Watermark-free SVG / PNG / Markdown / JSON)
function buildCurrentSvg() {
  const m = activeMap();
  const layout = MindMapCore.computeLayout(m, measureNodeBox);
  return { svg: MindMapCore.toSvg(m, layout), layout, map: m };
}

function exportSvg() {
  const { svg, map } = buildCurrentSvg();
  triggerDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), MindMapCore.slugFilename(map.title, 'svg'));
  showToast(tr('exportedSvg'));
}

function exportPng() {
  const { svg, layout, map } = buildCurrentSvg();
  // Cap canvas area at <= 16MP to stay well within iOS Safari memory limits
  const maxPixels = 16000000;
  let scale = 2;
  if (layout.width * layout.height * scale * scale > maxPixels) {
    scale = Math.max(1, Math.floor(Math.sqrt(maxPixels / Math.max(1, layout.width * layout.height)) * 10) / 10);
  }
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(layout.width * scale));
      canvas.height = Math.max(1, Math.round(layout.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#f5f3ec';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, layout.width, layout.height);
      canvas.toBlob(blob => {
        URL.revokeObjectURL(url);
        if (!blob) {
          showToast(tr('exportPngFailed'));
          return;
        }
        triggerDownload(blob, MindMapCore.slugFilename(map.title, 'png'));
        showToast(tr('exportedPng'));
      }, 'image/png');
    } catch {
      URL.revokeObjectURL(url);
      showToast(tr('exportPngFailed'));
    }
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    showToast(tr('exportPngFailed'));
  };
  img.setAttribute('src', url);
}

function exportMarkdown() {
  const m = activeMap();
  const md = MindMapCore.toMarkdown(m);
  triggerDownload(new Blob([md], { type: 'text/markdown;charset=utf-8' }), MindMapCore.slugFilename(m.title, 'md'));
  showToast(tr('exportedMd'));
}

function exportCurrentJson() {
  const m = activeMap();
  const payload = JSON.stringify({ app: 'mind-map', exportedAt: new Date().toISOString(), map: m }, null, 2);
  triggerDownload(new Blob([payload], { type: 'application/json;charset=utf-8' }), MindMapCore.slugFilename(m.title, 'json'));
  showToast(tr('exportedJson'));
}

function exportAllJson() {
  const payload = JSON.stringify({
    app: 'mind-map',
    exportedAt: new Date().toISOString(),
    activeId: workspace.activeId,
    maps: workspace.maps
  }, null, 2);
  triggerDownload(new Blob([payload], { type: 'application/json;charset=utf-8' }), 'mind-map-backup.json');
  showToast(tr('exportedAllJson'));
}

function openExportDialog() {
  el('mdPreview').value = MindMapCore.toMarkdown(activeMap());
  exportDialog.showModal();
}

async function copyMarkdown() {
  const text = el('mdPreview').value;
  try {
    await navigator.clipboard.writeText(text);
    showToast(tr('copied'));
  } catch {
    el('mdPreview').focus();
    el('mdPreview').select();
    showToast(tr('copyFailed'));
  }
}

// Import JSON
function triggerImport() {
  const input = el('importFileInput');
  input.value = '';
  input.click();
}

el('importFileInput').addEventListener('change', async ev => {
  const file = ev.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const imported = MindMapCore.parseImportedJson(text);
    workspace.maps.unshift(...imported);
    workspace.activeId = imported[0].id;
    selectedId = imported[0].root.id;
    resetHistory();
    saveMaps();
    renderAll(true);
    if (mapsDialog.open) renderMapList();
    showToast(tr('importedCount', { n: imported.length }));
  } catch {
    showToast(tr('importFailed'));
  }
});

// Maps Manager Dialog (Unlimited Boards) with R143/R144 in-place 2-step delete confirmation
let pendingDeleteMapId = '';
let pendingDeleteTimer = 0;

function renderMapList() {
  const list = el('mapList');
  const frag = document.createDocumentFragment();
  for (const m of workspace.maps) {
    const li = document.createElement('li');
    li.className = 'map-row' + (m.id === workspace.activeId ? ' is-active' : '');

    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'map-row-main';
    const titleEl = document.createElement('span');
    titleEl.className = 'map-row-title';
    titleEl.textContent = m.title;
    const metaEl = document.createElement('span');
    metaEl.className = 'map-row-meta';
    const dateStr = new Date(m.updatedAt).toLocaleDateString(currentLang());
    metaEl.textContent = `${tr('nodesCount', { n: MindMapCore.countNodes(m.root) })} · ${dateStr}`;
    mainBtn.append(titleEl, metaEl);
    mainBtn.onclick = () => {
      switchMap(m.id);
      mapsDialog.close();
    };

    const actions = document.createElement('div');
    actions.className = 'map-row-actions';

    const dupBtn = document.createElement('button');
    dupBtn.type = 'button';
    dupBtn.textContent = tr('duplicateBtn');
    dupBtn.onclick = () => {
      const copy = MindMapCore.clone(m);
      copy.id = MindMapCore.makeId('m');
      copy.isSample = false;
      copy.updatedAt = Date.now();
      copy.title = tr('createdPrefix') + copy.title;
      MindMapCore.reassignIds(copy.root);
      workspace.maps.unshift(copy);
      workspace.activeId = copy.id;
      selectedId = copy.root.id;
      resetHistory();
      saveMaps();
      renderMapList();
      renderAll(true);
    };

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    const isArmed = pendingDeleteMapId === m.id;
    delBtn.className = 'delete-map' + (isArmed ? ' is-confirming' : '');
    delBtn.textContent = tr(isArmed ? 'confirmDeleteBtn' : 'deleteBtn');
    delBtn.onclick = () => {
      if (workspace.maps.length <= 1) {
        showToast(tr('keepOneMap'));
        return;
      }
      if (pendingDeleteMapId !== m.id) {
        clearTimeout(pendingDeleteTimer);
        pendingDeleteMapId = m.id;
        renderMapList();
        pendingDeleteTimer = setTimeout(() => {
          pendingDeleteMapId = '';
          if (mapsDialog.open) renderMapList();
        }, 3500);
        return;
      }
      clearTimeout(pendingDeleteTimer);
      pendingDeleteMapId = '';
      const idx = workspace.maps.indexOf(m);
      workspace.maps.splice(idx, 1);
      if (workspace.activeId === m.id) {
        workspace.activeId = workspace.maps[0].id;
        selectedId = workspace.maps[0].root.id;
        resetHistory();
      }
      saveMaps();
      renderMapList();
      renderAll(true);
      showToast(tr('mapDeleted'));
    };

    actions.append(dupBtn, delBtn);
    li.append(mainBtn, actions);
    frag.appendChild(li);
  }
  list.replaceChildren(frag);
}

function switchMap(id) {
  if (!workspace.maps.some(m => m.id === id)) return;
  editingId = null;
  workspace.activeId = id;
  selectedId = activeMap().root.id;
  resetHistory();
  saveMaps();
  renderAll(true);
}

function createMapFromFactory(factory) {
  const newMap = factory();
  workspace.maps.unshift(newMap);
  workspace.activeId = newMap.id;
  selectedId = newMap.root.id;
  resetHistory();
  saveMaps();
  mapsDialog.close();
  renderAll(true);
}

// Wire controls
el('mapsBtn').onclick = () => { renderMapList(); mapsDialog.showModal(); };
el('newBlankMapBtn').onclick = () => createMapFromFactory(() => MindMapCore.createBlankMap(tr('centralTopic')));
el('newStudyMapBtn').onclick = () => createMapFromFactory(() => MindMapCore.createSampleStudy(currentLang()));
el('newPlanMapBtn').onclick = () => createMapFromFactory(() => {
  const m = MindMapCore.createSamplePlan(currentLang());
  m.isSample = false;
  return m;
});
el('backupAllBtn').onclick = exportAllJson;
el('importJsonBtn').onclick = triggerImport;

el('addChildBtn').onclick = () => addChildNode();
el('addSiblingBtn').onclick = () => addSiblingNode();
el('deleteNodeBtn').onclick = () => deleteSelectedNode();
el('undoBtn').onclick = undo;
el('redoBtn').onclick = redo;
el('layoutSelect').onchange = ev => {
  activeMap().layout = ev.target.value;
  persist();
  renderAll(true);
};
el('toggleFoldAllBtn').onclick = toggleFoldAll;
el('searchToggleBtn').onclick = () => searchBar.hidden ? openSearch() : closeSearch();
el('searchPrevBtn').onclick = () => jumpSearch(-1);
el('searchNextBtn').onclick = () => jumpSearch(1);
el('searchCloseBtn').onclick = closeSearch;
el('outlineToggleBtn').onclick = () => setOutlineOpen(!outlineOpen);
el('outlineCloseBtn').onclick = () => setOutlineOpen(false);
el('exportBtn').onclick = openExportDialog;

el('exportSvgBtn').onclick = exportSvg;
el('exportPngBtn').onclick = exportPng;
el('exportMdBtn').onclick = exportMarkdown;
el('exportJsonBtn').onclick = exportCurrentJson;
el('exportAllJsonBtn').onclick = exportAllJson;
el('exportImportJsonBtn').onclick = triggerImport;
el('copyMdBtn').onclick = copyMarkdown;

el('helpBackupAllBtn').onclick = exportAllJson;
el('helpImportJsonBtn').onclick = triggerImport;

el('zoomOutBtn').onclick = () => {
  const rect = canvasPane.getBoundingClientRect();
  zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 0.85);
};
el('zoomInBtn').onclick = () => {
  const rect = canvasPane.getBoundingClientRect();
  zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 1.18);
};
el('zoomFitBtn').onclick = () => fitToView(true, true);

async function shareToolLink() {
  const url = 'https://peterkuo.github.io/mind-map/';
  if (navigator.share) {
    try {
      await navigator.share({ title: tr('appName'), url });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      showToast(tr('copiedToolLink'));
      return;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    showToast(ok ? tr('copiedToolLink') : tr('copyFailed'));
  } catch {
    showToast(tr('copyFailed'));
  }
}
el('shareToolBtn').onclick = shareToolLink;

// Mobile Dock Buttons
el('mobChildBtn').onclick = () => addChildNode();
el('mobSiblingBtn').onclick = () => addSiblingNode();
el('mobEditBtn').onclick = () => startEdit(selectedId, false);
el('mobOutlineBtn').onclick = () => setOutlineOpen(!outlineOpen);
el('mobExportBtn').onclick = openExportDialog;

// Language selector & Help dialog
language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(langStorageKey, choice);
    else localStorage.removeItem(langStorageKey);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  applyTranslations();
};
window.addEventListener('languagechange', () => {
  if (!choice) applyTranslations();
});
el('help').onclick = () => helpDialog.showModal();

// Global Keyboard-First Workflow
document.addEventListener('keydown', ev => {
  if (ev.isComposing) return;
  const mod = ev.ctrlKey || ev.metaKey;
  const target = ev.target;
  const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
  const dialogOpen = helpDialog.open || mapsDialog.open || exportDialog.open;

  if (mod && ev.key.toLowerCase() === 'f') {
    if (!dialogOpen) {
      ev.preventDefault();
      openSearch();
    }
    return;
  }

  if (dialogOpen) return;

  if (mod && ev.key.toLowerCase() === 'z') {
    if (inInput) return;
    ev.preventDefault();
    if (ev.shiftKey) redo();
    else undo();
    return;
  }
  if (mod && ev.key.toLowerCase() === 'y') {
    if (inInput) return;
    ev.preventDefault();
    redo();
    return;
  }
  if (mod && ev.key === '0') {
    ev.preventDefault();
    fitToView(true);
    return;
  }
  if (mod && (ev.key === '=' || ev.key === '+')) {
    ev.preventDefault();
    el('zoomInBtn').click();
    return;
  }
  if (mod && ev.key === '-') {
    ev.preventDefault();
    el('zoomOutBtn').click();
    return;
  }

  if (inInput) return;

  if (ev.key === 'Tab') {
    ev.preventDefault();
    addChildNode(selectedId);
  } else if (ev.key === 'Enter') {
    ev.preventDefault();
    addSiblingNode(selectedId);
  } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
    ev.preventDefault();
    deleteSelectedNode();
  } else if (ev.key === 'F2') {
    ev.preventDefault();
    startEdit(selectedId, false);
  } else if (ev.key === ' ') {
    ev.preventDefault();
    toggleFold(selectedId);
  } else if (ev.altKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) {
    ev.preventDefault();
    moveSibling(ev.key === 'ArrowUp' ? -1 : 1);
  } else if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown' || ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
    ev.preventDefault();
    navigateByDirection(ev.key);
  }
});

window.addEventListener('resize', () => {
  if (lastLayout) fitToView(false);
});

// Initial boot
applyTranslations();
renderAll(true);
requestAnimationFrame(() => fitToView(false));
