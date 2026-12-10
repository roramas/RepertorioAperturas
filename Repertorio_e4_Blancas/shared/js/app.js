// shared/js/app.js — Controlador principal de vistas y flujos de entrenamiento (v1.1.4)
'use strict';

import {
  APP_VERSION,
  TAB_LABELS,
  BOARD_THEMES,
  UI_THEMES,
  PIECE_SETS,
  PRACTICE_DEFAULTS,
  STOCKFISH_DIFFICULTY_LEVELS,
  STOCKFISH_TIME_CONTROLS
} from './config.js';

import {
  fmtSan,
  chessAt,
  findMoveDetailsForSan,
  SK,
  defaultRepertoireSide,
  loadData,
  saveData,
  recordResult,
  markMastered,
  getVariantMasteryPct,
  masteredCountFromData,
  updateStreak,
  userSide,
  getNotationLang,
  getBoardTheme,
  getUiTheme,
  saveUiThemeShared,
  applyUiThemeToDom,
  getPieceSet,
  getPieceImageUrl,
  applyBoardThemeToDom,
  isBoardDrawingEnabled,
  moveMatchesExpected,
  shuffle,
  randVarIdx,
  getDrillSkip,
  naturalVarOrder
} from './storage.js';

import { createVisualBoard } from './board.js';
import { ChessGameViewer } from './game_viewer.js';
import { StockfishTrainerSession, formatPlyLabel } from './stockfish_session.js';
import { JcaBoardController, JCA_MODES } from './jca.js';

import {
  renderPgn,
  showFB,
  clearFB,
  makeHintState,
  doHint,
  resetHintState
} from './pgn.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const DEFAULT_FEN_PLACEMENT = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

function parseFenGrid(fen) {
  const raw = String(fen || '').trim();
  const placement = raw ? raw.split(/\s+/)[0] : '';
  const ranks = placement ? placement.split('/') : [];
  if (ranks.length !== 8) {
    return parseFenGrid(DEFAULT_FEN_PLACEMENT);
  }
  const grid = [];
  for (const rankStr of ranks) {
    const row = [];
    for (let i = 0; i < rankStr.length; i++) {
      const ch = rankStr[i];
      if (ch >= '1' && ch <= '8') {
        const empties = Number(ch);
        for (let k = 0; k < empties; k++) row.push('');
      } else if ('pnbrqkPNBRQK'.includes(ch)) {
        row.push(ch);
      } else {
        return parseFenGrid(DEFAULT_FEN_PLACEMENT);
      }
    }
    if (row.length !== 8) {
      return parseFenGrid(DEFAULT_FEN_PLACEMENT);
    }
    grid.push(row);
  }
  return grid;
}

function renderMiniBoardHtml(fen, flipped) {
  const grid = parseFenGrid(fen);
  const cells = [];
  for (let dr = 0; dr < 8; dr++) {
    const r = flipped ? 7 - dr : dr;
    for (let dc = 0; dc < 8; dc++) {
      const c = flipped ? 7 - dc : dc;
      const sqCls = (r + c) % 2 === 0 ? 'vmb-light' : 'vmb-dark';
      const piece = grid[r][c];
      let inner = '';
      if (piece) {
        const color = piece === piece.toUpperCase() ? 'w' : 'b';
        const ptype = piece.toLowerCase();
        const src = getPieceImageUrl(color, ptype);
        inner = `<img src="${escapeHtml(src)}" alt="" loading="lazy" decoding="async">`;
      }
      cells.push(`<span class="vmb-sq ${sqCls}">${inner}</span>`);
    }
  }
  return `<div class="var-mini-board" aria-hidden="true">${cells.join('')}</div>`;
}

function formatPreviewLineSnippet(v, lang) {
  const moves = Array.isArray(v?.moves) ? v.moves : [];
  if (!moves.length) return '';
  const previewPly = Number(v.previewPly) > 0
    ? Math.min(moves.length, Number(v.previewPly))
    : Math.min(moves.length, 6);
  const shown = Math.min(previewPly, 10);
  const tokens = [];
  for (let idx = 0; idx < shown; idx++) {
    const san = fmtSan(moves[idx], lang);
    if (idx % 2 === 0) {
      tokens.push(`${Math.floor(idx / 2) + 1}. ${san}`);
    } else {
      tokens.push(san);
    }
  }
  const trail = shown < moves.length ? ' …' : '';
  return `${tokens.join(' ')}${trail}`;
}

function ecoPillHtml(eco) {
  return eco ? `<span class="eco-pill">${escapeHtml(eco)}</span>` : '';
}

function variantProgressBarHtml(pct) {
  const safePct = Math.max(0, Math.min(100, Number(pct) || 0));
  return `<div class="u-inline-102"><div class="prog-bar u-inline-38"><div class="prog-fill${safePct >= 80 ? ' green' : ''}" style="width:${safePct}%"></div></div></div>
    <div class="var-pct">${safePct}%</div>`;
}

function renderVariantRowHtml({
  varIdx,
  onClickExpr,
  extraClass = '',
  includeDataIdx = false,
  showProgress = true,
  pct = 0,
  flipped = false,
  lang = 'es'
}) {
  const v = OPENING_DATA.variations[varIdx];
  if (!v) return '';
  const fallbackNode = Array.isArray(v.nodes) && v.nodes.length
    ? v.nodes[Math.min(3, v.nodes.length - 1)]
    : null;
  const previewFen = v.previewFen || fallbackNode?.fen || DEFAULT_FEN_PLACEMENT;
  const snippet = formatPreviewLineSnippet(v, lang);
  const totalFullMoves = Math.ceil((v.moves?.length || 0) / 2);
  const metaText = totalFullMoves > 0
    ? `${snippet}${snippet ? ' · ' : ''}${totalFullMoves} jug.`
    : snippet;
  const dataAttr = includeDataIdx ? ` data-var-idx="${varIdx}"` : '';
  const progressHtml = showProgress ? variantProgressBarHtml(pct) : '';
  return `<div class="var-row var-row-with-diagram${extraClass}"${dataAttr} onclick="${onClickExpr}">
    <div class="var-mini-wrap">${renderMiniBoardHtml(previewFen, flipped)}</div>
    <div class="var-row-body">
      <div class="var-name"><strong>${escapeHtml(v.name)}</strong>${ecoPillHtml(v.eco)}</div>
      ${metaText ? `<div class="var-preview-line">${escapeHtml(metaText)}</div>` : ''}
    </div>
    ${progressHtml}
  </div>`;
}

function getNextVarIdx(currentIdx) {
  const order = naturalVarOrder();
  if (!order.length) return 0;
  const pos = order.findIndex(item => item.i === +currentIdx);
  if (pos === -1) return order[0].i;
  return order[(pos + 1) % order.length].i;
}

function renderOverviewContent(sumData) {
  const OD = OPENING_DATA;
  const title = OD.name || sumData.titulo || 'Opening';
  const ovNameEl = document.getElementById('ov-name');
  if (ovNameEl) ovNameEl.textContent = title;
  const hNameEl = document.getElementById('h-name');
  if (hNameEl) hNameEl.textContent = title;
  const topbarOpeningEl = document.getElementById('topbar-opening-name');
  if (topbarOpeningEl) topbarOpeningEl.textContent = title;
  document.title = `Entrenador de Aperturas v${APP_VERSION} · ${title}`;

  const ovSubtitleEl = document.getElementById('ov-subtitle');
  if (ovSubtitleEl && sumData.subtitulo) {
    ovSubtitleEl.textContent = sumData.subtitulo;
  }

  const ovTagsEl = document.getElementById('ov-tags');
  if (ovTagsEl) {
    const cleanTags = (OD.tags || []).filter(t => !/^ECO\b/i.test(String(t).trim()));
    ovTagsEl.innerHTML = cleanTags.map(t => `<span class="tag tag-gold">${escapeHtml(t)}</span>`).join('');
  }

  const lineEl = document.getElementById('ov-line-mastery');
  if (lineEl) {
    const d = loadData();
    const flipped = userSide() === 'black';
    const lang = getNotationLang();
    lineEl.innerHTML = naturalVarOrder().map(({ i }) => {
      const pct = getVariantMasteryPct(d, i);
      const isMastered = pct >= 100;
      return renderVariantRowHtml({
        varIdx: i,
        onClickExpr: `showTab('replay');setTimeout(()=>ovOpenVar(${i}),40)`,
        extraClass: isMastered ? ' mastered' : '',
        showProgress: true,
        pct,
        flipped,
        lang
      });
    }).join('');
  }
}

function initOverview() {
  renderOverviewContent(OPENING_DATA.summary || {});
  updateHeaderStats();
}

/* ════════════════════════════════════════
   PESTAÑA: CATÁLOGO DE VARIANTES (usa núcleo ChessGameViewer)
════════════════════════════════════════ */
let ovS = { varIdx: 0, initialized: false };
let ovViewer = null;
let ovJca = null;

