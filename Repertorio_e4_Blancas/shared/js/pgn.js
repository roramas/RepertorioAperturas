// shared/js/pgn.js — Formateo de notación PGN, comentarios, subvariantes, NAGs y números circulados [%cnl] (v1.0.0)
// Módulo desacoplado: sin dependencias de storage.js ni OPENING_DATA.
'use strict';

import { PIECE_NAMES_ES, PGN_NAG_SYMBOLS } from './config.js';
import { formatSan, findMoveDetailsForSan } from './chess_utils.js';

function pgnNagColorClass(nags = []) {
  if (!Array.isArray(nags) || !nags.length) return '';
  if (nags.includes(4) || nags.includes(2) || nags.includes(19) || nags.includes(17)) return 'nag-red';
  if (nags.includes(6) || nags.includes(15)) return 'nag-yellow';
  if (nags.includes(5) || nags.includes(14) || nags.includes(16) || nags.includes(18)) return 'nag-green';
  if (nags.includes(3) || nags.includes(1) || nags.includes(7) || nags.includes(8)) return 'nag-blue';
  if (nags.includes(13) || nags.includes(10) || nags.includes(11)) return 'nag-purple';
  return '';
}

function pgnLastMoveBrush(nodes, moveIndex) {
  const node = Array.isArray(nodes) ? nodes[moveIndex] : null;
  const nags = node?.nags || [];
  if (nags.includes(4) || nags.includes(2) || nags.includes(19) || nags.includes(17)) return 'red';
  if (nags.includes(6) || nags.includes(15)) return 'yellow';
  if (nags.includes(5) || nags.includes(14) || nags.includes(16) || nags.includes(18)) return 'green';
  if (nags.includes(3) || nags.includes(1) || nags.includes(7) || nags.includes(8)) return 'blue';
  if (nags.includes(13) || nags.includes(10) || nags.includes(11)) return 'purple';
  return 'default';
}

function pgnLastMoveBadge(nodes, moveIndex) {
  const node = Array.isArray(nodes) ? nodes[moveIndex] : null;
  const nags = node?.nags || [];
  if (!nags.length) return '';
  const priorityOrder = [4, 2, 3, 1, 5, 6, 8, 7, 18, 16, 14, 11, 10, 13, 19, 17, 15];
  for (const code of priorityOrder) {
    if (nags.includes(code) && PGN_NAG_SYMBOLS[code]) {
      return PGN_NAG_SYMBOLS[code];
    }
  }
  const firstKnown = nags.find(code => PGN_NAG_SYMBOLS[code]);
  return firstKnown ? PGN_NAG_SYMBOLS[firstKnown] : '';
}

function pgnAnnotationText(annotation) {
  if (!annotation) return '';
  return String(annotation.comment || '')
    .replace(/\[%[^\]]+\]/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pgnAnnotationClock(annotation) {
  const comment = String(annotation?.comment || '');
  const match = comment.match(/\[%clk\s+([^\]]+)\]/i);
  return match ? match[1].trim() : '';
}

function pgnNodeShapes(nodes, moveIndex) {
  const node = Array.isArray(nodes) ? nodes[moveIndex] : null;
  if (!node) return [];
  if (Array.isArray(node.shapes) && node.shapes.length) {
    return node.shapes.map(sh => ({ ...sh }));
  }
  if (!node.comment) return [];
  const comment = String(node.comment);
  const shapes = [];
  const brushFor = code => ({ G: 'green', R: 'red', Y: 'yellow', B: 'blue' }[code] || 'green');

  for (const cal of comment.matchAll(/\[%cal\s+([^\]]+)\]/gi)) {
    cal[1].split(',').forEach(item => {
      const match = item.trim().match(/^([GRYB])([a-h][1-8])([a-h][1-8])$/i);
      if (match) {
        shapes.push({
          orig: match[2].toLowerCase(),
          dest: match[3].toLowerCase(),
          brush: brushFor(match[1].toUpperCase())
        });
      }
    });
  }

  for (const csl of comment.matchAll(/\[%csl\s+([^\]]+)\]/gi)) {
    csl[1].split(',').forEach(item => {
      const match = item.trim().match(/^([GRYB])([a-h][1-8])$/i);
      if (match) {
        shapes.push({
          orig: match[2].toLowerCase(),
          brush: brushFor(match[1].toUpperCase())
        });
      }
    });
  }

  for (const cnl of comment.matchAll(/\[%cnl\s+([^\]]+)\]/gi)) {
    cnl[1].split(',').forEach(item => {
      const match = item.trim().match(/^([GRYB])?([a-h][1-8]):([0-9])$/i);
      if (match) {
        shapes.push({
          orig: match[2].toLowerCase(),
          brush: brushFor((match[1] || 'G').toUpperCase()),
          label: match[3]
        });
      }
    });
  }

  return shapes;
}

