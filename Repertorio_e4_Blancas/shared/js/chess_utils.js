// shared/js/chess_utils.js — Utilidades puras de ajedrez y notación SAN (v1.0.0)
// Módulo desacoplado: sin dependencias de DOM, localStorage ni OPENING_DATA.
'use strict';

function formatSan(san, lang = 'es') {
  if (!san) return '';
  if (lang === 'en') return san;
  return String(san)
    .replace(/N/g, 'C')
    .replace(/B/g, 'A')
    .replace(/R/g, 'T')
    .replace(/Q/g, 'D')
    .replace(/K/g, 'R');
}

function normalizeSan(san) {
  return String(san || '')
    .replace(/[+#!?x\s]/g, '')
    .toLowerCase()
    .replace(/0-0-0/, 'o-o-o')
    .replace(/0-0/, 'o-o');
}

function chessAt(moves = [], limit = undefined, ChessCtor = globalThis.Chess) {
  const c = new ChessCtor();
  const list = Array.isArray(moves) ? moves : [];
  const count = limit !== undefined ? Math.min(limit, list.length) : list.length;
  for (let i = 0; i < count; i++) {
    if (!c.move(list[i], { sloppy: true })) break;
  }
  return c;
}

function getLegalDestsMap(chess) {
  const dests = new Map();
  if (!chess || typeof chess.moves !== 'function') return dests;
  const moves = chess.moves({ verbose: true });
  for (const m of moves) {
    if (!dests.has(m.from)) dests.set(m.from, []);
    dests.get(m.from).push(m.to);
  }
  return dests;
}

function findMoveDetailsForSan(chess, expectedSan) {
  if (!chess || typeof chess.moves !== 'function') return null;
  const verboseMoves = chess.moves({ verbose: true });
  const targetNorm = normalizeSan(expectedSan);
  for (const m of verboseMoves) {
    if (normalizeSan(m.san) === targetNorm) return m;
  }
  return null;
}

function moveMatchesExpected(from, to, san, expectedSan, preMoveChess) {
  if (normalizeSan(san) === normalizeSan(expectedSan)) return true;
  if (preMoveChess) {
    const expMove = findMoveDetailsForSan(preMoveChess, expectedSan);
    if (expMove && from === expMove.from && to === expMove.to) return true;
  }
  return false;
}

function parseUciMove(uci) {
  const raw = String(uci || '').trim().toLowerCase();
  const match = raw.match(/^([a-h][1-8])([a-h][1-8])([qrbn])?$/);
  if (!match) return null;
  return {
    from: match[1],
    to: match[2],
    promotion: match[3] || undefined
  };
}

function moveToUci(moveObj) {
  if (!moveObj || !moveObj.from || !moveObj.to) return '';
  return `${moveObj.from}${moveObj.to}${moveObj.promotion ? String(moveObj.promotion).toLowerCase() : ''}`;
}

export {
  formatSan,
  normalizeSan,
  chessAt,
  getLegalDestsMap,
  findMoveDetailsForSan,
  moveMatchesExpected,
  parseUciMove,
  moveToUci
};