function ensureOvJca() {
  if (!ovJca) {
    const pgnPanelEl = document.getElementById('ov-pgn')?.closest('.panel');
    const rightColEl = pgnPanelEl ? pgnPanelEl.parentElement : null;
    const boardOuterEl = document.querySelector('#ov-study-view .board-outer');
    if (rightColEl) {
      rightColEl.classList.add('ov-right-col');
      pgnPanelEl.classList.add('ov-pgn-panel');
      ovJca = new JcaBoardController({
        mountContainerEl: rightColEl,
        evalBarBoardOuterEl: boardOuterEl,
        groupName: 'jca-ov-mode',
        getNotationLang,
        onModeChange: (mode) => {
          if (ovViewer) {
            ovViewer.setSuppressPgnBoardAnnotations(mode !== JCA_MODES.NONE);
          }
        }
      });
    }
  }
  return ovJca;
}

function ovSyncJca(state) {
  const jca = ensureOvJca();
  if (!jca) return;
  if (ovViewer) {
    ovViewer.setSuppressPgnBoardAnnotations(jca.isEnabled());
    jca.setBoardController(ovViewer.getBoardController());
  }
  jca.updatePosition(state);
}

function ensureOvViewer() {
  if (!ovViewer) {
    ovViewer = new ChessGameViewer({
      boardContainerId: 'ov-board',
      pgnContainerId: 'ov-pgn',
      flipped: userSide() === 'black',
      locked: true,
      suppressPgnBoardAnnotations: Boolean(ovJca && ovJca.isEnabled()),
      getNotationLang,
      getPieceImageUrl,
      isDrawingEnabled: isBoardDrawingEnabled,
      onStateChange: ovSyncJca
    });
  }
  return ovViewer;
}

function renderReplayVarList() {
  const listEl = document.getElementById('ov-var-list');
  if (!listEl) return;
  const d = loadData();
  const flipped = userSide() === 'black';
  const lang = getNotationLang();
  listEl.innerHTML = naturalVarOrder().map(({ i }) => {
    const pct = getVariantMasteryPct(d, i);
    const isMastered = pct >= 100;
    return renderVariantRowHtml({
      varIdx: i,
      onClickExpr: `ovOpenVar(${i})`,
      extraClass: isMastered ? ' mastered' : '',
      showProgress: true,
      pct,
      flipped,
      lang
    });
  }).join('');
}

function initReplay() {
  if (ovJca) ovJca.reset({ terminateEngine: true });
  renderReplayVarList();
  document.getElementById('ov-list-view').style.display = '';
  document.getElementById('ov-study-view').style.display = 'none';
  ovS.initialized = true;
}

function ovBackList() {
  if (ovJca) ovJca.reset({ terminateEngine: true });
  document.getElementById('ov-list-view').style.display = '';
  document.getElementById('ov-study-view').style.display = 'none';
  initReplay();
}

function ovOpenVar(idx) {
  document.getElementById('ov-list-view').style.display = 'none';
  document.getElementById('ov-study-view').style.display = '';
  markTaskDoneByKey(`replay_${+idx}`);
  ovLoadVar(idx);
}

function ovLoadVar(idx) {
  ovS.varIdx = +idx;
  const v = OPENING_DATA.variations[ovS.varIdx];
  const titleEl = document.getElementById('ov-var-title');
  const metaEl = document.getElementById('ov-var-meta');
  if (titleEl && v) {
    titleEl.innerHTML = `${escapeHtml(v.name)}${ecoPillHtml(v.eco)}`;
  }
  if (metaEl) metaEl.textContent = '';
  const jca = ensureOvJca();
  if (jca) jca.reset();
  const viewer = ensureOvViewer();
  viewer.setSuppressPgnBoardAnnotations(false);
  viewer.loadLine({
    moves: v ? v.moves : [],
    nodes: v ? (v.nodes || []) : [],
    flipped: userSide() === 'black'
  });
}

function ovRefresh() {
  if (ovViewer) ovViewer.refresh();
}

function ovStep(dir) {
  if (ovViewer) ovViewer.step(dir);
}

function ovReset() {
  if (ovViewer) ovViewer.goToStart();
}

function ovFwd() {
  if (ovViewer) ovViewer.goToEnd();
}

function ovFlip() {
  if (ovViewer) ovViewer.flip();
}

function updateHeaderStats() {
  const d = loadData(), vars = OPENING_DATA.variations.length;
  const mast = masteredCountFromData(d);
  const pct = vars > 0 ? Math.round(mast / vars * 100) : 0;
  document.getElementById('ov-prog').style.width = pct + '%';
  document.getElementById('ov-pct').textContent = pct + '%';
  document.getElementById('ov-s-vars').textContent = vars;
  document.getElementById('ov-s-mast').textContent = mast;
  document.getElementById('ov-s-drills').textContent = d.totalDrills || 0;
  document.getElementById('ov-s-streak').textContent = d.streak || 0;
  document.getElementById('h-mastery').textContent = pct + '%';
  document.getElementById('h-streak').textContent = d.streak || 0;
}

function renderChecklist() {
  const d = loadData();
  const el = document.getElementById('ov-checklist');
  if (!el) return;
  el.innerHTML = naturalVarOrder().map(({ i }) => {
    const v = OPENING_DATA.variations[i];
    const c = d.checklist && d.checklist[i];
    return `<div class="check-item${c ? ' checked' : ''}" onclick="toggleChecklist(${i})">
      <div class="check-box">${c ? '✓' : ''}</div>
      <span class="u-inline-85"><strong>${escapeHtml(v.name)}</strong>${ecoPillHtml(v.eco)}</span>
    </div>`;
  }).join('');
}

function toggleChecklist(i) {
  const d = loadData();
  if (!d.checklist) d.checklist = {};
  d.checklist[i] = !d.checklist[i];
  saveData(d);
  renderChecklist();
  updateHeaderStats();
  initProgress();
}

/* ════════════════════════════════════════
   PESTAÑA: ADIVINA EL MOVIMIENTO
════════════════════════════════════════ */
const RECALL_TARGET = PRACTICE_DEFAULTS.recallTarget;
let vtS = { varIdx: 0, chess: null, correct: 0, wrong: 0, iboard: null, hintState: null, positions: [], posIdx: 0, sessionDone: false };

function renderVariationsList() {
  const listEl = document.getElementById('vt-list');
  if (!listEl) return;
  const d = loadData();
  const flipped = userSide() === 'black';
  const lang = getNotationLang();
  listEl.innerHTML = naturalVarOrder().map(({ i }) => {
    const pct = getVariantMasteryPct(d, i);
    const rr = d.recallResults && d.recallResults[i];
    let extraClass = '';
    if (pct >= 100 || (rr && Math.round((rr.correct || 0) / rr.total * 100) === 100)) {
      extraClass = ' mastered';
    } else if (rr && rr.correct <= 3) {
      extraClass = ' rc-fail';
    }
    return renderVariantRowHtml({
      varIdx: i,
      onClickExpr: `recallStart(${i})`,
      extraClass,
      includeDataIdx: true,
      showProgress: true,
      pct,
      flipped,
      lang
    });
  }).join('');
}

function initVariations() {
  document.getElementById('vt-list-view').style.display = '';
  document.getElementById('vt-train-view').style.display = 'none';
  renderVariationsList();
}

function showVarList() {
  document.getElementById('vt-list-view').style.display = '';
  document.getElementById('vt-train-view').style.display = 'none';
  renderVariationsList();
}

function recallBuildPositions(varIdx) {
  const v = OPENING_DATA.variations[varIdx];
  const side = userSide();
  const skip = getDrillSkip();
  const pool = [];
  v.moves.forEach((m, mi) => {
    if (mi < skip) return;
    const c = chessAt(v.moves, mi);
    const isUserTurn = (c.turn() === 'w') === (side === 'white');
    if (!isUserTurn) return;
    pool.push({ varIdx, moveIdx: mi, moves: v.moves, varName: v.name });
  });
  shuffle(pool);
  return pool;
}

function recallStart(idx) {
  vtS.varIdx = +idx;
  vtS.correct = 0;
  vtS.wrong = 0;
  vtS.sessionDone = false;
  vtS.hintState = makeHintState();
  vtS.positions = recallBuildPositions(idx);
  vtS.posIdx = 0;

  const v = OPENING_DATA.variations[idx];
  document.getElementById('vt-name').textContent = v.name;
  const vtEcoEl = document.getElementById('vt-eco-tag');
  if (vtEcoEl) {
    vtEcoEl.textContent = v.eco || '';
    vtEcoEl.style.display = v.eco ? 'inline-block' : 'none';
  }
  document.getElementById('vt-list-view').style.display = 'none';
  document.getElementById('vt-train-view').style.display = '';

  recallLoadPos();
}