function appendLineBreak(container) {
  const br = document.createElement('span');
  br.className = 'pgn-line-break';
  container.appendChild(br);
}

function buildSubvarElement(sv, svIdx, branchAt, activeSubvar, onClickSubMove, notationLang = 'es') {
  const svBox = document.createElement('span');
  svBox.className = 'pgn-subvar';
  svBox.appendChild(document.createTextNode('('));
  sv.moves.forEach((sm, smIdx) => {
    const absPly = branchAt + smIdx;
    if (absPly % 2 === 0) {
      const sn = document.createElement('span');
      sn.className = 'pgn-num';
      sn.textContent = (Math.floor(absPly / 2) + 1) + '. ';
      svBox.appendChild(sn);
    } else if (smIdx === 0) {
      const sn = document.createElement('span');
      sn.className = 'pgn-num';
      sn.textContent = (Math.floor(absPly / 2) + 1) + '... ';
      svBox.appendChild(sn);
    }
    const sAnn = Array.isArray(sv.nodes) ? sv.nodes[smIdx] : null;
    const sNagColor = sAnn ? pgnNagColorClass(sAnn.nags) : '';
    const isSubActive = activeSubvar && activeSubvar.branchAt === branchAt && activeSubvar.subIdx === svIdx && activeSubvar.subMoveIdx === smIdx;
    const smEl = document.createElement('span');
    smEl.className = `pgn-subvar-move${isSubActive ? ' active' : ''} ${sNagColor}`.trim();
    smEl.textContent = formatSan(sm, notationLang);
    if (onClickSubMove) {
      const bAt = branchAt, sI = svIdx, mI = smIdx;
      smEl.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onClickSubMove(bAt, sI, mI);
      });
    }
    svBox.appendChild(smEl);

    if (sAnn) {
      const sNags = (sAnn.nags || []).map(nag => PGN_NAG_SYMBOLS[nag] || `$${nag}`);
      if (sNags.length) {
        const nagEl = document.createElement('span');
        nagEl.className = `pgn-nag ${sNagColor}`.trim();
        nagEl.textContent = sNags.join('');
        svBox.appendChild(nagEl);
      }
      const sCom = pgnAnnotationText(sAnn);
      if (sCom) {
        const cEl = document.createElement('span');
        cEl.className = 'pgn-comment';
        cEl.textContent = sCom;
        svBox.appendChild(cEl);
      }
    }
    if (smIdx < sv.moves.length - 1) svBox.appendChild(document.createTextNode(' '));
  });
  svBox.appendChild(document.createTextNode(')'));
  return svBox;
}

