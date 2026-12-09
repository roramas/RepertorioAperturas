// shared/js/board.js — Renderizador visual responsivo del tablero, flechas, círculos y números circulados (v1.1.0)
// Módulo desacoplado: recibe dependencias opcionales por configuración sin acoplarse a storage.js ni OPENING_DATA.
'use strict';

import { BOARD_ARROW_COLORS, BOARD_SOLID_COLORS, PIECE_SETS } from './config.js';
import { getLegalDestsMap } from './chess_utils.js';

function createDefaultPieceUrlResolver(piecesBasePath = '../shared/pieces', pieceSet = 'merida-shadow') {
  const setKey = PIECE_SETS[pieceSet] ? pieceSet : 'merida-shadow';
  const ext = PIECE_SETS[setKey]?.ext || 'png';
  const base = String(piecesBasePath || '../shared/pieces').replace(/\/+$/, '');
  return (color, type) => `${base}/${setKey}/${color}${type}.${ext}`;
}

function createVisualBoard(containerOrId, chess, opts = {}) {
  const el = typeof containerOrId === 'string'
    ? document.getElementById(containerOrId)
    : containerOrId;
  if (!el) return null;

  const boardId = el.id || (typeof containerOrId === 'string' ? containerOrId : 'chessboard');
  const resolvePieceImageUrl = typeof opts.getPieceImageUrl === 'function'
    ? opts.getPieceImageUrl
    : createDefaultPieceUrlResolver(opts.piecesBasePath, opts.pieceSet);
  const checkDrawingEnabled = typeof opts.isDrawingEnabled === 'function'
    ? opts.isDrawingEnabled
    : () => (opts.drawingEnabled !== false);

  let currentChess = chess;
  let orientation = opts.flipped ? 'black' : 'white';
  let lastMove = opts.lastMove || undefined;
  let lastMoveBrush = opts.lastMoveBrush || 'default';
  let lastMoveBadge = opts.lastMoveBadge || '';
  let showLastMoveArrow = opts.showLastMoveArrow === true;
  let customShapes = opts.shapes || [];
  let analysisShapes = Array.isArray(opts.analysisShapes) ? [...opts.analysisShapes] : [];
  let analysisBadges = Array.isArray(opts.analysisBadges) ? [...opts.analysisBadges] : [];
  let userShapes = [];
  let locked = !!opts.locked;
  let selectedSq = null;
  let dragFrom = null;
  let pointerDownSq = null;
  let rightDragFrom = null;
  let dragState = null;
  let hintTimer = null;

  function clearHintTimer() {
    if (hintTimer !== null) {
      clearTimeout(hintTimer);
      hintTimer = null;
    }
  }

  function squareFromClientPoint(clientX, clientY) {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const colIdx = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const rowIdx = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (colIdx < 0 || colIdx >= 8 || rowIdx < 0 || rowIdx >= 8) return null;
    const isFlipped = orientation === 'black';
    const fReal = isFlipped ? 7 - colIdx : colIdx;
    const rReal = isFlipped ? rowIdx : 7 - rowIdx;
    return 'abcdefgh'[fReal] + '12345678'[rReal];
  }

  function applyDragHighlights(fromSq, dests) {
    el.querySelectorAll('.sq').forEach(node => {
      const nSq = node.dataset.sq;
      node.classList.remove('selected', 'legal', 'occupied', 'drag-origin', 'drag-over');
      if (nSq === fromSq) {
        node.classList.add('selected', 'drag-origin');
      } else if (dests.includes(nSq)) {
        node.classList.add('legal');
        if (node.querySelector('img.piece-merida')) {
          node.classList.add('occupied');
        }
      }
    });
  }

  function cleanupDrag() {
    window.removeEventListener('pointermove', onWindowPointerMove);
    window.removeEventListener('pointerup', onWindowPointerUp);
    window.removeEventListener('pointercancel', onWindowPointerCancel);
    if (dragState?.ghostEl && dragState.ghostEl.parentNode) {
      dragState.ghostEl.parentNode.removeChild(dragState.ghostEl);
    }
    el.classList.remove('is-dragging');
    dragState = null;
  }

  function onWindowPointerMove(ev) {
    if (!dragState) return;
    const dx = ev.clientX - dragState.startX;
    const dy = ev.clientY - dragState.startY;
    if (!dragState.moved && Math.hypot(dx, dy) >= 4) {
      dragState.moved = true;
      const rect = el.getBoundingClientRect();
      const sqSize = Math.max(36, Math.round(rect.width / 8));
      const ghost = document.createElement('img');
      ghost.className = 'piece-drag-ghost';
      ghost.src = resolvePieceImageUrl(dragState.piece.color, dragState.piece.type);
      ghost.alt = '';
      ghost.draggable = false;
      ghost.style.width = `${sqSize}px`;
      ghost.style.height = `${sqSize}px`;
      document.body.appendChild(ghost);
      dragState.ghostEl = ghost;
      el.classList.add('is-dragging');
    }
    if (!dragState.moved) return;
    if (dragState.ghostEl) {
      dragState.ghostEl.style.left = `${ev.clientX}px`;
      dragState.ghostEl.style.top = `${ev.clientY}px`;
    }
    const overSq = squareFromClientPoint(ev.clientX, ev.clientY);
    const validOver = overSq && dragState.dests.includes(overSq) ? overSq : null;
    if (dragState.hoverSq !== validOver) {
      if (dragState.hoverSq) {
        el.querySelector(`.sq[data-sq="${dragState.hoverSq}"]`)?.classList.remove('drag-over');
      }
      if (validOver) {
        el.querySelector(`.sq[data-sq="${validOver}"]`)?.classList.add('drag-over');
      }
      dragState.hoverSq = validOver;
    }
  }

  function onWindowPointerUp(ev) {
    if (!dragState || ev.button !== 0) return;
    const state = dragState;
    cleanupDrag();
    pointerDownSq = null;
    dragFrom = null;

    const dropSq = squareFromClientPoint(ev.clientX, ev.clientY);
    if (!state.moved || dropSq === state.from) {
      const currentLegal = selectedSq ? (getLegalDestsMap(currentChess).get(selectedSq) || []) : [];
      handleSquareSelection(state.from, state.piece, currentLegal);
      return;
    }

    if (!locked && dropSq && state.dests.includes(dropSq)) {
      const moveObj = currentChess.move({ from: state.from, to: dropSq, promotion: 'q' });
      selectedSq = null;
      if (moveObj) {
        userShapes = [];
        lastMove = [moveObj.from, moveObj.to];
        lastMoveBrush = 'default';
        lastMoveBadge = '';
        sync();
        if (opts.onMove) opts.onMove(moveObj.from, moveObj.to, moveObj.san, currentChess, moveObj);
        return;
      }
    }

    selectedSq = null;
    sync();
  }

  function onWindowPointerCancel() {
    if (!dragState) return;
    cleanupDrag();
    pointerDownSq = null;
    dragFrom = null;
    selectedSq = null;
    sync();
  }

  function getEffectiveShapes() {
    return Array.isArray(customShapes) ? [...customShapes] : [];
  }

  function toggleUserShape(orig, dest, brush) {
    const idx = userShapes.findIndex(s => !s.label && s.orig === orig && (s.dest || null) === (dest || null));
    if (idx !== -1) {
      userShapes.splice(idx, 1);
    } else {
      userShapes.push(dest ? { orig, dest, brush } : { orig, brush });
    }
    sync();
  }

  function brushFromMouseEvent(ev) {
    if (ev.shiftKey && (ev.altKey || ev.ctrlKey)) return 'yellow';
    if (ev.shiftKey) return 'red';
    if (ev.altKey || ev.ctrlKey) return 'blue';
    return 'green';
  }

  function canInspectSquare(sq, piece) {
    if (!piece) return false;
    const dests = getLegalDestsMap(currentChess).get(sq) || [];
    if (!dests.length) return false;
    if (!locked && opts.allowedColor) {
      return piece.color === opts.allowedColor;
    }
    return piece.color === currentChess.turn();
  }

  function handleSquareSelection(sq, piece, legalDests) {
    if (userShapes.length) {
      userShapes = [];
    }
    if (!locked) {
      const allowed = opts.allowedColor || currentChess.turn();
      if (selectedSq && legalDests.includes(sq)) {
        const moveObj = currentChess.move({ from: selectedSq, to: sq, promotion: 'q' });
        selectedSq = null;
        if (moveObj) {
          lastMove = [moveObj.from, moveObj.to];
          lastMoveBrush = 'default';
          lastMoveBadge = '';
          sync();
          if (opts.onMove) opts.onMove(moveObj.from, moveObj.to, moveObj.san, currentChess, moveObj);
          return;
        }
      }
      if (piece && piece.color === allowed && (getLegalDestsMap(currentChess).get(sq) || []).length > 0) {
        selectedSq = (selectedSq === sq) ? null : sq;
      } else {
        selectedSq = null;
      }
      sync();
      return;
    }

    if (canInspectSquare(sq, piece)) {
      selectedSq = (selectedSq === sq) ? null : sq;
    } else {
      selectedSq = null;
    }
    sync();
  }

  function sync() {
    el.className = 'chessboard';
    el.style.position = 'relative';
    el.oncontextmenu = e => e.preventDefault();
    el.innerHTML = '';
    const board = currentChess.board();
    const isFlipped = orientation === 'black';
    const ranks = isFlipped ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
    const files = isFlipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
    const FN = 'abcdefgh', RN = '12345678';
    const legalDests = selectedSq ? (getLegalDestsMap(currentChess).get(selectedSq) || []) : [];

    ranks.forEach(r => {
      files.forEach(f => {
        const sq = FN[f] + RN[r];
        const isLight = (r + f) % 2 === 1;
        const piece = board[7 - r]?.[f];
        const div = document.createElement('div');
        div.dataset.sq = sq;
        let cls = `sq ${isLight ? 'light' : 'dark'}`;
        if (Array.isArray(lastMove) && lastMove.length === 2) {
          if (sq === lastMove[0]) cls += ` last-from lm-${lastMoveBrush}`;
          else if (sq === lastMove[1]) cls += ` last-to lm-${lastMoveBrush}`;
        }
        if (sq === selectedSq) cls += ' selected';
        if (legalDests.includes(sq)) { cls += ' legal'; if (piece) cls += ' occupied'; }
        if (currentChess.in_check() && piece && piece.type === 'k' && piece.color === currentChess.turn()) cls += ' check';
        div.className = cls;

        if (f === (isFlipped ? 7 : 0)) {
          const s = document.createElement('span'); s.className = 'coord-r'; s.textContent = RN[r]; div.appendChild(s);
        }
        if (r === (isFlipped ? 7 : 0)) {
          const s = document.createElement('span'); s.className = 'coord-f'; s.textContent = FN[f]; div.appendChild(s);
        }
        if (piece) {
          const img = document.createElement('img');
          img.className = `piece-merida piece-${piece.color}`;
          img.src = resolvePieceImageUrl(piece.color, piece.type);
          img.alt = `${piece.color === 'w' ? 'Blanca' : 'Negra'} ${piece.type}`;
          img.draggable = false;
          div.appendChild(img);
        }
        if (Array.isArray(lastMove) && lastMove.length === 2 && sq === lastMove[1] && lastMoveBadge) {
          const badge = document.createElement('span');
          badge.className = `sq-move-badge badge-${lastMoveBrush}`;
          badge.textContent = lastMoveBadge;
          div.appendChild(badge);
        }
        const aBadge = analysisBadges.find(b => b && b.sq === sq);
        if (aBadge) {
          if (aBadge.highlight) {
            div.classList.add(`sq-analysis-${aBadge.brush || 'blue'}`);
          }
          const badgeEl = document.createElement('span');
          const hasPgnBadge = Array.isArray(lastMove) && lastMove.length === 2 && sq === lastMove[1] && Boolean(lastMoveBadge);
          badgeEl.className = `sq-analysis-badge badge-${aBadge.brush || 'blue'}${hasPgnBadge ? ' is-offset' : ''}`;
          badgeEl.textContent = aBadge.text || '✓';
          if (aBadge.title) badgeEl.title = aBadge.title;
          div.appendChild(badgeEl);
        }

        div.addEventListener('pointerdown', ev => {
          if (ev.button === 2) {
            ev.preventDefault();
            if (!checkDrawingEnabled()) return;
            rightDragFrom = sq;
            return;
          }
          if (ev.button !== 0) return;
          pointerDownSq = sq;
          if (locked) return;
          const allowed = opts.allowedColor || currentChess.turn();
          const legalForSq = getLegalDestsMap(currentChess).get(sq) || [];
          if (piece && piece.color === allowed && legalForSq.length > 0) {
            ev.preventDefault();
            dragFrom = sq;
            applyDragHighlights(sq, legalForSq);
            dragState = {
              from: sq,
              piece,
              dests: legalForSq,
              startX: ev.clientX,
              startY: ev.clientY,
              moved: false,
              ghostEl: null,
              hoverSq: null
            };
            window.addEventListener('pointermove', onWindowPointerMove);
            window.addEventListener('pointerup', onWindowPointerUp);
            window.addEventListener('pointercancel', onWindowPointerCancel);
          }
        });

        div.addEventListener('pointerup', ev => {
          if (ev.button === 2 && rightDragFrom) {
            ev.preventDefault();
            if (!checkDrawingEnabled()) {
              rightDragFrom = null;
              return;
            }
            const orig = rightDragFrom;
            rightDragFrom = null;
            const destSq = squareFromClientPoint(ev.clientX, ev.clientY) || sq;
            const brush = brushFromMouseEvent(ev);
            if (orig === destSq) {
              toggleUserShape(orig, null, brush);
            } else {
              toggleUserShape(orig, destSq, brush);
            }
            return;
          }

          if (ev.button !== 0 || dragState || pointerDownSq === null) return;
          const downSq = pointerDownSq;
          pointerDownSq = null;
          dragFrom = null;

          if (downSq === sq) {
            handleSquareSelection(sq, piece, legalDests);
          }
        });

        div.addEventListener('pointercancel', () => {
          dragFrom = null;
          pointerDownSq = null;
          rightDragFrom = null;
        });

        el.appendChild(div);
      });
    });

    const drawAllowed = checkDrawingEnabled();
    const hasLastMoveArrow = showLastMoveArrow && Array.isArray(lastMove) && lastMove.length === 2 && lastMove[0] !== lastMove[1];
    const allShapes = [...getEffectiveShapes(), ...analysisShapes, ...(drawAllowed ? userShapes : [])];

    if (hasLastMoveArrow || allShapes.length) {
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('viewBox', '0 0 800 800');
      svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:5;';
      const defs = document.createElementNS(svgNS, 'defs');

      Object.entries(BOARD_SOLID_COLORS).forEach(([bKey, col]) => {
        const marker = document.createElementNS(svgNS, 'marker');
        marker.setAttribute('id', `${boardId}-ah-${bKey}`);
        marker.setAttribute('markerUnits', 'userSpaceOnUse');
        marker.setAttribute('markerWidth', '28');
        marker.setAttribute('markerHeight', '28');
        marker.setAttribute('refX', '18');
        marker.setAttribute('refY', '14');
        marker.setAttribute('orient', 'auto');
        const poly = document.createElementNS(svgNS, 'polygon');
        poly.setAttribute('points', '2 3, 26 14, 2 25, 7.5 14');
        poly.setAttribute('fill', col);
        marker.appendChild(poly);
        defs.appendChild(marker);
      });

      Object.entries(BOARD_ARROW_COLORS).forEach(([bKey, col]) => {
        const marker = document.createElementNS(svgNS, 'marker');
        marker.setAttribute('id', `${boardId}-lm-${bKey}`);
        marker.setAttribute('markerUnits', 'userSpaceOnUse');
        marker.setAttribute('markerWidth', '24');
        marker.setAttribute('markerHeight', '24');
        marker.setAttribute('refX', '16');
        marker.setAttribute('refY', '12');
        marker.setAttribute('orient', 'auto');
        const poly = document.createElementNS(svgNS, 'polygon');
        poly.setAttribute('points', '2 3, 22 12, 2 21, 7 12');
        poly.setAttribute('fill', col);
        marker.appendChild(poly);
        defs.appendChild(marker);
      });

      svg.appendChild(defs);

      if (hasLastMoveArrow && /^[a-h][1-8]$/.test(lastMove[0]) && /^[a-h][1-8]$/.test(lastMove[1])) {
        const f1 = FN.indexOf(lastMove[0][0]), r1 = +lastMove[0][1] - 1;
        const f2 = FN.indexOf(lastMove[1][0]), r2 = +lastMove[1][1] - 1;
        const cx1 = (isFlipped ? 7 - f1 : f1) * 100 + 50;
        const cy1 = (isFlipped ? r1 : 7 - r1) * 100 + 50;
        const cx2 = (isFlipped ? 7 - f2 : f2) * 100 + 50;
        const cy2 = (isFlipped ? r2 : 7 - r2) * 100 + 50;
        const dx = cx2 - cx1, dy = cy2 - cy1, len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const sx = cx1 + ux * 16, sy = cy1 + uy * 16;
        const ex = cx2 - ux * 18, ey = cy2 - uy * 18;
        const lmKey = BOARD_ARROW_COLORS[lastMoveBrush] ? lastMoveBrush : 'default';
        const lmLine = document.createElementNS(svgNS, 'line');
        lmLine.setAttribute('x1', sx); lmLine.setAttribute('y1', sy);
        lmLine.setAttribute('x2', ex); lmLine.setAttribute('y2', ey);
        lmLine.setAttribute('stroke', BOARD_ARROW_COLORS[lmKey]);
        lmLine.setAttribute('stroke-width', '7');
        lmLine.setAttribute('stroke-dasharray', '14 10');
        lmLine.setAttribute('stroke-linecap', 'round');
        lmLine.setAttribute('marker-end', `url(#${boardId}-lm-${lmKey})`);
        svg.appendChild(lmLine);
      }

      allShapes.forEach(sh => {
        if (!sh.orig || !/^[a-h][1-8]$/.test(sh.orig)) return;
        const f1 = FN.indexOf(sh.orig[0]), r1 = +sh.orig[1] - 1;
        const cx1 = (isFlipped ? 7 - f1 : f1) * 100 + 50;
        const cy1 = (isFlipped ? r1 : 7 - r1) * 100 + 50;
        const bKey = BOARD_SOLID_COLORS[sh.brush] ? sh.brush : 'green';

        if (sh.label !== undefined && sh.label !== null && /^[0-9]$/.test(String(sh.label).trim())) {
          const digit = String(sh.label).trim();
          const group = document.createElementNS(svgNS, 'g');
          const radius = sh.radius ? String(sh.radius) : '26';
          const fontSize = sh.fontSize ? String(sh.fontSize) : '30';

          const disc = document.createElementNS(svgNS, 'circle');
          disc.setAttribute('cx', cx1);
          disc.setAttribute('cy', cy1);
          disc.setAttribute('r', radius);
          disc.setAttribute('fill', BOARD_SOLID_COLORS[bKey]);
          disc.setAttribute('stroke', '#ffffff');
          disc.setAttribute('stroke-width', '3.5');
          group.appendChild(disc);

          const text = document.createElementNS(svgNS, 'text');
          text.setAttribute('x', cx1);
          text.setAttribute('y', cy1);
          text.setAttribute('text-anchor', 'middle');
          text.setAttribute('dominant-baseline', 'central');
          text.setAttribute('fill', '#ffffff');
          text.setAttribute('font-family', 'Arial, Helvetica, sans-serif');
          text.setAttribute('font-size', fontSize);
          text.setAttribute('font-weight', '800');
          text.textContent = digit;
          group.appendChild(text);

          svg.appendChild(group);
          return;
        }

        if (!sh.dest) {
          const circle = document.createElementNS(svgNS, 'circle');
          circle.setAttribute('cx', cx1);
          circle.setAttribute('cy', cy1);
          circle.setAttribute('r', '41.5');
          circle.setAttribute('fill', 'none');
          circle.setAttribute('stroke', BOARD_SOLID_COLORS[bKey]);
          circle.setAttribute('stroke-width', '6.5');
          if (sh.opacity !== undefined && sh.opacity !== null) {
            circle.setAttribute('opacity', String(sh.opacity));
          }
          svg.appendChild(circle);
          return;
        }

        if (!/^[a-h][1-8]$/.test(sh.dest) || sh.orig === sh.dest) return;
        const f2 = FN.indexOf(sh.dest[0]), r2 = +sh.dest[1] - 1;
        const cx2 = (isFlipped ? 7 - f2 : f2) * 100 + 50;
        const cy2 = (isFlipped ? r2 : 7 - r2) * 100 + 50;
        const dx = cx2 - cx1, dy = cy2 - cy1, len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const sx = cx1 + ux * 16, sy = cy1 + uy * 16;
        const ex = cx2 - ux * 18, ey = cy2 - uy * 18;
        const line = document.createElementNS(svgNS, 'line');
        line.setAttribute('x1', sx); line.setAttribute('y1', sy);
        line.setAttribute('x2', ex); line.setAttribute('y2', ey);
        line.setAttribute('stroke', BOARD_SOLID_COLORS[bKey]);
        line.setAttribute('stroke-width', sh.strokeWidth ? String(sh.strokeWidth) : '11');
        if (sh.dashed) line.setAttribute('stroke-dasharray', '14 10');
        if (sh.opacity !== undefined && sh.opacity !== null) {
          line.setAttribute('opacity', String(sh.opacity));
        }
        line.setAttribute('stroke-linecap', 'round');
        line.setAttribute('marker-end', `url(#${boardId}-ah-${bKey})`);
        svg.appendChild(line);
      });
      el.appendChild(svg);
    }
  }

  sync();

  return {
    sync,
    setPosition(nextChess, nextOpts = {}) {
      cleanupDrag();
      if (nextChess) currentChess = nextChess;
      if (nextOpts.lastMove !== undefined) lastMove = nextOpts.lastMove;
      if (nextOpts.lastMoveBrush !== undefined) lastMoveBrush = nextOpts.lastMoveBrush;
      if (nextOpts.lastMoveBadge !== undefined) lastMoveBadge = nextOpts.lastMoveBadge;
      if (nextOpts.shapes !== undefined) {
        clearHintTimer();
        customShapes = nextOpts.shapes || [];
      }
      if (nextOpts.analysisShapes !== undefined) {
        analysisShapes = Array.isArray(nextOpts.analysisShapes) ? [...nextOpts.analysisShapes] : [];
      }
      if (nextOpts.analysisBadges !== undefined) {
        analysisBadges = Array.isArray(nextOpts.analysisBadges) ? [...nextOpts.analysisBadges] : [];
      }
      if (nextOpts.clearUserShapes !== false) userShapes = [];
      selectedSq = null;
      sync();
    },
    getFen() {
      return currentChess ? currentChess.fen() : '';
    },
    flip() {
      orientation = orientation === 'white' ? 'black' : 'white';
      sync();
    },
    setOrientation(side) {
      orientation = side === 'black' ? 'black' : 'white';
      sync();
    },
    getFlipped() {
      return orientation === 'black';
    },
    setLastMove(f, t, brush = 'default', badge = '') {
      lastMove = (f && t) ? [f, t] : undefined;
      lastMoveBrush = brush;
      lastMoveBadge = badge;
      selectedSq = null;
      sync();
    },
    setShapes(shapes) {
      clearHintTimer();
      customShapes = shapes || [];
      sync();
    },
    setAnalysisShapes(shapes) {
      analysisShapes = Array.isArray(shapes) ? [...shapes] : [];
      sync();
    },
    clearAnalysisShapes() {
      if (!analysisShapes.length) return;
      analysisShapes = [];
      sync();
    },
    setAnalysisBadges(badges) {
      analysisBadges = Array.isArray(badges) ? [...badges] : [];
      sync();
    },
    clearAnalysisBadges() {
      if (!analysisBadges.length) return;
      analysisBadges = [];
      sync();
    },
    clearShapes() {
      clearHintTimer();
      customShapes = [];
      userShapes = [];
      sync();
    },
    clearUserShapes() {
      userShapes = [];
      sync();
    },
    showHintSq(sq) {
      if (!sq) return;
      clearHintTimer();
      customShapes = [{ orig: sq, brush: 'yellow' }];
      sync();
      hintTimer = setTimeout(() => {
        hintTimer = null;
        customShapes = [];
        sync();
      }, 2400);
    },
    lock() { cleanupDrag(); locked = true; selectedSq = null; sync(); },
    unlock() { locked = false; selectedSq = null; sync(); },
    destroy() {
      cleanupDrag();
      clearHintTimer();
      selectedSq = null;
      dragFrom = null;
      pointerDownSq = null;
      rightDragFrom = null;
      analysisShapes = [];
      analysisBadges = [];
      userShapes = [];
      el.innerHTML = '';
    }
  };
}

export { createVisualBoard };