function recallLoadPos() {
  if (!vtS.positions.length) {
    showFB('vt-fb', 'info', 'Aún no hay posiciones disponibles para esta variante.');
    return;
  }
  const done = vtS.correct + vtS.wrong;
  if (done >= RECALL_TARGET) {
    recallShowSessionEnd();
    return;
  }
  if (vtS.posIdx >= vtS.positions.length) vtS.posIdx = 0;
  const p = vtS.positions[vtS.posIdx];
  vtS.hintState = makeHintState();
  resetHintState(vtS.hintState, 'vt-hint-btn');
  clearFB('vt-fb');
  document.getElementById('vt-after-answer').style.display = 'none';
  document.getElementById('vt-status-label').textContent = `Jugada ${Math.floor(p.moveIdx / 2) + 1} de la variante "${p.varName}"`;
  document.getElementById('vt-status').textContent = `Realiza la jugada/movimiento que sigue en la variante. (${done + 1}/${RECALL_TARGET})`;

  vtS.chess = chessAt(p.moves, p.moveIdx);
  const prevHist = vtS.chess.history({ verbose: true });
  const prevLast = prevHist[prevHist.length - 1];

  const repSide = userSide();
  const repColor = repSide === 'black' ? 'b' : 'w';
  if (vtS.iboard) vtS.iboard.destroy();
  vtS.iboard = createVisualBoard('vt-board', vtS.chess, {
    flipped: repSide === 'black',
    allowedColor: repColor,
    lastMove: prevLast ? [prevLast.from, prevLast.to] : undefined,
    getPieceImageUrl,
    isDrawingEnabled: isBoardDrawingEnabled,
    onMove: recallOnMove
  });
  recallUpdateStats();
}

function recallShowSessionEnd() {
  vtS.sessionDone = true;
  const total = RECALL_TARGET;
  const pct = Math.round(vtS.correct / total * 100);
  const d = loadData();
  if (!d.recallResults) d.recallResults = {};
  const prev = d.recallResults[vtS.varIdx] || { correct: 0, total: 0 };
  if (vtS.correct > prev.correct) {
    d.recallResults[vtS.varIdx] = { correct: vtS.correct, total };
    saveData(d);
  }
  markTaskDoneByKey(`recall_${vtS.varIdx}`);
  if (vtS.iboard) vtS.iboard.lock();

  const nextIdx = getNextVarIdx(vtS.varIdx);
  document.getElementById('vt-after-answer').style.display = 'none';
  clearFB('vt-fb');
  document.getElementById('vt-status-label').textContent = 'Sesión Completada';
  const resultClass = pct === 100 ? 'ok' : pct >= 40 ? 'hint' : 'err';
  const resultMsg = pct === 100
    ? '🏆 ¡Perfecto! Línea dominada en esta sesión.'
    : pct >= 40
      ? 'Buen trabajo — sigue practicando para alcanzar el 100%.'
      : 'Sigue practicando — precisión baja, repasa las jugadas.';
  document.getElementById('vt-status').innerHTML =
    `<div class="fb ${resultClass}" style="margin-bottom:10px">${resultMsg}</div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px">
      <div class="stat-card" style="padding:10px"><div class="stat-val" style="font-size:20px">${total}</div><div class="stat-lbl">Vistas</div></div>
      <div class="stat-card" style="padding:10px"><div class="stat-val green" style="font-size:20px">${vtS.correct}</div><div class="stat-lbl">Aciertos</div></div>
      <div class="stat-card" style="padding:10px"><div class="stat-val red" style="font-size:20px">${vtS.wrong}</div><div class="stat-lbl">Errores</div></div>
      <div class="stat-card" style="padding:10px"><div class="stat-val ${pct === 100 ? 'green' : pct <= 30 ? 'red' : ''}" style="font-size:20px">${pct}%</div><div class="stat-lbl">Precisión</div></div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn btn-primary" style="flex:1;justify-content:center" onclick="recallStart(${nextIdx})">Siguiente Variante →</button>
      <button class="btn btn-ghost" style="flex:1;justify-content:center" onclick="recallGoAgain()">↺ Practicar de Nuevo</button>
      <button class="btn btn-ghost" style="width:100%;justify-content:center" onclick="showVarList()">← Elegir otra Variante</button>
    </div>`;
}

function recallGoAgain() {
  vtS.correct = 0; vtS.wrong = 0; vtS.sessionDone = false; vtS.posIdx = 0;
  shuffle(vtS.positions);
  recallLoadPos();
}

function recallOnMove(from, to, san) {
  const p = vtS.positions[vtS.posIdx];
  const expected = p.moves[p.moveIdx];
  const preBoard = chessAt(p.moves, p.moveIdx);
  const ok = moveMatchesExpected(from, to, san, expected, preBoard);
  recordResult(p.varIdx, p.moveIdx, ok);
  updateStreak();
  resetHintState(vtS.hintState, 'vt-hint-btn');
  vtS.iboard.lock();

  if (ok) {
    vtS.correct++;
    vtS.iboard.setShapes([{ orig: from, dest: to, brush: 'green' }]);
    showFB('vt-fb', 'ok', '✓ ¡Correcto! ' + fmtSan(expected));
  } else {
    vtS.wrong++;
    vtS.chess.load(preBoard.fen());
    const expObj = findMoveDetailsForSan(preBoard, expected);
    vtS.iboard.sync();
    if (expObj) {
      vtS.iboard.setShapes([{ orig: expObj.from, dest: expObj.to, brush: 'red' }]);
    }
    showFB('vt-fb', 'err', '✗ Incorrecto — la respuesta era: <strong>' + fmtSan(expected) + '</strong>');
  }
  renderPgn('vt-answer-pgn', p.moves, p.moveIdx, null, [], null, null, getNotationLang());
  document.getElementById('vt-after-answer').style.display = '';
  recallUpdateStats();
}

function recallNextPos() {
  if (vtS.sessionDone) {
    recallStart(getNextVarIdx(vtS.varIdx));
    return;
  }
  const p = vtS.positions[vtS.posIdx];
  const answered = document.getElementById('vt-after-answer').style.display !== 'none';
  if (p && !answered) {
    vtS.wrong++;
    recordResult(p.varIdx, p.moveIdx, false);
    recallUpdateStats();
  }
  vtS.posIdx++;
  recallLoadPos();
}

function vtHint() {
  const p = vtS.positions[vtS.posIdx];
  if (!p) return;
  doHint(vtS.hintState, vtS.chess, p.moves[p.moveIdx], vtS.iboard, 'vt-fb', 'vt-hint-btn', getNotationLang());
}

function vtFlip() { vtS.iboard && vtS.iboard.flip(); }

function recallUpdateStats() {
  const done = vtS.correct + vtS.wrong;
  const sessionPct = Math.min(100, Math.round(done / RECALL_TARGET * 100));
  const accPct = done > 0 ? Math.round(vtS.correct / done * 100) : 0;
  document.getElementById('vt-correct').textContent = vtS.correct;
  document.getElementById('vt-wrong').textContent = vtS.wrong;
  document.getElementById('vt-done').textContent = done;
  document.getElementById('vt-prog').style.width = sessionPct + '%';
  document.getElementById('vt-prog-txt').textContent = `${done}/${RECALL_TARGET} posiciones (${accPct}% precisión)`;
}

/* ════════════════════════════════════════
   PESTAÑA: MEMORIZAR VARIANTE
════════════════════════════════════════ */
let rcS = { varIdx: 0, chess: null, moveIdx: 0, iboard: null, hintState: null, correct: 0, wrong: 0, sessionToken: 0 };

function renderReconstructionList() {
  const listEl = document.getElementById('rc-var-list');
  if (!listEl) return;
  const d = loadData();
  const flipped = userSide() === 'black';
  const lang = getNotationLang();
  listEl.innerHTML = naturalVarOrder().map(({ i }) => {
    const pct = getVariantMasteryPct(d, i);
    const res = d.rcResults && d.rcResults[i];
    let extraClass = '';
    if (pct >= 100 || (res && res.pct === 100)) {
      extraClass = ' mastered';
    } else if (res && res.pct <= 30) {
      extraClass = ' rc-fail';
    }
    return renderVariantRowHtml({
      varIdx: i,
      onClickExpr: `rcStart(${i})`,
      extraClass,
      includeDataIdx: true,
      showProgress: true,
      pct,
      flipped,
      lang
    });
  }).join('');
}

function initReconstruction() {
  rcS.sessionToken++;
  document.getElementById('rc-intro').style.display = '';
  document.getElementById('rc-active').style.display = 'none';
  renderReconstructionList();
}

function rcStartRandom() { rcStart(randVarIdx()); }