function renderPgn(elId, moves, activeIdx = -1, onClickMove = null, nodes = [], activeSubvar = null, onClickSubMove = null, notationLang = 'es') {
  const el = typeof elId === 'string' ? document.getElementById(elId) : elId;
  if (!el) return;
  el.innerHTML = '';
  let mn = 1;
  let needMoveNumberAfterBreak = false;

  for (let i = 0; i < moves.length; i++) {
    if (i % 2 === 0) {
      const n = document.createElement('span');
      n.className = 'pgn-num';
      n.textContent = mn + '. ';
      el.appendChild(n);
      mn++;
    } else if (needMoveNumberAfterBreak) {
      const n = document.createElement('span');
      n.className = 'pgn-num';
      n.textContent = (Math.floor(i / 2) + 1) + '... ';
      el.appendChild(n);
    }
    needMoveNumberAfterBreak = false;

    const isMainActive = !activeSubvar && i === activeIdx;
    const annotation = Array.isArray(nodes) ? nodes[i] : null;
    const nagColor = annotation ? pgnNagColorClass(annotation.nags) : '';

    const m = document.createElement('span');
    m.className = `pgn-move ${isMainActive ? 'active' : i < activeIdx ? 'done' : 'future'} ${nagColor}`.trim();
    m.textContent = formatSan(moves[i], notationLang);
    if (onClickMove) {
      m.style.cursor = 'pointer';
      const idx = i;
      m.addEventListener('click', () => onClickMove(idx));
    }
    el.appendChild(m);

    let comment = '';
    let clock = '';
    if (annotation) {
      const nags = (annotation.nags || []).map(nag => PGN_NAG_SYMBOLS[nag] || `$${nag}`);
      if (nags.length) {
        const nagEl = document.createElement('span');
        nagEl.className = `pgn-nag ${nagColor}`.trim();
        nagEl.textContent = nags.join('');
        el.appendChild(nagEl);
      }
      comment = pgnAnnotationText(annotation);
      clock = pgnAnnotationClock(annotation);
    }

    const subvars = (nodes && nodes[i] && Array.isArray(nodes[i].subvariations)) ? nodes[i].subvariations : [];
    const validSubvars = subvars.filter(sv => sv && Array.isArray(sv.moves) && sv.moves.length);
    const hasComment = Boolean(comment || clock);
    const hasSubvars = validSubvars.length > 0;

    if (hasComment) {
      appendLineBreak(el);
      const commentBlock = document.createElement('div');
      commentBlock.className = 'pgn-comment-block';

      if (comment) {
        const commentEl = document.createElement('span');
        commentEl.className = 'pgn-comment';
        commentEl.textContent = comment;
        commentBlock.appendChild(commentEl);
      }
      if (clock) {
        const clockEl = document.createElement('span');
        clockEl.className = 'pgn-clock';
        clockEl.textContent = `⏱ ${clock}`;
        commentBlock.appendChild(clockEl);
      }

      validSubvars.forEach((sv, svIdx) => {
        commentBlock.appendChild(document.createTextNode(' '));
        commentBlock.appendChild(buildSubvarElement(sv, svIdx, i, activeSubvar, onClickSubMove, notationLang));
      });

      el.appendChild(commentBlock);
    } else if (hasSubvars) {
      validSubvars.forEach((sv, svIdx) => {
        el.appendChild(document.createTextNode(' '));
        el.appendChild(buildSubvarElement(sv, svIdx, i, activeSubvar, onClickSubMove, notationLang));
      });
    }

    if ((hasComment || hasSubvars) && i < moves.length - 1) {
      appendLineBreak(el);
      needMoveNumberAfterBreak = (i % 2 === 0);
    } else {
      el.appendChild(document.createTextNode(' '));
    }
  }

  const activeEl = el.querySelector('.pgn-subvar-move.active') || el.querySelector('.pgn-move.active');
  if (activeEl && el.scrollHeight > el.clientHeight) {
    const top = activeEl.offsetTop - el.offsetTop - Math.floor(el.clientHeight / 2) + 12;
    el.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
  } else if (!activeEl && activeIdx < 0) {
    el.scrollTo({ top: 0, behavior: 'auto' });
  }
}

function showFB(id, type, msg) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = `<div class="fb ${type}">${msg}</div>`;
}
function clearFB(id) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = '';
}

function hintInfoForPosition(chess, expectedSan) {
  const moveObj = findMoveDetailsForSan(chess, expectedSan);
  const pt = moveObj ? moveObj.piece : 'p';
  return {
    sq: moveObj ? moveObj.from : null,
    to: moveObj ? moveObj.to : null,
    name: PIECE_NAMES_ES[pt] || 'Pieza',
    san: expectedSan
  };
}

function makeHintState() { return { stage: 0 }; }

function doHint(hState, chess, expectedSan, boardCtrl, feedbackId, btnId, notationLang = 'es') {
  hState.stage++;
  const info = hintInfoForPosition(chess, expectedSan);
  if (hState.stage === 1) {
    if (info.sq && boardCtrl) boardCtrl.showHintSq(info.sq);
    showFB(feedbackId, 'hint', `👁 Mueve tu <strong>${info.name}</strong>`);
    const b = document.getElementById(btnId);
    if (b) b.textContent = '👁 Mostrar Jugada';
  } else {
    if (info.sq && info.to && boardCtrl) {
      boardCtrl.setShapes([{ orig: info.sq, dest: info.to, brush: 'yellow' }]);
    }
    showFB(feedbackId, 'hint', `👁 Respuesta: <strong>${formatSan(expectedSan, notationLang)}</strong>`);
    const b = document.getElementById(btnId);
    if (b) b.textContent = '👁 Pista';
    hState.stage = 0;
  }
}

function resetHintState(hState, btnId) {
  hState.stage = 0;
  const b = document.getElementById(btnId);
  if (b) b.textContent = '👁 Pista';
}

export {
  PGN_NAG_SYMBOLS,
  pgnNagColorClass,
  pgnLastMoveBrush,
  pgnLastMoveBadge,
  pgnAnnotationText,
  pgnAnnotationClock,
  pgnNodeShapes,
  renderPgn,
  showFB,
  clearFB,
  hintInfoForPosition,
  makeHintState,
  doHint,
  resetHintState
};