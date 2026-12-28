'use strict';

// Pure mind map data model, auto-layout engine, exporters, and safe local persistence.
// Zero DOM coupling except optional text measurement callback.
const MindMapCore = (() => {
  const STORAGE_KEY = 'mind-map.workspace.v1';
  const BRANCH_COLORS = [
    '#345747', // Pine sage
    '#3b6380', // Deep slate blue
    '#a65d43', // Terracotta
    '#8f722e', // Warm ochre
    '#6c5377', // Muted plum
    '#3d726e', // Mineral teal
    '#8c515c', // Dusty rosewood
    '#566b43'  // Moss olive
  ];

  const VALID_LAYOUTS = ['balanced', 'right', 'org'];

  let idSeq = 0;
  function makeId(prefix = 'n') {
    idSeq += 1;
    return prefix + '_' + Date.now().toString(36) + '_' + idSeq.toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function makeNode(text, children = [], collapsed = false) {
    return { id: makeId('n'), text: String(text ?? ''), collapsed: Boolean(collapsed), children };
  }

  function createSamplePlan(lang) {
    const isZh = lang === 'zh-TW';
    const root = isZh
      ? makeNode('產品發布企劃', [
          makeNode('目標與定位', [
            makeNode('核心受眾：知識工作者'),
            makeNode('一句話價值：打開即畫'),
            makeNode('零門檻・免登入')
          ]),
          makeNode('核心功能（80/20）', [
            makeNode('Tab / Enter 極速展開'),
            makeNode('三種自動排版引擎'),
            makeNode('SVG / PNG / MD 匯出', [
              makeNode('完全無浮水印'),
              makeNode('無限張數本地保存')
            ])
          ]),
          makeNode('推廣節奏', [
            makeNode('第 1 週：內部試用收集回饋'),
            makeNode('第 2 週：公開 Beta 測試'),
            makeNode('第 3 週：社群演示短片')
          ]),
          makeNode('驗收指標', [
            makeNode('首屏 3 秒內可互動'),
            makeNode('桌機與手機零破版'),
            makeNode('斷網離線單檔完整可用')
          ])
        ])
      : makeNode('Product Launch Plan', [
          makeNode('Goals & Positioning', [
            makeNode('Audience: thinkers & teams'),
            makeNode('One-line value: open & map'),
            makeNode('Zero login friction')
          ]),
          makeNode('Core Scope (80/20)', [
            makeNode('Tab / Enter rapid outlining'),
            makeNode('3 clean auto-layout modes'),
            makeNode('SVG / PNG / MD export', [
              makeNode('Zero watermarks'),
              makeNode('Unlimited local boards')
            ])
          ]),
          makeNode('Launch Timeline', [
            makeNode('Week 1: internal dogfooding'),
            makeNode('Week 2: public Beta release'),
            makeNode('Week 3: short keyboard demo')
          ]),
          makeNode('Success Metrics', [
            makeNode('Interactive in under 3s'),
            makeNode('Desktop & mobile RWD clean'),
            makeNode('Full offline HTML fidelity')
          ])
        ]);

    return {
      id: makeId('m'),
      title: root.text,
      layout: 'balanced',
      isSample: true,
      sampleKind: 'plan',
      sampleLang: isZh ? 'zh-TW' : 'en',
      updatedAt: Date.now(),
      root
    };
  }

  function createSampleStudy(lang) {
    const isZh = lang === 'zh-TW';
    const root = isZh
      ? makeNode('深度工作讀書筆記', [
          makeNode('核心觀點', [
            makeNode('注意力是稀缺資產'),
            makeNode('專注強度 × 時間 ＝ 產出品質')
          ]),
          makeNode('四大執行策略', [
            makeNode('雙峰／節奏式排程'),
            makeNode('建立開工儀式'),
            makeNode('區分深度與浮淺工作')
          ]),
          makeNode('本週行動清單', [
            makeNode('上午保留 90 分鐘無通知'),
            makeNode('收件匣固定午晚處理')
          ])
        ])
      : makeNode('Deep Work Notes', [
          makeNode('Core Idea', [
            makeNode('Focus is a scarce asset'),
            makeNode('Output = Time × Intensity')
          ]),
          makeNode('Four Strategies', [
            makeNode('Rhythmic time blocking'),
            makeNode('Clear shutdown ritual'),
            makeNode('Batch shallow tasks')
          ]),
          makeNode('This Week Actions', [
            makeNode('Protect 90-min morning block'),
            makeNode('Check inbox twice a day')
          ])
        ]);

    return {
      id: makeId('m'),
      title: root.text,
      layout: 'right',
      isSample: false,
      sampleKind: 'study',
      sampleLang: isZh ? 'zh-TW' : 'en',
      updatedAt: Date.now(),
      root
    };
  }

  function createBlankMap(centralText) {
    const title = String(centralText || 'Central Topic').trim() || 'Central Topic';
    return {
      id: makeId('m'),
      title,
      layout: 'balanced',
      isSample: false,
      updatedAt: Date.now(),
      root: makeNode(title, [])
    };
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function countNodes(node) {
    if (!node) return 0;
    let total = 1;
    for (const c of node.children || []) total += countNodes(c);
    return total;
  }

  function countDescendants(node) {
    return Math.max(0, countNodes(node) - 1);
  }

  function findNodeInfo(root, targetId, parent = null, index = -1, depth = 0, branchIndex = -1) {
    if (!root) return null;
    if (root.id === targetId) return { node: root, parent, index, depth, branchIndex };
    const kids = root.children || [];
    for (let i = 0; i < kids.length; i++) {
      const nextBranch = depth === 0 ? i : branchIndex;
      const found = findNodeInfo(kids[i], targetId, root, i, depth + 1, nextBranch);
      if (found) return found;
    }
    return null;
  }

  function findPathToNode(root, targetId, trail = []) {
    if (!root) return null;
    const next = [...trail, root];
    if (root.id === targetId) return next;
    for (const c of root.children || []) {
      const found = findPathToNode(c, targetId, next);
      if (found) return found;
    }
    return null;
  }

  function expandAncestors(root, targetId) {
    const path = findPathToNode(root, targetId);
    if (!path) return false;
    let changed = false;
    for (let i = 0; i < path.length - 1; i++) {
      if (path[i].collapsed) {
        path[i].collapsed = false;
        changed = true;
      }
    }
    return changed;
  }

  function setAllCollapsed(node, collapsed, isRoot = true) {
    if (!node) return;
    if (!isRoot && node.children?.length) node.collapsed = collapsed;
    for (const c of node.children || []) setAllCollapsed(c, collapsed, false);
  }

  function hasAnyExpandedBranch(node, isRoot = true) {
    if (!node) return false;
    if (!isRoot && node.children?.length && !node.collapsed) return true;
    for (const c of node.children || []) {
      if (hasAnyExpandedBranch(c, false)) return true;
    }
    return false;
  }

  function sanitizeNode(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const text = typeof raw.text === 'string' ? raw.text.slice(0, 1000) : '';
    const id = typeof raw.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(raw.id) ? raw.id : makeId('n');
    const children = [];
    if (Array.isArray(raw.children)) {
      for (const c of raw.children) {
        const clean = sanitizeNode(c);
        if (clean) children.push(clean);
      }
    }
    return { id, text, collapsed: Boolean(raw.collapsed), children };
  }

  function reassignIds(node) {
    node.id = makeId('n');
    for (const c of node.children || []) reassignIds(c);
    return node;
  }

  function sanitizeMap(raw, fallbackTitle = 'Mind Map') {
    if (!raw || typeof raw !== 'object') return null;
    const root = sanitizeNode(raw.root);
    if (!root) return null;
    const id = typeof raw.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(raw.id) ? raw.id : makeId('m');
    const title = typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim().slice(0, 120)
      : (root.text.trim() || fallbackTitle);
    const layout = VALID_LAYOUTS.includes(raw.layout) ? raw.layout : 'balanced';
    return {
      id,
      title,
      layout,
      isSample: Boolean(raw.isSample),
      sampleKind: typeof raw.sampleKind === 'string' ? raw.sampleKind : undefined,
      sampleLang: typeof raw.sampleLang === 'string' ? raw.sampleLang : undefined,
      updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
      root
    };
  }

  let baseRaw = null;
  let readable = false;
  let lastWrite = null;

  function decode(raw) {
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.maps) || !parsed.maps.length) return null;
    const maps = parsed.maps.map(item => sanitizeMap(item)).filter(Boolean);
    if (!maps.length || new Set(maps.map(m => m.id)).size !== maps.length) return null;
    const activeId = maps.some(m => m.id === parsed.activeId) ? parsed.activeId : maps[0].id;
    return { activeId, maps };
  }

  function loadWorkspace() {
    try {
      baseRaw = localStorage.getItem(STORAGE_KEY);
      readable = true;
      return decode(baseRaw);
    } catch { return null; }
  }

  // A map is the unit of recovery. An untouched local map must never
  // overwrite a newer tree or resurrect a map another tab removed.
  function saveWorkspace(workspace) {
    if (!readable) throw Error('Storage unavailable');
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw && baseRaw) throw Error('Workspace removed');
    const previous = baseRaw ? decode(baseRaw) : null;
    const remote = decode(raw);
    if (raw && !remote) throw Error('Invalid workspace');
    const maps = new Map((remote?.maps || []).map(m => [m.id, m]));
    const originals = new Map((previous?.maps || []).map(m => [m.id, m]));
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const local = workspace.maps.map(m => sanitizeMap(m));
    let conflict = !baseRaw && !!raw;
    let activeId = workspace.activeId;
    for (const m of local) {
      const base = originals.get(m.id);
      const current = maps.get(m.id);
      originals.delete(m.id);
      if (same(m, base) || same(m, current)) continue;
      if (!same(base, current)) {
        // Fork the edited map, leaving the other tab's ID and data intact.
        if (activeId === m.id) activeId = makeId('m');
        m.id = m.id === workspace.activeId ? activeId : makeId('m');
        m.title = '⎇ ' + m.title;
        conflict = true;
      }
      maps.set(m.id, m);
    }
    for (const [id, base] of originals) {
      if (same(maps.get(id), base)) maps.delete(id);
      else if (maps.has(id)) conflict = true;
    }
    if (!maps.size) throw Error('No maps');
    if (!maps.has(activeId)) activeId = maps.keys().next().value;
    const parent = raw ? JSON.parse(raw).revision || '' : '';
    const revision = crypto.randomUUID();
    const next = JSON.stringify({ version: 1, activeId, maps: [...maps.values()], revision, parent });
    localStorage.setItem(STORAGE_KEY, next);
    lastWrite = { revision, parent, base: baseRaw };
    baseRaw = next;
    return { activeId, maps: [...maps.values()], conflict };
  }

  function observeStorage(event) {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    if (event.newValue !== localStorage.getItem(STORAGE_KEY) || event.newValue === baseRaw) return;
    const own = lastWrite;
    lastWrite = null;
    if (!event.newValue) {
      readable = false;
      return 'removed';
    }
    const incoming = JSON.parse(event.newValue);
    if (own && incoming.revision && incoming.revision !== own.revision && incoming.parent === own.parent) {
      baseRaw = own.base;
      return 'retry';
    }
    return 'changed';
  }

  function createDefaultWorkspace(lang) {
    const sample = createSamplePlan(lang);
    return { activeId: sample.id, maps: [sample] };
  }

  // Fallback pure-JS text estimator (used in headless Node tests when DOM measurer is absent)
  function defaultMeasure(text, depth) {
    const maxW = depth === 0 ? 250 : depth === 1 ? 210 : 196;
    const minW = depth === 0 ? 124 : 78;
    const fontSize = depth === 0 ? 18 : depth === 1 ? 15.4 : 14.2;
    const padX = depth === 0 ? 44 : depth === 1 ? 32 : 24;
    const padY = depth === 0 ? 24 : depth === 1 ? 18 : 12;
    const lineH = Math.round(fontSize * 1.42);
    const lines = String(text || ' ').split('\n');
    let maxLineW = 0;
    let totalLines = 0;
    const innerMax = maxW - padX;
    for (const rawLine of lines) {
      let w = 0;
      for (const ch of rawLine) {
        const code = ch.codePointAt(0) || 0;
        w += code > 0x2e80 ? fontSize * 1.02 : fontSize * 0.56;
      }
      const wrapped = Math.max(1, Math.ceil(Math.max(w, 1) / Math.max(innerMax, 40)));
      totalLines += wrapped;
      maxLineW = Math.max(maxLineW, Math.min(w, innerMax));
    }
    return {
      width: Math.round(Math.max(minW, Math.min(maxW, maxLineW + padX + 6))),
      height: Math.round(Math.max(depth === 0 ? 50 : depth === 1 ? 38 : 32, totalLines * lineH + padY))
    };
  }

  // Deterministic non-overlapping auto-layout for balanced / right / org modes.
  function computeLayout(map, measureFn) {
    const measure = typeof measureFn === 'function' ? measureFn : defaultMeasure;
    const mode = VALID_LAYOUTS.includes(map.layout) ? map.layout : 'balanced';
    const sizes = new Map();
    const subtreeH = new Map();
    const subtreeW = new Map();

    const H_GAP = 56;
    const V_GAP = 16;
    const BRANCH_GAP = 26;
    const ORG_H_GAP = 20;
    const ORG_V_GAP = 54;

    function visibleChildren(node) {
      return node.collapsed ? [] : (node.children || []);
    }

    function measureTree(node, depth) {
      const sz = measure(node.text, depth);
      sizes.set(node.id, sz);
      const kids = visibleChildren(node);
      if (!kids.length) {
        subtreeH.set(node.id, sz.height);
        subtreeW.set(node.id, sz.width);
        return;
      }
      let sumH = 0;
      let sumW = 0;
      const gap = depth === 0 ? BRANCH_GAP : V_GAP;
      for (let i = 0; i < kids.length; i++) {
        measureTree(kids[i], depth + 1);
        sumH += subtreeH.get(kids[i].id) + (i > 0 ? gap : 0);
        sumW += subtreeW.get(kids[i].id) + (i > 0 ? ORG_H_GAP : 0);
      }
      subtreeH.set(node.id, Math.max(sz.height, sumH));
      subtreeW.set(node.id, Math.max(sz.width, sumW));
    }

    measureTree(map.root, 0);

    const nodes = [];
    const edges = [];

    function placeHorizontal(node, depth, dir, anchorX, centerY, color) {
      const sz = sizes.get(node.id);
      const x = dir > 0 ? anchorX : anchorX - sz.width;
      const y = centerY - sz.height / 2;
      const placed = {
        id: node.id,
        node,
        text: node.text,
        depth,
        dir,
        color,
        x: Math.round(x),
        y: Math.round(y),
        width: sz.width,
        height: sz.height,
        cx: Math.round(x + sz.width / 2),
        cy: Math.round(y + sz.height / 2),
        collapsed: Boolean(node.collapsed),
        hasChildren: Boolean(node.children?.length),
        descendantCount: countDescendants(node)
      };
      nodes.push(placed);

      const kids = visibleChildren(node);
      if (!kids.length) return placed;
      const gap = V_GAP;
      const totalH = kids.reduce((acc, k, idx) => acc + subtreeH.get(k.id) + (idx > 0 ? gap : 0), 0);
      let cursorY = centerY - totalH / 2;
      const childAnchorX = dir > 0 ? (x + sz.width + H_GAP) : (x - H_GAP);

      for (const kid of kids) {
        const kh = subtreeH.get(kid.id);
        const kcy = cursorY + kh / 2;
        const kidNode = placeHorizontal(kid, depth + 1, dir, childAnchorX, kcy, color);
        edges.push({
          fromId: node.id,
          toId: kid.id,
          color,
          depth: depth + 1,
          x1: dir > 0 ? placed.x + placed.width : placed.x,
          y1: placed.cy,
          x2: dir > 0 ? kidNode.x : kidNode.x + kidNode.width,
          y2: kidNode.cy,
          orientation: 'h',
          dir
        });
        cursorY += kh + gap;
      }
      return placed;
    }

    function placeOrg(node, depth, centerX, topY, color) {
      const sz = sizes.get(node.id);
      const x = centerX - sz.width / 2;
      const y = topY;
      const placed = {
        id: node.id,
        node,
        text: node.text,
        depth,
        dir: 0,
        color,
        x: Math.round(x),
        y: Math.round(y),
        width: sz.width,
        height: sz.height,
        cx: Math.round(x + sz.width / 2),
        cy: Math.round(y + sz.height / 2),
        collapsed: Boolean(node.collapsed),
        hasChildren: Boolean(node.children?.length),
        descendantCount: countDescendants(node)
      };
      nodes.push(placed);

      const kids = visibleChildren(node);
      if (!kids.length) return placed;
      const totalW = kids.reduce((acc, k, idx) => acc + subtreeW.get(k.id) + (idx > 0 ? ORG_H_GAP : 0), 0);
      let cursorX = centerX - totalW / 2;
      const childTopY = topY + sz.height + ORG_V_GAP;

      for (let i = 0; i < kids.length; i++) {
        const kid = kids[i];
        const kw = subtreeW.get(kid.id);
        const kColor = depth === 0 ? BRANCH_COLORS[i % BRANCH_COLORS.length] : color;
        const kidPlaced = placeOrg(kid, depth + 1, cursorX + kw / 2, childTopY, kColor);
        edges.push({
          fromId: node.id,
          toId: kid.id,
          color: kColor,
          depth: depth + 1,
          x1: placed.cx,
          y1: placed.y + placed.height,
          x2: kidPlaced.cx,
          y2: kidPlaced.y,
          orientation: 'v',
          dir: 0
        });
        cursorX += kw + ORG_H_GAP;
      }
      return placed;
    }

    if (mode === 'org') {
      placeOrg(map.root, 0, 0, 0, BRANCH_COLORS[0]);
    } else {
      const rsz = sizes.get(map.root.id);
      const rootPlaced = {
        id: map.root.id,
        node: map.root,
        text: map.root.text,
        depth: 0,
        dir: 0,
        color: BRANCH_COLORS[0],
        x: Math.round(-rsz.width / 2),
        y: Math.round(-rsz.height / 2),
        width: rsz.width,
        height: rsz.height,
        cx: 0,
        cy: 0,
        collapsed: Boolean(map.root.collapsed),
        hasChildren: Boolean(map.root.children?.length),
        descendantCount: countDescendants(map.root)
      };
      nodes.push(rootPlaced);

      const kids = visibleChildren(map.root);
      const rightItems = [];
      const leftItems = [];
      if (mode === 'right') {
        kids.forEach((k, i) => rightItems.push({ node: k, i }));
      } else {
        // Balanced partition by subtree height weight for clean symmetry
        let rightWeight = 0;
        let leftWeight = 0;
        kids.forEach((k, i) => {
          const w = subtreeH.get(k.id);
          if (rightWeight <= leftWeight) {
            rightItems.push({ node: k, i });
            rightWeight += w + BRANCH_GAP;
          } else {
            leftItems.push({ node: k, i });
            leftWeight += w + BRANCH_GAP;
          }
        });
      }

      const layoutSide = (items, dir) => {
        if (!items.length) return;
        const totalH = items.reduce((acc, it, idx) => acc + subtreeH.get(it.node.id) + (idx > 0 ? BRANCH_GAP : 0), 0);
        let cursorY = -totalH / 2;
        const anchorX = dir > 0 ? (rootPlaced.x + rootPlaced.width + H_GAP) : (rootPlaced.x - H_GAP);
        for (const it of items) {
          const kh = subtreeH.get(it.node.id);
          const color = BRANCH_COLORS[it.i % BRANCH_COLORS.length];
          const child = placeHorizontal(it.node, 1, dir, anchorX, cursorY + kh / 2, color);
          edges.push({
            fromId: map.root.id,
            toId: it.node.id,
            color,
            depth: 1,
            x1: dir > 0 ? rootPlaced.x + rootPlaced.width : rootPlaced.x,
            y1: rootPlaced.cy,
            x2: dir > 0 ? child.x : child.x + child.width,
            y2: child.cy,
            orientation: 'h',
            dir
          });
          cursorY += kh + BRANCH_GAP;
        }
      };

      layoutSide(rightItems, 1);
      layoutSide(leftItems, -1);
    }

    // Normalize coordinates so top-left starts at (pad, pad)
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of nodes) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + n.width);
      maxY = Math.max(maxY, n.y + n.height);
    }
    const pad = 64;
    const shiftX = -minX + pad;
    const shiftY = -minY + pad;
    for (const n of nodes) {
      n.x += shiftX;
      n.y += shiftY;
      n.cx += shiftX;
      n.cy += shiftY;
    }
    for (const e of edges) {
      e.x1 += shiftX;
      e.y1 += shiftY;
      e.x2 += shiftX;
      e.y2 += shiftY;
    }
    return {
      nodes,
      edges,
      width: Math.round((maxX - minX) + pad * 2),
      height: Math.round((maxY - minY) + pad * 2)
    };
  }

  function edgePath(e) {
    if (e.orientation === 'v') {
      const my = Math.round((e.y1 + e.y2) / 2);
      return `M ${e.x1} ${e.y1} C ${e.x1} ${my}, ${e.x2} ${my}, ${e.x2} ${e.y2}`;
    }
    const dx = Math.abs(e.x2 - e.x1);
    const offset = Math.max(22, Math.round(dx * 0.5));
    const c1x = e.dir > 0 ? e.x1 + offset : e.x1 - offset;
    const c2x = e.dir > 0 ? e.x2 - offset : e.x2 + offset;
    return `M ${e.x1} ${e.y1} C ${c1x} ${e.y1}, ${c2x} ${e.y2}, ${e.x2} ${e.y2}`;
  }

  function escapeXml(str) {
    return String(str ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&apos;');
  }

  function wrapLinesForSvg(text, maxWidth, fontSize) {
    const rawLines = String(text || ' ').split('\n');
    const out = [];
    for (const line of rawLines) {
      if (!line) {
        out.push('');
        continue;
      }
      let cur = '';
      let curW = 0;
      for (const ch of line) {
        const code = ch.codePointAt(0) || 0;
        const cw = code > 0x2e80 ? fontSize * 1.02 : fontSize * 0.57;
        if (cur && curW + cw > maxWidth) {
          out.push(cur);
          cur = ch;
          curW = cw;
        } else {
          cur += ch;
          curW += cw;
        }
      }
      if (cur) out.push(cur);
    }
    return out.length ? out : [''];
  }

  // Generate standalone, watermark-free SVG string.
  function toSvg(map, layout) {
    const bg = '#f5f3ec';
    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${layout.width}" height="${layout.height}" viewBox="0 0 ${layout.width} ${layout.height}" role="img" aria-label="${escapeXml(map.title)}">`,
      `<rect width="${layout.width}" height="${layout.height}" fill="${bg}"/>`,
      '<g fill="none" stroke-linecap="round" stroke-linejoin="round">'
    ];
    for (const e of layout.edges) {
      const sw = e.depth === 1 ? 2.8 : e.depth === 2 ? 2.0 : 1.5;
      parts.push(`<path d="${edgePath(e)}" stroke="${e.color}" stroke-width="${sw}" stroke-opacity="0.78"/>`);
    }
    parts.push('</g>');
    parts.push('<g font-family="system-ui, -apple-system, Segoe UI, PingFang TC, Noto Sans TC, sans-serif">');
    for (const n of layout.nodes) {
      const isRoot = n.depth === 0;
      const isBranch = n.depth === 1;
      const rx = isRoot ? 14 : isBranch ? 11 : 8;
      const fill = isRoot ? '#345747' : '#fffef9';
      const stroke = isRoot ? '#345747' : (isBranch ? n.color : '#bfbcb0');
      const sw = isRoot ? 1.5 : isBranch ? 1.8 : 1.2;
      const textColor = isRoot ? '#fffef9' : '#26312a';
      const fontSize = isRoot ? 17 : isBranch ? 15 : 13.5;
      const fontWeight = isRoot ? 700 : isBranch ? 600 : 500;
      const lineH = fontSize * 1.38;

      parts.push(`<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
      if (!isRoot && !isBranch) {
        // Subtle left accent bar matching HTML UI
        parts.push(`<rect x="${n.x + 1}" y="${n.y + 4}" width="3.5" height="${Math.max(8, n.height - 8)}" rx="1.75" fill="${n.color}"/>`);
      }

      const maxTextW = Math.max(40, n.width - (isRoot ? 32 : 22));
      const lines = wrapLinesForSvg(n.text || ' ', maxTextW, fontSize);
      const startY = n.cy - ((lines.length - 1) * lineH) / 2;
      parts.push(`<text x="${n.cx}" y="${startY.toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${textColor}" font-size="${fontSize}" font-weight="${fontWeight}">`);
      lines.forEach((ln, idx) => {
        const y = startY + idx * lineH;
        parts.push(`<tspan x="${n.cx}" y="${y.toFixed(1)}">${escapeXml(ln)}</tspan>`);
      });
      parts.push('</text>');

      if (n.collapsed && n.descendantCount > 0) {
        const bx = n.dir < 0 ? n.x - 14 : n.x + n.width + 14;
        parts.push(`<circle cx="${bx}" cy="${n.cy}" r="11" fill="${n.color}"/>`);
        parts.push(`<text x="${bx}" y="${n.cy}" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-size="11" font-weight="700">+${n.descendantCount}</text>`);
      }
    }
    parts.push('</g></svg>');
    return parts.join('\n');
  }

  function toMarkdown(map) {
    const out = [];
    const root = map.root;
    out.push('# ' + (root.text || map.title).replaceAll('\n', ' '));
    out.push('');
    const walk = (node, depth) => {
      const cleanText = String(node.text || '').replaceAll('\n', ' ').trim();
      if (depth === 1) {
        out.push('## ' + (cleanText || 'Untitled'));
        out.push('');
      } else {
        const indent = '  '.repeat(Math.max(0, depth - 2));
        out.push(`${indent}- ${cleanText || 'Untitled'}`);
      }
      for (const c of node.children || []) walk(c, depth + 1);
      if (depth === 1 && node.children?.length) out.push('');
    };
    for (const c of root.children || []) walk(c, 1);
    return out.join('\n').trim() + '\n';
  }

  function parseImportedJson(text) {
    let data;
    try { data = JSON.parse(text); } catch { throw Error('Invalid JSON'); }
    const imported = [];
    const candidates = Array.isArray(data?.maps)
      ? data.maps
      : (data?.map ? [data.map] : (data?.root ? [data] : []));
    for (const raw of candidates) {
      const clean = sanitizeMap(raw);
      if (!clean) continue;
      clean.id = makeId('m');
      clean.isSample = false;
      clean.updatedAt = Date.now();
      reassignIds(clean.root);
      imported.push(clean);
    }
    if (!imported.length) throw Error('No valid mind map found');
    return imported;
  }

  function slugFilename(name, ext) {
    const base = String(name || 'mind-map')
      .trim()
      .replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'mind-map';
    return `${base}.${ext}`;
  }

  return {
    BRANCH_COLORS,
    VALID_LAYOUTS,
    makeId,
    makeNode,
    clone,
    createSamplePlan,
    createSampleStudy,
    createBlankMap,
    createDefaultWorkspace,
    STORAGE_KEY,
    observeStorage,
    loadWorkspace,
    saveWorkspace,
    countNodes,
    countDescendants,
    findNodeInfo,
    findPathToNode,
    expandAncestors,
    setAllCollapsed,
    hasAnyExpandedBranch,
    sanitizeMap,
    reassignIds,
    computeLayout,
    edgePath,
    toSvg,
    toMarkdown,
    parseImportedJson,
    slugFilename
  };
})();

if (typeof module !== 'undefined') module.exports = { MindMapCore };