function rcStart(idx) {
  rcS.sessionToken++;
  rcS.varIdx = +idx;
  rcS.chess = new Chess();
  rcS.moveIdx = 0;
  rcS.correct = 0;
  rcS.wrong = 0;
  rcS.hintState = makeHintState();
  const side = userSide();
  const sideLabel = side === 'black' ? 'Negras' : 'Blancas';
  const v = OPENING_DATA.variations[idx];

  document.getElementById('rc-intro').style.display = 'none';
  document.getElementById('rc-active').style.display = '';
  document.getElementById('rc-var-name').innerHTML = `${escapeHtml(v.name)}${ecoPillHtml(v.eco)}`;
  document.getElementById('rc-instruction-text').textContent = `Juegas con ${sideLabel}. Reproduce la variante de memoria.`;
  document.getElementById('rc-status-lbl').textContent = `Jugada 1 de "${v.name}"`;
  document.getElementById('rc-status').textContent = 'Esperando tu movimiento...';
  clearFB('rc-fb');
  resetHintState(rcS.hintState, 'rc-hint-btn');
  renderPgn('rc-history', [], -1, null, [], null, null, getNotationLang());

  if (rcS.iboard) rcS.iboard.destroy();
  rcS.iboard = createVisualBoard('rc-board', rcS.chess, {
    flipped: side === 'black',
    allowedColor: side === 'black' ? 'b' : 'w',
    getPieceImageUrl,
    isDrawingEnabled: isBoardDrawingEnabled,
    onMove: rcOnMove
  });
  rcUpdateProg();
  rcAutoOpp();
}

function rcOnMove(from, to, san) {
  const v = OPENING_DATA.variations[rcS.varIdx];
  if (rcS.moveIdx >= v.moves.length) return;
  const expected = v.moves[rcS.moveIdx];
  const preBoard = chessAt(v.moves, rcS.moveIdx);
  const ok = moveMatchesExpected(from, to, san, expected, preBoard);
  recordResult(rcS.varIdx, rcS.moveIdx, ok);
  resetHintState(rcS.hintState, 'rc-hint-btn');

  if (ok) {
    const token = rcS.sessionToken;
    rcS.correct++;
    rcS.moveIdx++;
    rcS.iboard.setLastMove(from, to, 'green');
    rcS.iboard.setShapes([{ orig: from, dest: to, brush: 'green' }]);
    showFB('rc-fb', 'ok', '✓ ' + fmtSan(expected));
    renderPgn('rc-history', v.moves.slice(0, rcS.moveIdx), rcS.moveIdx - 1, null, [], null, null, getNotationLang());
    rcUpdateProg();
    setTimeout(() => {
      if (token !== rcS.sessionToken) return;
      clearFB('rc-fb');
      if (rcS.iboard) rcS.iboard.clearShapes();
      rcAutoOpp();
    }, 550);
  } else {
    const token = rcS.sessionToken;
    rcS.wrong++;
    rcS.chess = chessAt(v.moves, rcS.moveIdx);
    if (rcS.iboard) rcS.iboard.destroy();
    const repSide = userSide();
    const prevHist = rcS.chess.history({ verbose: true });
    const prevLast = prevHist[prevHist.length - 1];
    rcS.iboard = createVisualBoard('rc-board', rcS.chess, {
      flipped: repSide === 'black',
      allowedColor: repSide === 'black' ? 'b' : 'w',
      lastMove: prevLast ? [prevLast.from, prevLast.to] : undefined,
      getPieceImageUrl,
      isDrawingEnabled: isBoardDrawingEnabled,
      onMove: rcOnMove
    });
    showFB('rc-fb', 'err', '✗ Inténtalo de nuevo');
    setTimeout(() => {
      if (token !== rcS.sessionToken) return;
      clearFB('rc-fb');
    }, 1200);
  }
}

function rcCheckAndApplyBorder(varIdx) {
  const total = rcS.correct + rcS.wrong;
  if (total === 0) return;
  const pct = Math.round(rcS.correct / total * 100);
  const d = loadData();
  if (!d.rcResults) d.rcResults = {};
  const prev = d.rcResults[varIdx] || { pct: 0 };
  if (pct > prev.pct) {
    d.rcResults[varIdx] = { pct };
    saveData(d);
  }
}

function rcCompleteVariation() {
  const totalAttempts = rcS.correct + rcS.wrong;
  const pct = totalAttempts > 0 ? Math.round(rcS.correct / totalAttempts * 100) : 100;
  if (rcS.iboard) rcS.iboard.lock();

  if (pct === 100) {
    markMastered(rcS.varIdx);
  }
  markTaskDoneByKey(`reconstruct_${rcS.varIdx}`);
  rcCheckAndApplyBorder(rcS.varIdx);
  updateHeaderStats();

  const nextIdx = getNextVarIdx(rcS.varIdx);
  document.getElementById('rc-status-lbl').textContent = 'Variante Completada';
  const resultClass = pct === 100 ? 'ok' : pct >= 40 ? 'hint' : 'err';
  const resultMsg = pct === 100
    ? '🏆 ¡Perfecto! Línea dominada al 100% sin errores.'
    : pct >= 40
      ? 'Buen trabajo — completaste la línea, repite sin errores para alcanzar el 100%.'
      : 'Variante completada con varios fallos — repasa las jugadas e inténtalo de nuevo.';

  document.getElementById('rc-status').innerHTML =
    `<div class="fb ${resultClass}" style="margin-bottom:10px">${resultMsg}</div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px">
      <div class="stat-card" style="padding:10px"><div class="stat-val" style="font-size:20px">${totalAttempts}</div><div class="stat-lbl">Intentos</div></div>
      <div class="stat-card" style="padding:10px"><div class="stat-val green" style="font-size:20px">${rcS.correct}</div><div class="stat-lbl">Aciertos</div></div>
      <div class="stat-card" style="padding:10px"><div class="stat-val red" style="font-size:20px">${rcS.wrong}</div><div class="stat-lbl">Errores</div></div>
      <div class="stat-card" style="padding:10px"><div class="stat-val ${pct === 100 ? 'green' : pct <= 30 ? 'red' : ''}" style="font-size:20px">${pct}%</div><div class="stat-lbl">Precisión</div></div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn btn-primary" style="flex:1;justify-content:center" onclick="rcStart(${nextIdx})">Siguiente Variante →</button>
      <button class="btn btn-ghost" style="flex:1;justify-content:center" onclick="rcReset()">↺ Practicar de Nuevo</button>
      <button class="btn btn-ghost" style="width:100%;justify-content:center" onclick="rcEnd()">← Elegir otra Variante</button>
    </div>`;
}

function rcAutoOpp() {
  const v = OPENING_DATA.variations[rcS.varIdx];
  const side = userSide();
  const turn = rcS.chess.turn() === 'w' ? 'white' : 'black';
  if (turn !== side && rcS.moveIdx < v.moves.length) {
    const token = rcS.sessionToken;
    setTimeout(() => {
      if (token !== rcS.sessionToken) return;
      const r = rcS.chess.move(v.moves[rcS.moveIdx], { sloppy: true });
      if (!r) return;
      rcS.moveIdx++;
      if (rcS.iboard) rcS.iboard.setLastMove(r.from, r.to, 'default');
      renderPgn('rc-history', v.moves.slice(0, rcS.moveIdx), rcS.moveIdx - 1, null, [], null, null, getNotationLang());
      rcUpdateProg();
      if (rcS.moveIdx >= v.moves.length) {
        rcCompleteVariation();
      }
    }, 480);
  } else if (rcS.moveIdx >= v.moves.length) {
    rcCompleteVariation();
  }
}

function rcHint() {
  const v = OPENING_DATA.variations[rcS.varIdx];
  if (rcS.moveIdx >= v.moves.length) return;
  doHint(rcS.hintState, rcS.chess, v.moves[rcS.moveIdx], rcS.iboard, 'rc-fb', 'rc-hint-btn', getNotationLang());
}

function rcFlip() { rcS.iboard && rcS.iboard.flip(); }
function rcReset() { rcStart(rcS.varIdx); }

function rcEnd() {
  rcS.sessionToken++;
  document.getElementById('rc-intro').style.display = '';
  document.getElementById('rc-active').style.display = 'none';
  renderReconstructionList();
}

function rcUpdateProg() {
  const v = OPENING_DATA.variations[rcS.varIdx], t = v.moves.length;
  const pct = t > 0 ? Math.round(rcS.moveIdx / t * 100) : 0;
  const moveLabel = Math.floor(rcS.moveIdx / 2) + 1;
  document.getElementById('rc-status-lbl').textContent = `Jugada ${moveLabel} de "${v.name}"`;
  document.getElementById('rc-prog').style.width = pct + '%';
  document.getElementById('rc-prog-txt').textContent = `${rcS.moveIdx}/${t} medias jugadas`;
}

/* ════════════════════════════════════════
   PESTAÑA: ENTRENAR CONTRA STOCKFISH (RF-XX)
   Independiente de estadísticas (RF-07); descarga PGN manual opcional
════════════════════════════════════════ */
let sfSession = null;
let sfDraft = null;

function ensureSfSession() {
  if (!sfSession) {
    sfSession = new StockfishTrainerSession({
      playBoardContainerId: 'sf-board',
      historyContainerId: 'sf-history',
      getNotationLang,
      getPieceImageUrl,
      isDrawingEnabled: isBoardDrawingEnabled,
      onStatusChange: sfRenderPlayStatus,
      onClockChange: sfRenderClock,
      onError: (msg) => showFB('sf-fb', 'err', escapeHtml(msg))
    });
  }
  return sfSession;
}

function renderStockfishList() {
  const listEl = document.getElementById('sf-var-list');
  if (!listEl) return;
  const flipped = userSide() === 'black';
  const lang = getNotationLang();
  listEl.innerHTML = naturalVarOrder().map(({ i }) => renderVariantRowHtml({
    varIdx: i,
    onClickExpr: `sfSelectVar(${i})`,
    includeDataIdx: true,
    showProgress: false,
    flipped,
    lang
  })).join('');
}

function initStockfish() {
  closeModal('modal-stockfish-config');
  if (sfSession) sfSession.destroy();
  sfDraft = null;
  document.getElementById('sf-list-view').style.display = '';
  document.getElementById('sf-play-view').style.display = 'none';
  clearFB('sf-fb');
  renderStockfishList();
}

function sfBackToList() {
  closeModal('modal-stockfish-config');
  if (sfSession) sfSession.finish();
  sfDraft = null;
  document.getElementById('sf-list-view').style.display = '';
  document.getElementById('sf-play-view').style.display = 'none';
  clearFB('sf-fb');
  renderStockfishList();
}

function sfSelectVar(idx) {
  const v = OPENING_DATA.variations[+idx];
  if (!v) return;
  const session = ensureSfSession();
  const openingColor = defaultRepertoireSide();

  document.getElementById('sf-list-view').style.display = 'none';
  document.getElementById('sf-play-view').style.display = '';
  clearFB('sf-fb');

  const playNameEl = document.getElementById('sf-play-var-name');
  if (playNameEl) playNameEl.innerHTML = `${escapeHtml(v.name)}${ecoPillHtml(v.eco)}`;

  session.prepareVariant({
    name: v.name,
    eco: v.eco || '',
    moves: v.moves || [],
    defaultColor: openingColor,
    resetDefaults: true
  });
  session.startSession();
}

function sfRenderConfigModal() {
  if (!sfDraft || !sfDraft.variant) return;
  const moves = sfDraft.variant.moves || [];

  const titleEl = document.getElementById('sf-config-var-title');
  if (titleEl) titleEl.innerHTML = `${escapeHtml(sfDraft.variant.name)}${ecoPillHtml(sfDraft.variant.eco)}`;

  const randBtn = document.getElementById('sf-mode-random');
  const specBtn = document.getElementById('sf-mode-specific');
  const specWrap = document.getElementById('sf-specific-wrap');
  const randNote = document.getElementById('sf-random-note');
  if (randBtn) randBtn.className = 'btn btn-sm u-inline-90 ' + (sfDraft.startMode === 'random' ? 'btn-primary' : 'btn-ghost');
  if (specBtn) specBtn.className = 'btn btn-sm u-inline-90 ' + (sfDraft.startMode === 'specific' ? 'btn-primary' : 'btn-ghost');
  if (specWrap) specWrap.style.display = sfDraft.startMode === 'specific' ? '' : 'none';
  if (randNote) randNote.style.display = sfDraft.startMode === 'random' ? '' : 'none';

  const wBtn = document.getElementById('sf-color-white');
  const bBtn = document.getElementById('sf-color-black');
  if (wBtn) wBtn.className = 'btn btn-sm u-inline-90 ' + (sfDraft.userColor === 'white' ? 'btn-primary' : 'btn-ghost');
  if (bBtn) bBtn.className = 'btn btn-sm u-inline-90 ' + (sfDraft.userColor === 'black' ? 'btn-primary' : 'btn-ghost');

  Object.keys(STOCKFISH_DIFFICULTY_LEVELS).forEach(key => {
    const btn = document.getElementById(`sf-diff-${key}`);
    if (btn) btn.className = 'btn btn-sm ' + (sfDraft.difficultyKey === key ? 'btn-primary' : 'btn-ghost');
  });

  Object.keys(STOCKFISH_TIME_CONTROLS).forEach(key => {
    const btn = document.getElementById(`sf-tc-${key}`);
    if (btn) btn.className = 'btn btn-sm ' + (sfDraft.timeControlKey === key ? 'btn-primary' : 'btn-ghost');
  });

  const defNote = document.getElementById('sf-default-color-note');
  if (defNote) {
    const defLabel = sfDraft.defaultColor === 'white' ? 'Blancas' : 'Negras';
    const curLabel = sfDraft.userColor === 'white' ? 'Blancas' : 'Negras';
    defNote.textContent = `Color asignado por la apertura: ${defLabel}. Jugarás con: ${curLabel}.`;
  }

  const posLbl = document.getElementById('sf-setup-pos-label');
  if (posLbl) {
    const previewChess = chessAt(moves, sfDraft.selectedPly);
    const turnLbl = previewChess.turn() === 'w' ? 'Blancas' : 'Negras';
    const plyLabel = formatPlyLabel(moves, sfDraft.selectedPly, getNotationLang());
    posLbl.textContent = `${plyLabel} · Turno inicial: ${turnLbl}`;
  }

  if (sfDraft.startMode === 'specific') {
    renderPgn(
      'sf-setup-pgn',
      moves,
      sfDraft.selectedPly - 1,
      (idx) => sfSelectPly(idx + 1),
      [],
      null,
      null,
      getNotationLang()
    );
  }
}

function sfOpenConfigModal() {
  if (!sfSession || !sfSession.variant) return;
  sfDraft = sfSession.getConfigSnapshot();
  sfRenderConfigModal();
  openModal('modal-stockfish-config');
}

function sfSetMode(mode) {
  if (!sfDraft) return;
  sfDraft.startMode = mode === 'specific' ? 'specific' : 'random';
  sfRenderConfigModal();
}

function sfSelectPly(ply) {
  if (!sfDraft || !sfDraft.variant) return;
  const maxPly = (sfDraft.variant.moves || []).length;
  const requested = Math.max(0, Math.min(maxPly, Number(ply) || 0));
  sfDraft.startMode = 'specific';
  sfDraft.selectedPly = sfDraft.validPlies.includes(requested)
    ? requested
    : sfDraft.validPlies[sfDraft.validPlies.length - 1];
  sfRenderConfigModal();
}

function sfSetColor(color) {
  if (!sfDraft) return;
  sfDraft.userColor = color === 'black' ? 'black' : 'white';
  sfRenderConfigModal();
}

function sfSetDifficulty(levelKey) {
  if (!sfDraft || !STOCKFISH_DIFFICULTY_LEVELS[levelKey]) return;
  sfDraft.difficultyKey = levelKey;
  sfRenderConfigModal();
}

function sfSetTimeControl(timeControlKey) {
  if (!sfDraft || !STOCKFISH_TIME_CONTROLS[timeControlKey]) return;
  sfDraft.timeControlKey = timeControlKey;
  sfRenderConfigModal();
}

function sfApplyConfig() {
  if (!sfSession || !sfDraft) return;
  const cfg = { ...sfDraft };
  closeModal('modal-stockfish-config');
  clearFB('sf-fb');
  sfSession.applyConfigAndStart(cfg);
}

function sfDownloadPgn() {
  if (!sfSession || !sfSession.initialFen) return;
  const pgnText = sfSession.buildSessionPgn();
  if (!pgnText) return;
  const rawName = (sfSession.variant?.name || 'entrenamiento').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const filename = `stockfish_${rawName || 'sesion'}.pgn`;
  const blob = new Blob([pgnText], { type: 'application/x-chess-pgn;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showFB('sf-fb', 'ok', `✓ PGN descargado (${escapeHtml(filename)}).`);
}

function sfRenderClock(clockState) {
  const panel = document.getElementById('sf-clock-panel');
  if (!panel) return;
  if (!clockState || !clockState.enabled) {
    panel.style.display = 'none';
    return;
  }
  panel.style.display = '';

  const userIsWhite = clockState.userColor !== 'black';
  const userSideKey = userIsWhite ? 'white' : 'black';
  const engineSideKey = userIsWhite ? 'black' : 'white';

  const applyClockBox = (prefix, sideKey, labelText) => {
    const box = document.getElementById(`sf-clock-${prefix}-box`);
    const lbl = document.getElementById(`sf-clock-${prefix}-label`);
    const timeEl = document.getElementById(`sf-clock-${prefix}-time`);
    const isWhite = sideKey === 'white';
    const isActive = clockState.running && clockState.activeSide === sideKey;
    const isLow = isWhite ? clockState.whiteLow : clockState.blackLow;
    const isFlagged = clockState.flaggedSide === sideKey;

    if (lbl) lbl.textContent = labelText;
    if (timeEl) timeEl.textContent = isWhite ? clockState.whiteText : clockState.blackText;
    if (box) {
      box.className = `sf-clock-box${isFlagged ? ' is-flagged' : isLow ? ' is-low' : isActive ? ' is-active' : ''}`;
    }
  };

  applyClockBox('engine', engineSideKey, `Stockfish (${engineSideKey === 'white' ? 'Blancas' : 'Negras'})`);
  applyClockBox('user', userSideKey, `Tú (${userSideKey === 'white' ? 'Blancas' : 'Negras'})`);
}

function sfRenderPlayStatus(info) {
  const badge = document.getElementById('sf-turn-badge');
  const textEl = document.getElementById('sf-turn-text');
  const detailEl = document.getElementById('sf-turn-detail');
  const metaEl = document.getElementById('sf-play-meta');

  if (badge) {
    const clsMap = {
      userTurn: 'is-user',
      thinking: 'is-thinking',
      engineTurn: 'is-engine',
      finished: 'is-finished'
    };
    badge.className = `sf-turn-badge ${clsMap[info.statusKey] || 'is-finished'}`;
  }
  if (textEl) textEl.textContent = info.label;
  if (detailEl) detailEl.textContent = info.detail || '';
  if (metaEl) {
    const colorLbl = info.userColor === 'white' ? 'Blancas' : 'Negras';
    const diffLbl = info.difficultyLabel || 'Intermedio';
    const tcLbl = info.timeControlLabel || 'Sin reloj';
    metaEl.textContent = `Juegas con ${colorLbl} · Nivel: ${diffLbl} · Ritmo: ${tcLbl} · Inicio: ${info.initialPlyLabel}`;
  }
}

function sfFlip() {
  if (sfSession) sfSession.flipBoard();
}

function sfRestart() {
  sfOpenConfigModal();
}

function sfFinish() {
  sfBackToList();
}

/* ════════════════════════════════════════
   PESTAÑA: PLAN DIARIO
════════════════════════════════════════ */
const DAILY_VAR_COUNT = PRACTICE_DEFAULTS.dailyVarCount;

function getTodayVarIndices() {
  const completed = Object.keys(loadData().daysDone || {}).length;
  const order = naturalVarOrder();
  const total = order.length;
  if (!total) return [];
  const start = (completed * DAILY_VAR_COUNT) % total;
  const result = [];
  for (let k = 0; k < DAILY_VAR_COUNT; k++) {
    result.push(order[(start + k) % total].i);
  }
  return result;
}

function buildDailyTasks() {
  const varIndices = getTodayVarIndices();
  const tasks = [];
  varIndices.forEach(i => {
    const v = OPENING_DATA.variations[i];
    tasks.push({
      key: `replay_${i}`,
      icon: '📚',
      title: `Catálogo de Variantes — ${v.name}`,
      desc: `Repasa ${v.name} jugada a jugada en Catálogo de Variantes.`,
      tab: 'replay',
      action: () => {
        initReplay();
        ovOpenVar(i);
      }
    });
    tasks.push({
      key: `recall_${i}`,
      icon: '🎯',
      title: `Adivina el Movimiento — ${v.name}`,
      desc: `Ejercicio de 10 posiciones para ${v.name}. Busca el 100%.`,
      tab: 'variations',
      action: () => recallStart(i)
    });
    tasks.push({
      key: `reconstruct_${i}`,
      icon: '♜',
      title: `Memorizar Variante — ${v.name}`,
      desc: `Juega ${v.name} de memoria de principio a fin.`,
      tab: 'reconstruction',
      action: () => rcStart(i)
    });
  });
  return tasks;
}

function getCurrentDay() { return Object.keys(loadData().daysDone || {}).length + 1; }

function initDaily() {
  renderWeekStrip();
  renderMonthDots();
  genDailyPlan();
  const day = getCurrentDay();
  document.getElementById('daily-cta-desc').textContent = `Día ${day}: Completa la variante asignada hoy y marca el día como terminado.`;
  document.getElementById('today-plan-label').textContent = `Plan de Hoy — Día ${day}`;
}

function renderWeekStrip() {
  const d = loadData(), el = document.getElementById('week-strip');
  if (!el) return;
  const total = Object.keys(d.daysDone || {}).length;
  const weekStart = Math.floor(total / 7) * 7;
  el.innerHTML = '';
  for (let i = 0; i < 7; i++) {
    const dn = weekStart + i + 1;
    const done = d.daysDone && d.daysDone[String(dn)];
    const isToday = dn === total + 1;
    const div = document.createElement('div');
    div.className = 'day-dot' + (done ? ' done' : '') + (isToday ? ' today' : '');
    div.innerHTML = `<div class="dn">${dn}</div><div class="dl">Día</div>${done ? '<div class="u-inline-101">✓</div>' : ''}`;
    el.appendChild(div);
  }
  document.getElementById('week-label').textContent = `Semana ${Math.floor(weekStart / 7) + 1} · Días ${weekStart + 1}–${weekStart + 7}`;
}

function renderMonthDots() {
  const d = loadData(), el = document.getElementById('month-dots');
  if (!el) return;
  const total = Object.keys(d.daysDone || {}).length;
  const currentDay = total + 1;
  el.innerHTML = '';
  for (let i = 1; i <= 30; i++) {
    const done = d.daysDone && d.daysDone[String(i)];
    const isToday = i === currentDay;
    const div = document.createElement('div');
    div.className = 'mdot' + (done ? ' done' : '') + (isToday && !done ? ' today' : '');
    div.title = `Día ${i}${done ? ' — Completado' : ''}${isToday ? ' — Hoy' : ''}`;
    el.appendChild(div);
  }
  document.getElementById('month-done-lbl').textContent = `${total}/30 días`;
}

function genDailyPlan() {
  const d = loadData();
  const saved = d.tasksDone || {};
  const el = document.getElementById('daily-plan-items');
  if (!el) return;
  const tasks = buildDailyTasks();

  let firstUndone = -1;
  for (let i = 0; i < tasks.length; i++) {
    if (!saved[tasks[i].key]) { firstUndone = i; break; }
  }

  const varIndices = getTodayVarIndices();
  let html = '';

  varIndices.forEach(i => {
    const v = OPENING_DATA.variations[i];
    const rpKey = `replay_${i}`, rcKey = `recall_${i}`, reKey = `reconstruct_${i}`;
    const rpDone = !!saved[rpKey], rcDone = !!saved[rcKey], reDone = !!saved[reKey];
    const varComplete = rpDone && rcDone && reDone;

    const rpIdx = tasks.findIndex(t => t.key === rpKey);
    const rcIdx = tasks.findIndex(t => t.key === rcKey);
    const reIdx = tasks.findIndex(t => t.key === reKey);

    html += `<div class="plan-var-group${varComplete ? ' var-group-done' : ''}" style="margin-bottom:14px">
      <div class="panel-label" style="font-size:11px;margin-bottom:6px;color:var(--text-muted)">${escapeHtml(v.name)}${ecoPillHtml(v.eco)} ${varComplete ? '<span style="color:var(--green)">✓</span>' : ''}</div>
      ${makeTaskRow(rpKey, rpDone, rpIdx === firstUndone, '📚', 'Explorar en Catálogo de Variantes', `Recorre ${escapeHtml(v.name)} jugada a jugada.`)}
      ${makeTaskRow(rcKey, rcDone, rcIdx === firstUndone, '🎯', 'Adivina el Movimiento', 'Ejercicio de 10 posiciones — busca el 100%.')}
      ${makeTaskRow(reKey, reDone, reIdx === firstUndone, '♜', 'Memorizar Variante', 'Juega la línea completa de memoria.')}
    </div>`;
  });

  el.innerHTML = html;
  updateDailyNextBtn();
}

function makeTaskRow(key, done, isCurrent, icon, title, desc) {
  return `<div class="plan-item${done ? ' done' : ''}${isCurrent ? ' current-task' : ''}" id="plan-item-${key}">
    <div class="check-box" id="plan-chk-${key}">${done ? '✓' : ''}</div>
    <div class="pi-body">
      <div class="pi-title">${icon} ${title}</div>
      <div class="pi-desc">${desc}</div>
    </div>
    <div class="pi-action">
      <button class="btn ${isCurrent ? 'btn-primary' : 'btn-ghost'} btn-sm" onclick="dailyGoTaskByKey('${key}')">${done ? '↺ Repetir' : 'Ir →'}</button>
    </div>
  </div>`;
}

function updateDailyNextBtn() {
  const d = loadData(), saved = d.tasksDone || {};
  const tasks = buildDailyTasks();
  let nextTask = null;
  for (const t of tasks) { if (!saved[t.key]) { nextTask = t; break; } }
  const area = document.getElementById('daily-next-area');
  const btn = document.getElementById('daily-next-btn');
  if (!area || !btn) return;
  area.style.display = '';
  if (!nextTask) {
    btn.textContent = '✓ Tareas del día listas — ¡marcar día completado!';
    btn.onclick = markDayComplete;
  } else {
    btn.textContent = `→ Siguiente: ${nextTask.icon} ${nextTask.title}`;
    btn.onclick = () => dailyGoTaskByKey(nextTask.key);
  }
}

function dailyStartCurrent() {
  const d = loadData(), saved = d.tasksDone || {};
  const tasks = buildDailyTasks();
  for (const t of tasks) { if (!saved[t.key]) { dailyGoTaskByKey(t.key); return; } }
  markDayComplete();
}

function dailyGoTaskByKey(key) {
  const allTasks = buildDailyTasks();
  const t = allTasks.find(x => x.key === key);
  if (!t) return;
  showTab(t.tab);
  setTimeout(() => t.action(), 80);
}

function dailyNextTask() {
  const d = loadData(), saved = d.tasksDone || {};
  const tasks = buildDailyTasks();
  for (const t of tasks) { if (!saved[t.key]) { dailyGoTaskByKey(t.key); return; } }
  markDayComplete();
}

function markTaskDoneByKey(key) {
  const d = loadData();
  if (!d.tasksDone) d.tasksDone = {};
  if (!d.tasksDone[key]) {
    d.tasksDone[key] = true;
    saveData(d);
  }
  const item = document.getElementById(`plan-item-${key}`);
  const chk = document.getElementById(`plan-chk-${key}`);
  if (item) { item.classList.add('done'); item.classList.remove('current-task'); }
  if (chk) chk.textContent = '✓';
  updateDailyNextBtn();
}

function markDayComplete() {
  const day = getCurrentDay();
  const d = loadData();
  if (!d.daysDone) d.daysDone = {};
  d.daysDone[String(day)] = true;
  d.tasksDone = {};
  saveData(d);
  updateStreak();
  renderWeekStrip();
  renderMonthDots();
  document.getElementById('today-plan-label').textContent = `Día ${day} — ¡Completado! ✓`;
  document.getElementById('daily-cta-desc').textContent = `Día ${day} registrado. Vuelve mañana para el Día ${day + 1}.`;
  updateHeaderStats();
  genDailyPlan();
}

/* ════════════════════════════════════════
   PESTAÑA: PROGRESO
════════════════════════════════════════ */
function initProgress() {
  const d = loadData(), vars = OPENING_DATA.variations.length;
  const mast = masteredCountFromData(d);
  let att = 0, corr = 0;
  for (let i = 0; i < vars; i++) {
    const s = d.varStats[i] || {};
    att += s.att || 0;
    corr += s.ok || 0;
  }
  const mp = vars > 0 ? Math.round(mast / vars * 100) : 0;
  const acc = att > 0 ? Math.round(corr / att * 100) : 0;
  document.getElementById('p-mastery').textContent = mp + '%';
  document.getElementById('p-acc').textContent = acc + '%';
  document.getElementById('p-streak').textContent = d.streak || 0;
  document.getElementById('p-total').textContent = d.totalDrills || 0;
  renderProgressDayTracker(d);

  document.getElementById('p-var-list').innerHTML = naturalVarOrder().map(({ i }) => {
    const v = OPENING_DATA.variations[i];
    const s = d.varStats[i] || {}, a = s.att || 0;
    const p = getVariantMasteryPct(d, i);
    const isMast = p >= 100;
    return `<div class="var-row${isMast ? ' mastered' : ''}" style="cursor:pointer" onclick="showTab('reconstruction');setTimeout(()=>rcStart(${i}),80)" title="Abrir en Memorizar Variante">
      <div class="var-name"><strong>${escapeHtml(v.name)}</strong>${ecoPillHtml(v.eco)}</div>
      <div class="u-inline-102"><div class="prog-bar u-inline-38"><div class="prog-fill js-var-fill${p >= 80 ? ' green' : ''}" data-pct="${p}"></div></div></div>
      <div class="var-pct">${(a || isMast) ? p + '%' : '—'}</div>
      <div class="u-inline-104">${a} intentos</div>
    </div>`;
  }).join('');
  document.querySelectorAll('.js-var-fill').forEach(el => { el.style.width = `${Number(el.dataset.pct) || 0}%`; });

  renderAchievements(d, mast, vars, d.totalDrills || 0, acc);
  renderChecklist();
}

function renderProgressDayTracker(d) {
  const el = document.getElementById('p-day-tracker');
  if (!el) return;
  const daysDone = d.daysDone || {};
  const total = Object.keys(daysDone).length;
  const currentDay = total + 1;
  let html = '';
  for (let i = 1; i <= 30; i++) {
    const done = !!daysDone[String(i)];
    const isToday = i === currentDay && !done;
    html += `<div class="progress-day-dot${done ? ' done' : ''}${isToday ? ' today' : ''}" title="Día ${i}${done ? ' completado' : ''}${isToday ? ' (hoy)' : ''}"></div>`;
  }
  el.innerHTML = html;
}

function renderAchievements(d, mast, vars, drills, acc) {
  const streak = d.streak || 0, days = Object.keys(d.daysDone || {}).length;
  const achs = [
    { icon: '🎯', label: 'Primera Sesión', ok: drills >= 1, how: 'Completa 1 intento evaluado.' },
    { icon: '🔥', label: 'Racha de 3 Días', ok: streak >= 3, how: 'Entrena durante 3 días seguidos.' },
    { icon: '📖', label: 'Erudito (50 intentos)', ok: drills >= 50, how: 'Alcanza 50 intentos evaluados.' },
    { icon: '🏅', label: 'Medio Camino', ok: mast / Math.max(vars, 1) >= 0.5, how: 'Domina al menos el 50% de variantes.' },
    { icon: '👑', label: 'Dominio Total', ok: mast === vars && vars > 0, how: 'Domina todas las variantes de la apertura.' },
    { icon: '💯', label: 'Precisión Perfecta', ok: acc === 100 && drills >= 5, how: 'Mantén 100% de precisión con 5+ intentos.' },
    { icon: '📅', label: 'Guerrero del Mes', ok: days >= 30, how: 'Completa 30 días de entrenamiento.' }
  ];
  document.getElementById('achievements').innerHTML = `<div class="three-col">${achs.map(a => `<div class="stat-card progress-achievement ${a.ok ? 'is-earned' : 'is-locked'}"><div class="u-inline-106">${a.icon}</div><div class="progress-achievement-label ${a.ok ? 'is-earned' : 'is-locked'}">${a.label}</div><div class="progress-achievement-how ${a.ok ? 'is-earned' : 'is-locked'}">${a.how}</div></div>`).join('')}</div>`;
}

/* ════════════════════════════════════════
   CONFIGURACIÓN Y MODALES
════════════════════════════════════════ */
function updateBoardDrawingUI() {
  const enabled = isBoardDrawingEnabled();
  const onBtn = document.getElementById('draw-on');
  const offBtn = document.getElementById('draw-off');
  if (onBtn) onBtn.className = 'btn btn-sm ' + (enabled ? 'btn-primary' : 'btn-ghost');
  if (offBtn) offBtn.className = 'btn btn-sm ' + (!enabled ? 'btn-primary' : 'btn-ghost');
}

function setBoardDrawingPref(enabled, noSave = false) {
  const val = !!enabled;
  if (!noSave) {
    const d = loadData();
    if (!d.settings) d.settings = {};
    d.settings.drawingEnabled = val;
    saveData(d);
  }
  const onBtn = document.getElementById('draw-on');
  const offBtn = document.getElementById('draw-off');
  if (onBtn) onBtn.className = 'btn btn-sm ' + (val ? 'btn-primary' : 'btn-ghost');
  if (offBtn) offBtn.className = 'btn btn-sm ' + (!val ? 'btn-primary' : 'btn-ghost');

  if (!noSave) {
    updateBoardDrawingUI();
    if (ovViewer) {
      if (!val) ovViewer.clearUserShapes();
      else ovViewer.syncBoard();
    }
    if (sfSession) {
      if (!val) sfSession.clearUserShapes();
      else sfSession.syncBoards();
    }
    [vtS.iboard, rcS.iboard].forEach(ctrl => {
      if (!ctrl) return;
      if (!val && typeof ctrl.clearUserShapes === 'function') {
        ctrl.clearUserShapes();
      } else if (typeof ctrl.sync === 'function') {
        ctrl.sync();
      }
    });
  }
}

function toggleBoardDrawing() {
  setBoardDrawingPref(!isBoardDrawingEnabled(), false);
}

function setBoardThemePref(theme, noSave = false) {
  Object.keys(BOARD_THEMES).forEach(t => {
    const btn = document.getElementById(`btheme-${t}`);
    if (btn) btn.className = 'btn btn-sm u-inline-90 ' + (t === theme ? 'btn-primary' : 'btn-ghost');
  });
  if (!noSave) {
    const d = loadData();
    if (!d.settings) d.settings = {};
    d.settings.boardTheme = theme;
    saveData(d);
    applyBoardThemeToDom(theme);
  }
}

function setUiThemePref(theme, noSave = false) {
  const safeTheme = UI_THEMES[theme] ? theme : 'light';
  Object.keys(UI_THEMES).forEach(t => {
    const btn = document.getElementById(`uitheme-${t}`);
    if (btn) btn.className = 'btn btn-sm u-inline-90 ' + (t === safeTheme ? 'btn-primary' : 'btn-ghost');
  });
  applyUiThemeToDom(safeTheme);
  if (!noSave) {
    const d = loadData();
    if (!d.settings) d.settings = {};
    d.settings.uiTheme = safeTheme;
    saveData(d);
    saveUiThemeShared(safeTheme);
  }
}

function setPieceSetPref(pieceSet, noSave = false) {
  Object.keys(PIECE_SETS).forEach(p => {
    const btn = document.getElementById(`pset-${p}`);
    if (btn) btn.className = 'btn btn-sm piece-opt-btn ' + (p === pieceSet ? 'btn-primary' : 'btn-ghost');
  });
  if (!noSave) {
    const d = loadData();
    if (!d.settings) d.settings = {};
    d.settings.pieceSet = pieceSet;
    saveData(d);
  }
}

function openModal(id) {
  if (id === 'modal-settings') {
    setSide(userSide(), true);
    setNotationLang(getNotationLang(), true);
    setBoardDrawingPref(isBoardDrawingEnabled(), true);
    setBoardThemePref(getBoardTheme(), true);
    setUiThemePref(getUiTheme(), true);
    setPieceSetPref(getPieceSet(), true);
  }
  document.getElementById(id).classList.add('open');
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove('open');
}

function setSide(side, noSave) {
  document.getElementById('side-w').className = 'btn btn-sm ' + (side === 'white' ? 'btn-primary' : 'btn-ghost');
  document.getElementById('side-b').className = 'btn btn-sm ' + (side === 'black' ? 'btn-primary' : 'btn-ghost');
  if (!noSave) {
    const d = loadData();
    if (!d.settings) d.settings = {};
    d.settings.side = side;
    d.settings.sideCustomized = true;
    saveData(d);
  }
}

function setNotationLang(lang, noSave) {
  document.getElementById('not-es').className = 'btn btn-sm ' + (lang === 'es' ? 'btn-primary' : 'btn-ghost');
  document.getElementById('not-en').className = 'btn btn-sm ' + (lang === 'en' ? 'btn-primary' : 'btn-ghost');
  if (!noSave) {
    const d = loadData();
    if (!d.settings) d.settings = {};
    d.settings.notationLang = lang;
    saveData(d);
  }
}

function saveSettings() {
  const side = document.getElementById('side-w').className.includes('btn-primary') ? 'white' : 'black';
  const lang = document.getElementById('not-es').className.includes('btn-primary') ? 'es' : 'en';
  const drawEnabled = document.getElementById('draw-on').className.includes('btn-primary');
  const boardTheme = Object.keys(BOARD_THEMES).find(t => document.getElementById(`btheme-${t}`)?.className.includes('btn-primary')) || 'classic';
  const uiTheme = Object.keys(UI_THEMES).find(t => document.getElementById(`uitheme-${t}`)?.className.includes('btn-primary')) || 'light';
  const pieceSet = Object.keys(PIECE_SETS).find(p => document.getElementById(`pset-${p}`)?.className.includes('btn-primary')) || 'merida-shadow';

  setSide(side, false);
  setNotationLang(lang, false);
  setBoardDrawingPref(drawEnabled, false);
  setBoardThemePref(boardTheme, false);
  setUiThemePref(uiTheme, false);
  setPieceSetPref(pieceSet, false);
  closeModal('modal-settings');

  if (ovViewer) ovViewer.setOrientation(side);
  if (sfSession) sfSession.syncBoards();
  [vtS.iboard, rcS.iboard].forEach(ctrl => {
    if (!ctrl) return;
    ctrl.setOrientation(side);
  });

  const activeTab = document.querySelector('.nav-item.active')?.dataset?.tab;
  if (activeTab === 'replay') {
    const studyVisible = document.getElementById('ov-study-view')?.style.display !== 'none';
    if (studyVisible) {
      ovRefresh();
      renderReplayVarList();
    } else {
      initReplay();
    }
  } else if (activeTab === 'variations') {
    renderVariationsList();
  } else if (activeTab === 'reconstruction') {
    renderReconstructionList();
  } else if (activeTab === 'stockfish') {
    renderStockfishList();
  } else if (activeTab === 'overview' || activeTab === 'daily' || activeTab === 'progress') {
    TAB_INIT[activeTab]();
  }
}

function doReset() {
  localStorage.removeItem(SK);
  closeModal('modal-reset');
  location.reload();
}

/* ════════════════════════════════════════
   NAVEGACIÓN ENTRE PESTAÑAS
════════════════════════════════════════ */
const TAB_INIT = {
  overview: initOverview,
  replay: initReplay,
  variations: initVariations,
  reconstruction: initReconstruction,
  stockfish: initStockfish,
  daily: initDaily,
  progress: initProgress
};

function showTab(id) {
  if (id !== 'stockfish' && sfSession) {
    sfSession.destroy();
  }
  if (id !== 'replay' && ovJca) {
    ovJca.reset({ terminateEngine: true });
  }
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(t => t.classList.remove('active'));
  const view = document.getElementById('view-' + id);
  if (!view) return;
  view.classList.add('active');
  const t = document.querySelector(`[data-tab="${id}"]`);
  if (t) t.classList.add('active');
  const lbl = document.getElementById('topbar-tab-label');
  if (lbl) lbl.textContent = TAB_LABELS[id] || id;
  if (TAB_INIT[id]) TAB_INIT[id]();

  const col = document.getElementById('sidebar-collapsible');
  const btn = document.getElementById('sidebar-hamburger');
  if (col) col.classList.remove('open');
  if (btn) btn.classList.remove('is-open');
  window.scrollTo(0, 0);
}

document.querySelectorAll('.modal-overlay').forEach(m => m.addEventListener('click', e => {
  if (e.target === m) closeModal(m.id);
}));

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.open').forEach(m => closeModal(m.id));
  }
});

function toggleDesktopSidebar(forceState = null) {
  const shell = document.querySelector('.app-shell');
  const btn = document.getElementById('sidebar-collapse-btn');
  if (!shell) return;
  const collapsed = forceState !== null ? forceState : !shell.classList.contains('sidebar-collapsed');
  shell.classList.toggle('sidebar-collapsed', collapsed);
  if (btn) {
    btn.textContent = collapsed ? '☰ Mostrar Menú' : '◀ Ocultar Menú';
  }
  try { localStorage.setItem('chess_sys_sidebar_collapsed', collapsed ? '1' : '0'); } catch (e) {}
}

function restoreDesktopSidebarState() {
  try {
    const saved = localStorage.getItem('chess_sys_sidebar_collapsed');
    if (saved === '1' || (saved === null && window.innerWidth <= 860)) {
      toggleDesktopSidebar(true);
    } else {
      toggleDesktopSidebar(false);
    }
  } catch (e) {}
}

window.addEventListener('resize', () => {
  if (ovViewer) ovViewer.syncBoard();
  if (sfSession) sfSession.syncBoards();
  if (vtS.iboard) vtS.iboard.sync();
  if (rcS.iboard) rcS.iboard.sync();
});

document.addEventListener('DOMContentLoaded', () => {
  applyUiThemeToDom();
  applyBoardThemeToDom();
  restoreDesktopSidebarState();
  updateBoardDrawingUI();
  initOverview();
});

function toggleMobileSidebar() {
  const col = document.getElementById('sidebar-collapsible');
  const btn = document.getElementById('sidebar-hamburger');
  const open = col.classList.toggle('open');
  btn.classList.toggle('is-open', open);
}

Object.assign(window, {
  showTab,
  openModal,
  closeModal,
  toggleMobileSidebar,
  toggleDesktopSidebar,
  toggleBoardDrawing,
  setBoardDrawingPref,
  setBoardThemePref,
  setUiThemePref,
  setPieceSetPref,
  setSide,
  setNotationLang,
  saveSettings,
  doReset,
  ovOpenVar,
  ovBackList,
  ovLoadVar,
  ovStep,
  ovReset,
  ovFwd,
  ovFlip,
  toggleChecklist,
  showVarList,
  recallStart,
  recallGoAgain,
  recallNextPos,
  vtHint,
  vtFlip,
  rcStartRandom,
  rcStart,
  rcHint,
  rcFlip,
  rcReset,
  rcEnd,
  sfSelectVar,
  sfBackToList,
  sfOpenConfigModal,
  sfSetMode,
  sfSelectPly,
  sfSetColor,
  sfSetDifficulty,
  sfSetTimeControl,
  sfApplyConfig,
  sfDownloadPgn,
  sfFlip,
  sfRestart,
  sfFinish,
  dailyStartCurrent,
  dailyGoTaskByKey,
  dailyNextTask,
  markDayComplete,
  randVarIdx
});