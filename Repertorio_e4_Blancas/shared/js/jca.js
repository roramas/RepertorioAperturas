// shared/js/jca.js — Módulo desacoplado de Análisis JCA y Sugerencias de Motor (RF-JCA-01)
// Módulo del núcleo reutilizable: sin dependencias de storage.js, localStorage ni OPENING_DATA.
'use strict';

import { PIECE_NAMES_ES } from './config.js';
import { formatSan, parseUciMove } from './chess_utils.js';
import { StockfishEngine } from './stockfish_engine.js';

const FILES = 'abcdefgh';

const JCA_MODES = Object.freeze({
  NONE: 'none',
  SELF: 'self',
  RIVAL: 'rival',
  STOCKFISH: 'stockfish'
});

const JCA_COLOR_LABELS = Object.freeze({
  w: 'Blancas',
  b: 'Negras'
});

const STOCKFISH_TOP3_DEFAULTS = Object.freeze({
  multiPv: 3,
  depth: 12,
  movetimeMs: 550,
  skillLevel: 20,
  maxPlies: 9,
  debounceMs: 250,
  maxCacheSize: 50,
  brush: 'blue',
  strokeWidth: 10,
  showRankBadges: true
});

const TOP_LINE_LETTERS = Object.freeze(['a', 'b', 'c', 'd', 'e']);

const KNIGHT_DELTAS = Object.freeze([
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1]
]);

const BISHOP_DIRS = Object.freeze([
  [-1, -1], [-1, 1], [1, -1], [1, 1]
]);

const ROOK_DIRS = Object.freeze([
  [-1, 0], [1, 0], [0, -1], [0, 1]
]);

const PROMOTION_PRIORITY = Object.freeze({
  q: 4,
  n: 3,
  r: 2,
  b: 1
});

const PIECE_VALUES = Object.freeze({
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100
});

const INITIAL_PIECE_SQUARES = Object.freeze({
  w: Object.freeze({
    r: new Set(['a1', 'h1']),
    n: new Set(['b1', 'g1']),
    b: new Set(['c1', 'f1']),
    q: new Set(['d1']),
    k: new Set(['e1'])
  }),
  b: Object.freeze({
    r: new Set(['a8', 'h8']),
    n: new Set(['b8', 'g8']),
    b: new Set(['c8', 'f8']),
    q: new Set(['d8']),
    k: new Set(['e8'])
  })
});

function oppositeColor(color) {
  return color === 'w' ? 'b' : 'w';
}

function sqToCoords(sq) {
  if (typeof sq !== 'string' || !/^[a-h][1-8]$/.test(sq)) return null;
  const f = FILES.indexOf(sq[0]);
  const r = 8 - Number(sq[1]);
  return { r, f };
}

function coordsToSq(r, f) {
  if (r < 0 || r > 7 || f < 0 || f > 7) return null;
  return FILES[f] + String(8 - r);
}

function findKingSquare(board, color) {
  if (!Array.isArray(board)) return null;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r]?.[f];
      if (p && p.type === 'k' && p.color === color) {
        return coordsToSq(r, f);
      }
    }
  }
  return null;
}

function cloneBoardMatrix(board) {
  return board.map(row => row.map(cell => (cell ? { type: cell.type, color: cell.color } : null)));
}

/**
 * Devuelve todas las piezas de `byColor` que atacan geométricamente `targetSq`
 * (sin atravesar piezas bloqueadoras). Base geométrica reutilizable en Etapa 1 y Etapa 2.
 */
function getDirectAttackersToSquare(board, targetSq, byColor) {
  const target = sqToCoords(targetSq);
  if (!target || !Array.isArray(board)) return [];

  const attackers = [];
  const { r, f } = target;

  // Peones: un peón blanco ataca hacia arriba (r-1), luego su casilla origen está en r+1
  const pawnRow = r + (byColor === 'w' ? 1 : -1);
  if (pawnRow >= 0 && pawnRow < 8) {
    for (const df of [-1, 1]) {
      const pf = f + df;
      if (pf >= 0 && pf < 8) {
        const p = board[pawnRow]?.[pf];
        if (p && p.color === byColor && p.type === 'p') {
          attackers.push({ square: coordsToSq(pawnRow, pf), piece: 'p', color: byColor });
        }
      }
    }
  }

  // Caballos
  for (const [dr, df] of KNIGHT_DELTAS) {
    const nr = r + dr;
    const nf = f + df;
    if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const p = board[nr]?.[nf];
      if (p && p.color === byColor && p.type === 'n') {
        attackers.push({ square: coordsToSq(nr, nf), piece: 'n', color: byColor });
      }
    }
  }

  // Diagonales (Alfil, Dama y Rey a distancia 1)
  for (const [dr, df] of BISHOP_DIRS) {
    let nr = r + dr;
    let nf = f + df;
    let dist = 1;
    while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const p = board[nr]?.[nf];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q' || (p.type === 'k' && dist === 1))) {
          attackers.push({ square: coordsToSq(nr, nf), piece: p.type, color: byColor });
        }
        break;
      }
      nr += dr;
      nf += df;
      dist++;
    }
  }

  // Ortogonales (Torre, Dama y Rey a distancia 1)
  for (const [dr, df] of ROOK_DIRS) {
    let nr = r + dr;
    let nf = f + df;
    let dist = 1;
    while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const p = board[nr]?.[nf];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q' || (p.type === 'k' && dist === 1))) {
          attackers.push({ square: coordsToSq(nr, nf), piece: p.type, color: byColor });
        }
        break;
      }
      nr += dr;
      nf += df;
      dist++;
    }
  }

  return attackers;
}

function isSquareAttacked(board, targetSq, byColor) {
  return getDirectAttackersToSquare(board, targetSq, byColor).length > 0;
}

/**
 * Comprueba si mover `fromSq -> toSq` deja al rey propio de `color` a salvo
 * (útil para respetar clavadas cuando el rey contrario ya está en jaque activo).
 */
function isOwnKingSafeAfterPseudoMove(board, fromSq, toSq, color, epCapturedSq = null) {
  const fromC = sqToCoords(fromSq);
  const toC = sqToCoords(toSq);
  if (!fromC || !toC) return false;
  const nextBoard = cloneBoardMatrix(board);
  const moving = nextBoard[fromC.r][fromC.f];
  if (!moving || moving.color !== color) return false;

  nextBoard[fromC.r][fromC.f] = null;
  if (epCapturedSq) {
    const epC = sqToCoords(epCapturedSq);
    if (epC) nextBoard[epC.r][epC.f] = null;
  }
  nextBoard[toC.r][toC.f] = moving;

  const ownKingSq = findKingSquare(nextBoard, color);
  if (!ownKingSq) return false;
  return !isSquareAttacked(nextBoard, ownKingSq, oppositeColor(color));
}

/**
 * Invierte el turno en un FEN y limpia la casilla de captura al paso (`-`)
 * para analizar amenazas legales desde la perspectiva del bando que ya movió.
 */
function flipFenTurn(fen) {
  const parts = String(fen || '').trim().split(/\s+/);
  if (parts.length !== 6) return '';
  const nextTurn = parts[1] === 'w' ? 'b' : 'w';
  return `${parts[0]} ${nextTurn} ${parts[2]} - ${parts[4]} ${parts[5]}`;
}

/**
 * Deduplica promociones que comparten el mismo origen y destino (p. ej. e7-d8=D/T/A/C),
 * priorizando la variante que produce jaque/mate y luego la pieza de mayor prioridad.
 */
function deduplicatePromotionMoves(verboseMoves) {
  const byPair = new Map();
  for (const m of verboseMoves) {
    const key = `${m.from}-${m.to}`;
    const existing = byPair.get(key);
    if (!existing) {
      byPair.set(key, m);
      continue;
    }
    const newIsMate = String(m.san || '').endsWith('#');
    const oldIsMate = String(existing.san || '').endsWith('#');
    if (newIsMate && !oldIsMate) {
      byPair.set(key, m);
      continue;
    }
    const newIsCheck = String(m.san || '').endsWith('+') || newIsMate;
    const oldIsCheck = String(existing.san || '').endsWith('+') || oldIsMate;
    if (newIsCheck && !oldIsCheck) {
      byPair.set(key, m);
      continue;
    }
    const newPrio = PROMOTION_PRIORITY[m.promotion] || 0;
    const oldPrio = PROMOTION_PRIORITY[existing.promotion] || 0;
    if (newPrio > oldPrio) {
      byPair.set(key, m);
    }
  }
  return Array.from(byPair.values());
}

/**
 * Detecta todas las capturas y jaques legales del bando al que le toca mover en `chessInstance`.
 */
function detectLegalChecksAndCaptures(chessInstance, ChessCtor) {
  const analyzedColor = chessInstance.turn();
  const targetColor = oppositeColor(analyzedColor);
  const baseFen = chessInstance.fen();
  const baseBoard = chessInstance.board();
  const enemyKingSq = findKingSquare(baseBoard, targetColor);

  const rawMoves = chessInstance.moves({ verbose: true });
  const moves = deduplicatePromotionMoves(rawMoves);

  const checks = [];
  const captures = [];

  for (const m of moves) {
    const isEnPassant = m.flags === 'e' || Boolean(m.ep);
    const isCapture = Boolean(m.captured) || isEnPassant;
    const capturedSquare = isEnPassant
      ? `${m.to[0]}${m.from[1]}`
      : (isCapture ? m.to : null);
    const san = String(m.san || '');
    const isMate = san.endsWith('#');
    const isCheck = san.endsWith('+') || isMate;

    if (isCapture) {
      captures.push({
        from: m.from,
        to: m.to,
        piece: m.piece,
        captured: m.captured || 'p',
        capturedSquare,
        isEnPassant,
        isCheck,
        isMate,
        promotion: m.promotion || null,
        san
      });
    }

    if (isCheck && enemyKingSq) {
      const probe = new ChessCtor(baseFen);
      const applied = probe.move({
        from: m.from,
        to: m.to,
        promotion: m.promotion || 'q'
      });

      const afterBoard = applied ? probe.board() : baseBoard;
      const attackers = getDirectAttackersToSquare(afterBoard, enemyKingSq, analyzedColor);

      const directSquares = new Set([m.to]);
      if (m.flags === 'k') directSquares.add(analyzedColor === 'w' ? 'f1' : 'f8');
      if (m.flags === 'q') directSquares.add(analyzedColor === 'w' ? 'd1' : 'd8');

      const directAttackers = attackers.filter(a => directSquares.has(a.square));
      const discoveredAttackers = attackers.filter(a => !directSquares.has(a.square));

      checks.push({
        from: m.from,
        to: m.to,
        piece: m.piece,
        kingSquare: enemyKingSq,
        isCapture,
        capturedSquare,
        isDirect: directAttackers.length > 0,
        isDiscovered: discoveredAttackers.length > 0,
        isDoubleCheck: attackers.length >= 2,
        isMate,
        discoveredFrom: discoveredAttackers.map(a => a.square),
        promotion: m.promotion || null,
        san
      });
    }
  }

  return { checks, captures, enemyKingSq };
}

/**
 * Cuando el rey del bando con el turno ya está en jaque activo (perspectiva del rival),
 * detecta capturas legales secundarias del rival sobre piezas no-rey respetando sus propias clavadas.
 */
function detectRivalCapturesUnderActiveCheck(board, analyzedColor) {
  const targetColor = oppositeColor(analyzedColor);
  const captures = [];

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const targetPiece = board[r]?.[f];
      if (!targetPiece || targetPiece.color !== targetColor || targetPiece.type === 'k') continue;
      const targetSq = coordsToSq(r, f);
      const attackers = getDirectAttackersToSquare(board, targetSq, analyzedColor);
      for (const att of attackers) {
        if (!isOwnKingSafeAfterPseudoMove(board, att.square, targetSq, analyzedColor)) continue;
        captures.push({
          from: att.square,
          to: targetSq,
          piece: att.piece,
          captured: targetPiece.type,
          capturedSquare: targetSq,
          isEnPassant: false,
          isCheck: false,
          isMate: false,
          promotion: null,
          san: ''
        });
      }
    }
  }
  return captures;
}

/**
 * Determina si una pieza o peón está activo/desarrollado para señalarse en amarillo
 * cuando carece de defensores y no está atacado (evita saturar piezas pasivas como Ta1/Th1/Ta8/Th8).
 */
function isPieceActiveForUndefended(piece, sq) {
  if (!piece || !sq || piece.type === 'k') return false;
  if (piece.type === 'p') {
    const startRank = piece.color === 'w' ? '2' : '7';
    return sq[1] !== startRank;
  }
  const homeSet = INITIAL_PIECE_SQUARES[piece.color]?.[piece.type];
  return !(homeSet && homeSet.has(sq));
}

/**
 * Detecta clavadas absolutas (contra el Rey) y relativas (pieza de menor valor clavada
 * delante de una pieza de mayor valor, p. ej. Ag4 clavando Cf3 sobre Dd1).
 */
function detectPins(board, attackerColor = null) {
  if (!Array.isArray(board)) return [];
  const pins = [];

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const pinner = board[r]?.[f];
      if (!pinner) continue;
      if (attackerColor && pinner.color !== attackerColor) continue;
      if (pinner.type !== 'b' && pinner.type !== 'r' && pinner.type !== 'q') continue;

      const pinnerSq = coordsToSq(r, f);
      const defenderColor = oppositeColor(pinner.color);
      const dirs = pinner.type === 'b'
        ? BISHOP_DIRS
        : (pinner.type === 'r' ? ROOK_DIRS : [...BISHOP_DIRS, ...ROOK_DIRS]);

      for (const [dr, df] of dirs) {
        let nr = r + dr;
        let nf = f + df;
        let first = null;
        let behind = null;

        while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
          const cell = board[nr]?.[nf];
          if (cell) {
            if (!first) {
              if (cell.color !== defenderColor || cell.type === 'k') break;
              first = { square: coordsToSq(nr, nf), piece: cell.type, color: cell.color };
            } else {
              if (cell.color === defenderColor) {
                behind = { square: coordsToSq(nr, nf), piece: cell.type, color: cell.color };
              }
              break;
            }
          }
          nr += dr;
          nf += df;
        }

        if (!first || !behind) continue;

        const isAbsolute = behind.piece === 'k';
        const isRelative = !isAbsolute
          && first.piece !== 'p'
          && (PIECE_VALUES[behind.piece] || 0) > (PIECE_VALUES[first.piece] || 0)
          && (PIECE_VALUES[behind.piece] || 0) > (PIECE_VALUES[pinner.type] || 0);

        if (isAbsolute) {
          // Evitar ruido de peones pasivos clavados por piezas que siguen en casilla inicial
          if (first.piece === 'p' && !isPieceActiveForUndefended(pinner, pinnerSq)) continue;
          pins.push({
            pinnerSq,
            pinnerPiece: pinner.type,
            pinnedSq: first.square,
            pinnedPiece: first.piece,
            behindSq: behind.square,
            behindPiece: behind.piece,
            type: 'absolute',
            attackerColor: pinner.color,
            defenderColor
          });
        } else if (isRelative) {
          pins.push({
            pinnerSq,
            pinnerPiece: pinner.type,
            pinnedSq: first.square,
            pinnedPiece: first.piece,
            behindSq: behind.square,
            behindPiece: behind.piece,
            type: 'relative',
            attackerColor: pinner.color,
            defenderColor
          });
        }
      }
    }
  }

  return pins;
}

/**
 * Comprueba si un jaque disponible es tácticamente seguro (no entrega la pieza gratis por SEE,
 * o es jaque mate / doble jaque). Evita señalar al rey enemigo por jaques suicidas.
 */
function isSafeAvailableCheck(baseFen, chk, attackerColor, ChessCtor) {
  if (!chk || !baseFen || typeof ChessCtor !== 'function') return false;
  if (chk.isMate || chk.isDoubleCheck) return true;

  const probe = new ChessCtor();
  if (!probe.load(baseFen)) return false;
  const applied = probe.move({
    from: chk.from,
    to: chk.to,
    promotion: chk.promotion || 'q'
  });
  if (!applied) return false;

  const defenderColor = oppositeColor(attackerColor);
  const ev = evaluateSquareExchange(probe.board(), chk.to, defenderColor);
  return !ev.attacked || ev.seeScore <= 0;
}

/**
 * Escanea todas las piezas de ambos bandos en un tablero para clasificar:
 * - weaknesses (rojo): atacadas vulnerables (def=0, SEE>0 o att>def)
 * - fortresses (verde): atacadas con defensa suficiente (def>=att y SEE<=0)
 * - undefended (amarillo): activas/avanzadas sin defensores y sin ataque inmediato
 */
function scanBoardTacticalStates(board) {
  const weaknesses = [];
  const fortresses = [];
  const undefended = [];

  if (!Array.isArray(board)) {
    return { weaknesses, fortresses, undefended };
  }

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r]?.[f];
      if (!piece || piece.type === 'k') continue;
      const sq = coordsToSq(r, f);
      const attackerColor = oppositeColor(piece.color);
      const ev = evaluateSquareExchange(board, sq, attackerColor);

      if (ev.attacked) {
        if (ev.attackers.length >= ev.defenders.length || ev.seeScore > 0) {
          weaknesses.push({
            square: sq,
            piece: piece.type,
            color: piece.color,
            status: ev.status,
            seeScore: ev.seeScore,
            attackers: ev.attackers,
            defenders: ev.defenders
          });
        } else {
          fortresses.push({
            square: sq,
            piece: piece.type,
            color: piece.color,
            attackers: ev.attackers,
            defenders: ev.defenders
          });
        }
      } else if (isPieceActiveForUndefended(piece, sq)) {
        // Sin ataque inmediato: verificar si tiene algún defensor legal
        const defProbe = cloneBoardMatrix(board);
        defProbe[r][f] = { type: 'p', color: attackerColor };
        const defenders = getDirectAttackersToSquare(defProbe, sq, piece.color)
          .filter(d => isOwnKingSafeAfterPseudoMove(defProbe, d.square, sq, piece.color));
        if (defenders.length === 0) {
          undefended.push({
            square: sq,
            piece: piece.type,
            color: piece.color
          });
        }
      }
    }
  }

  return { weaknesses, fortresses, undefended };
}

/**
 * Detecta jaques disponibles seguros en una posición para ambos bandos (turno actual
 * y bando que acaba de mover si no hay jaque activo).
 */
function collectSafeAvailableChecks(chess, ChessCtor) {
  const safeChecks = [];
  const baseFen = chess.fen();
  const turnColor = chess.turn();

  // 1. Bando al turno
  const turnDet = detectLegalChecksAndCaptures(chess, ChessCtor);
  for (const chk of turnDet.checks) {
    if (isSafeAvailableCheck(baseFen, chk, turnColor, ChessCtor)) {
      safeChecks.push({ ...chk, attackerColor: turnColor, isTurnSide: true });
    }
  }

  // 2. Bando contrario (solo si el bando al turno no está ya en jaque activo)
  if (!chess.in_check()) {
    const flippedFen = flipFenTurn(baseFen);
    const sim = new ChessCtor();
    if (flippedFen && sim.load(flippedFen)) {
      const otherColor = oppositeColor(turnColor);
      const otherDet = detectLegalChecksAndCaptures(sim, ChessCtor);
      for (const chk of otherDet.checks) {
        if (isSafeAvailableCheck(flippedFen, chk, otherColor, ChessCtor)) {
          safeChecks.push({ ...chk, attackerColor: otherColor, isTurnSide: false });
        }
      }
    }
  }

  return safeChecks;
}

/**
 * Motor táctico JCA v2 (RF-JCA-02): analiza las condiciones tácticas de la posición completa
 * con filtro de relevancia (rojo/amarillo/verde sin flechas JCA) y determina el efecto
 * principal de la última jugada comparando con `prevFen`.
 */
function analyzeTacticalPosition({
  fen,
  prevFen = null,
  lastMove = null,
  lastMoveSan = null,
  notationLang = 'es',
  ChessCtor = globalThis.Chess
} = {}) {
  const empty = {
    active: false,
    turnColor: null,
    inActiveCheck: false,
    activeCheckKingSq: null,
    weaknesses: [],
    fortresses: [],
    undefended: [],
    pins: [],
    availableChecks: [],
    lastMoveEffect: 'none',
    tacticalLegend: 'Sin amenaza táctica inmediata',
    tacticalTone: 'neutral',
    shapes: []
  };

  if (!fen || typeof ChessCtor !== 'function') return empty;
  const chess = new ChessCtor();
  if (!chess.load(fen)) return empty;

  const board = chess.board();
  const turnColor = chess.turn();
  const lastMoverColor = oppositeColor(turnColor);
  const movedToSq = Array.isArray(lastMove) && lastMove.length === 2 ? lastMove[1] : null;
  const hasLastMove = Boolean(movedToSq);

  const { weaknesses, fortresses, undefended } = scanBoardTacticalStates(board);
  const pins = detectPins(board);
  const inActiveCheck = chess.in_check();
  const activeCheckKingSq = inActiveCheck ? findKingSquare(board, turnColor) : null;
  const availableChecks = collectSafeAvailableChecks(chess, ChessCtor);

  // Analizar posición previa (prevFen) para identificar exactamente qué cambió con la última jugada
  let prevWeakSet = new Set();
  let prevUndefSet = new Set();
  let prevPinKeys = new Set();
  let prevCheckKeys = new Set();
  let hasPrev = false;

  if (hasLastMove && prevFen) {
    const prevChess = new ChessCtor();
    if (prevChess.load(prevFen)) {
      hasPrev = true;
      const prevBoard = prevChess.board();
      const prevScan = scanBoardTacticalStates(prevBoard);
      prevWeakSet = new Set(prevScan.weaknesses.map(w => w.square));
      prevUndefSet = new Set(prevScan.undefended.map(u => u.square));
      prevPinKeys = new Set(detectPins(prevBoard).map(p => `${p.pinnerSq}->${p.pinnedSq}->${p.behindSq}`));
      prevCheckKeys = new Set(collectSafeAvailableChecks(prevChess, ChessCtor).map(c => `${c.attackerColor}:${c.from}->${c.to}`));
    }
  }

  // Determinar consecuencia principal de la última jugada (prioridad RF-JCA-02 §5.2)
  let lastMoveEffect = 'none';
  let tacticalLegend = 'Sin amenaza táctica inmediata';
  let tacticalTone = 'neutral';
  const moveSanDisplay = lastMoveSan ? formatSan(lastMoveSan, notationLang) : '';

  if (inActiveCheck && activeCheckKingSq) {
    lastMoveEffect = 'activeCheck';
    tacticalLegend = `Jaque al Rey (${activeCheckKingSq})`;
    tacticalTone = 'danger';
  } else if (hasLastMove) {
    // 1. Nueva clavada provocada por la última jugada
    const newPin = pins.find(p => {
      const key = `${p.pinnerSq}->${p.pinnedSq}->${p.behindSq}`;
      const isByMover = p.attackerColor === lastMoverColor;
      return isByMover && (p.pinnerSq === movedToSq || (hasPrev && !prevPinKeys.has(key)));
    });

    // 2. Nueva debilidad atacada por la última jugada (en piezas del rival del que movió)
    const attackedWeakness = weaknesses.find(w => {
      if (w.color !== turnColor) return false;
      const directlyByLastMove = w.attackers.some(a => a.square === movedToSq);
      const newlyWeak = hasPrev && !prevWeakSet.has(w.square);
      return directlyByLastMove || newlyWeak;
    });

    // 3. Nueva fortaleza creada por la última jugada (pieza propia antes vulnerable/indefensa que ahora es fortaleza)
    const createdFortress = fortresses.find(f => {
      if (f.color !== lastMoverColor) return false;
      if (hasPrev && (prevWeakSet.has(f.square) || prevUndefSet.has(f.square))) return true;
      return false;
    });

    // 4. Nuevo jaque disponible habilitado por la última jugada
    const newAvailCheck = availableChecks.find(c => {
      const key = `${c.attackerColor}:${c.from}->${c.to}`;
      return hasPrev && !prevCheckKeys.has(key);
    });

    if (newPin) {
      lastMoveEffect = 'pin';
      tacticalLegend = `Clavada sobre ${newPin.pinnedSq}`;
      tacticalTone = 'danger';
    } else if (attackedWeakness) {
      lastMoveEffect = 'attackWeakness';
      tacticalLegend = moveSanDisplay
        ? `${moveSanDisplay} ataca una debilidad (${attackedWeakness.square})`
        : `Ataca una debilidad (${attackedWeakness.square})`;
      tacticalTone = 'danger';
    } else if (createdFortress) {
      lastMoveEffect = 'fortress';
      tacticalLegend = `Fortaleza (${createdFortress.square})`;
      tacticalTone = 'fortress';
    } else if (newAvailCheck && newAvailCheck.kingSquare) {
      lastMoveEffect = 'availableCheck';
      const chkSan = formatSan(newAvailCheck.san, notationLang);
      tacticalLegend = `Jaque disponible sobre ${newAvailCheck.kingSquare} (${chkSan})`;
      tacticalTone = 'danger';
    }
  }

  const analysis = {
    active: true,
    turnColor,
    inActiveCheck,
    activeCheckKingSq,
    weaknesses,
    fortresses,
    undefended,
    pins,
    availableChecks,
    lastMoveEffect,
    tacticalLegend,
    tacticalTone,
    shapes: []
  };

  analysis.shapes = buildTacticalJcaShapes(analysis, { showJcaArrows: false });
  return analysis;
}

/**
 * Construye los círculos JCA v2 sin flechas (RF-JCA-02 §4.2 y §5.1).
 * Prioridad estricta por casilla: Rojo (amenaza/clavada/jaque) > Amarillo (sin defensores) > Verde (fortaleza).
 */
function buildTacticalJcaShapes(tacticalAnalysis, { showJcaArrows = false } = {}) {
  if (!tacticalAnalysis || !tacticalAnalysis.active) return [];

  const circleMap = new Map();
  const priority = { green: 1, yellow: 2, red: 3 };

  const setCircle = (sq, brush) => {
    if (!sq) return;
    const prev = circleMap.get(sq);
    if (!prev || (priority[brush] || 0) >= (priority[prev] || 0)) {
      circleMap.set(sq, brush);
    }
  };

  // 1. Fortalezas bajo tensión (Verde)
  for (const f of tacticalAnalysis.fortresses || []) {
    setCircle(f.square, 'green');
  }

  // 2. Piezas activas sin defensores ni ataque inmediato (Amarillo)
  for (const u of tacticalAnalysis.undefended || []) {
    setCircle(u.square, 'yellow');
  }

  // 3. Debilidades atacadas, clavadas y objetivos de jaque (Rojo — máxima prioridad)
  for (const w of tacticalAnalysis.weaknesses || []) {
    setCircle(w.square, 'red');
  }
  for (const p of tacticalAnalysis.pins || []) {
    setCircle(p.pinnedSq, 'red');
  }
  if (tacticalAnalysis.inActiveCheck && tacticalAnalysis.activeCheckKingSq) {
    setCircle(tacticalAnalysis.activeCheckKingSq, 'red');
  }
  for (const chk of tacticalAnalysis.availableChecks || []) {
    if (chk.kingSquare) setCircle(chk.kingSquare, 'red');
  }

  const circles = Array.from(circleMap.entries()).map(([orig, brush]) => ({ orig, brush }));
  if (!showJcaArrows) return circles;
  return circles;
}

/**
 * Evalúa una casilla ocupada por una pieza de `oppositeColor(attackerColor)` mediante
 * análisis de atacantes/defensores legales (respetando clavadas) y simulación SEE
 * (Static Exchange Evaluation) que descubre automáticamente baterías y rayos X.
 */
function evaluateSquareExchange(board, targetSq, attackerColor) {
  const targetC = sqToCoords(targetSq);
  const empty = {
    square: targetSq,
    attacked: false,
    piece: null,
    attackers: [],
    defenders: [],
    seeScore: 0,
    status: 'none'
  };
  if (!targetC || !Array.isArray(board)) return empty;

  const defenderColor = oppositeColor(attackerColor);
  const targetPiece = board[targetC.r]?.[targetC.f];
  if (!targetPiece || targetPiece.color !== defenderColor || targetPiece.type === 'k') {
    return empty;
  }

  const attackers = getDirectAttackersToSquare(board, targetSq, attackerColor)
    .filter(a => isOwnKingSafeAfterPseudoMove(board, a.square, targetSq, attackerColor));

  if (!attackers.length) {
    return { ...empty, piece: targetPiece.type };
  }

  // Detectar defensores legales reales de targetSq (colocando una pieza enemiga ficticia para respetar clavadas)
  const defProbe = cloneBoardMatrix(board);
  defProbe[targetC.r][targetC.f] = { type: 'p', color: attackerColor };
  const defenders = getDirectAttackersToSquare(defProbe, targetSq, defenderColor)
    .filter(d => isOwnKingSafeAfterPseudoMove(defProbe, d.square, targetSq, defenderColor));

  // Simulación SEE paso a paso (descubre baterías / rayos X al retirar piezas que capturan)
  const simBoard = cloneBoardMatrix(board);
  const gain = [];
  let side = attackerColor;
  let occupantValue = PIECE_VALUES[targetPiece.type] || 0;

  for (let depth = 0; depth < 32; depth++) {
    const candidates = getDirectAttackersToSquare(simBoard, targetSq, side)
      .filter(a => isOwnKingSafeAfterPseudoMove(simBoard, a.square, targetSq, side));
    if (!candidates.length) break;

    candidates.sort((a, b) => (PIECE_VALUES[a.piece] || 0) - (PIECE_VALUES[b.piece] || 0));
    const chosen = candidates[0];
    const fromC = sqToCoords(chosen.square);
    if (!fromC) break;

    gain[depth] = depth === 0 ? occupantValue : occupantValue - gain[depth - 1];

    const movingPiece = simBoard[fromC.r][fromC.f];
    simBoard[fromC.r][fromC.f] = null;
    let placedType = movingPiece ? movingPiece.type : chosen.piece;
    if (placedType === 'p' && (targetC.r === 0 || targetC.r === 7)) {
      placedType = 'q';
    }
    simBoard[targetC.r][targetC.f] = { type: placedType, color: side };
    occupantValue = PIECE_VALUES[placedType] || 0;
    side = oppositeColor(side);
  }

  for (let d = gain.length - 1; d > 0; d--) {
    gain[d - 1] = -Math.max(-gain[d - 1], gain[d]);
  }
  const seeScore = gain.length ? gain[0] : 0;

  let status = 'defended';
  if (defenders.length === 0) {
    status = 'undefended';
  } else if (seeScore > 0) {
    status = 'underdefended';
  }

  return {
    square: targetSq,
    attacked: true,
    piece: targetPiece.type,
    attackers,
    defenders,
    seeScore,
    status
  };
}

/**
 * Identifica piezas adversarias atacadas que se encuentran sin defensa o con defensa insuficiente (SEE > 0),
 * diferenciándolas de las piezas atacadas pero suficientemente defendidas.
 */
function detectHangingPieces(board, analyzedColor, captures = []) {
  if (!Array.isArray(board) || !Array.isArray(captures) || !captures.length) return [];

  const evaluatedSquares = new Set();
  const hanging = [];

  for (const cap of captures) {
    const targetSq = cap.capturedSquare || cap.to;
    if (!targetSq || evaluatedSquares.has(targetSq)) continue;
    evaluatedSquares.add(targetSq);

    if (cap.isEnPassant) {
      // En captura al paso, el peón capturado no ocupa la casilla destino; verificar si la casilla destino está defendida
      const destC = sqToCoords(cap.to);
      if (!destC) continue;
      const epBoard = cloneBoardMatrix(board);
      const fromC = sqToCoords(cap.from);
      const capC = sqToCoords(targetSq);
      if (fromC) epBoard[fromC.r][fromC.f] = null;
      if (capC) epBoard[capC.r][capC.f] = null;
      epBoard[destC.r][destC.f] = { type: 'p', color: analyzedColor };
      const defenderColor = oppositeColor(analyzedColor);
      const epDefenders = getDirectAttackersToSquare(epBoard, cap.to, defenderColor)
        .filter(d => isOwnKingSafeAfterPseudoMove(epBoard, d.square, cap.to, defenderColor));
      if (!epDefenders.length) {
        hanging.push({
          square: targetSq,
          piece: 'p',
          status: 'undefended',
          seeScore: 1,
          attackers: [{ square: cap.from, piece: 'p', color: analyzedColor }],
          defenders: [],
          isNew: false
        });
      }
      continue;
    }

    const ev = evaluateSquareExchange(board, targetSq, analyzedColor);
    if (ev.status === 'undefended' || ev.status === 'underdefended') {
      hanging.push({
        square: targetSq,
        piece: ev.piece,
        status: ev.status,
        seeScore: ev.seeScore,
        attackers: ev.attackers,
        defenders: ev.defenders,
        isNew: false
      });
    }
  }

  hanging.sort((a, b) => (b.seeScore - a.seeScore) || ((PIECE_VALUES[b.piece] || 0) - (PIECE_VALUES[a.piece] || 0)));
  return hanging;
}

function pieceNameEs(type) {
  return PIECE_NAMES_ES[type] || 'Pieza';
}

/**
 * Compara la posición anterior (`prevFen`) con la actual para identificar amenazas nuevas
 * introducidas específicamente por la última jugada («movió con idea de...»).
 */
function detectNewThreatsFromPrevPosition({
  prevFen,
  analyzedColor,
  activeChecks = [],
  checks = [],
  captures = [],
  hanging = [],
  lastMove = null,
  ChessCtor = globalThis.Chess
} = {}) {
  const movedToSq = Array.isArray(lastMove) && lastMove.length === 2 ? lastMove[1] : null;
  const prevCapturePairs = new Set();
  const prevCheckPairs = new Set();
  const prevHangingMap = new Map();
  let hasPrevDiff = false;

  if (prevFen && typeof ChessCtor === 'function') {
    const prevChess = new ChessCtor();
    if (prevChess.load(prevFen)) {
      let evalPrevChess = prevChess;
      if (prevChess.turn() !== analyzedColor) {
        const flipped = flipFenTurn(prevFen);
        const alt = new ChessCtor();
        if (flipped && alt.load(flipped)) evalPrevChess = alt;
      }
      if (evalPrevChess.turn() === analyzedColor) {
        hasPrevDiff = true;
        const prevDetected = detectLegalChecksAndCaptures(evalPrevChess, ChessCtor);
        for (const pc of prevDetected.captures) {
          prevCapturePairs.add(`${pc.from}->${pc.capturedSquare || pc.to}`);
        }
        for (const pk of prevDetected.checks) {
          prevCheckPairs.add(`${pk.from}->${pk.to}`);
        }
        const prevHanging = detectHangingPieces(evalPrevChess.board(), analyzedColor, prevDetected.captures);
        for (const ph of prevHanging) {
          prevHangingMap.set(ph.square, ph);
        }
      }
    }
  }

  const newTargetSquares = new Set();
  for (const cap of captures) {
    const targetSq = cap.capturedSquare || cap.to;
    const pairKey = `${cap.from}->${targetSq}`;
    cap.isNew = hasPrevDiff
      ? (cap.from === movedToSq || !prevCapturePairs.has(pairKey))
      : (movedToSq ? cap.from === movedToSq : true);
    if (cap.isNew && targetSq) newTargetSquares.add(targetSq);
  }

  for (const chk of checks) {
    const pairKey = `${chk.from}->${chk.to}`;
    chk.isNew = hasPrevDiff
      ? (chk.from === movedToSq || !prevCheckPairs.has(pairKey))
      : (movedToSq ? chk.from === movedToSq : true);
  }

  const hangingBySquare = new Map();
  for (const h of hanging) {
    const prevH = prevHangingMap.get(h.square);
    h.isNew = hasPrevDiff
      ? (!prevH || h.seeScore > prevH.seeScore || newTargetSquares.has(h.square))
      : true;
    hangingBySquare.set(h.square, h);
  }

  const newThreats = [];
  if (activeChecks.length) {
    newThreats.push({
      kind: 'activeCheck',
      square: activeChecks[0].to,
      piece: 'k',
      label: `jaque al Rey en ${activeChecks[0].to}`
    });
  }

  const addedThreatSquares = new Set();
  for (const h of hanging) {
    if (!h.isNew) continue;
    addedThreatSquares.add(h.square);
    const reasonLbl = h.status === 'undefended' ? 'sin defensa' : 'defensa insuficiente';
    newThreats.push({
      kind: h.status,
      square: h.square,
      piece: h.piece,
      seeScore: h.seeScore,
      label: `${pieceNameEs(h.piece)} en ${h.square} (${reasonLbl})`
    });
  }

  for (const cap of captures) {
    const targetSq = cap.capturedSquare || cap.to;
    if (!cap.isNew || !targetSq || addedThreatSquares.has(targetSq) || hangingBySquare.has(targetSq)) continue;
    addedThreatSquares.add(targetSq);
    newThreats.push({
      kind: 'attack',
      square: targetSq,
      piece: cap.captured,
      label: `${pieceNameEs(cap.captured)} en ${targetSq} (defendido)`
    });
  }

  for (const chk of checks) {
    if (!chk.isNew) continue;
    const chkKey = `chk:${chk.to}`;
    if (addedThreatSquares.has(chkKey)) continue;
    addedThreatSquares.add(chkKey);
    newThreats.push({
      kind: 'check',
      square: chk.to,
      piece: chk.piece,
      label: `jaque con ${pieceNameEs(chk.piece)} en ${chk.to}`
    });
  }

  let ideaSummary = '';
  if (newThreats.length) {
    const topLabels = newThreats.slice(0, 2).map(t => t.label);
    const extraCount = newThreats.length - topLabels.length;
    ideaSummary = `Idea de la jugada: amenaza ${topLabels.join(' y ')}${extraCount > 0 ? ` (+${extraCount} más)` : ''}.`;
  } else if (hanging.length) {
    const firstH = hanging[0];
    const reasonLbl = firstH.status === 'undefended' ? 'sin defensa' : 'defensa insuficiente';
    ideaSummary = `Atención: ${pieceNameEs(firstH.piece)} en ${firstH.square} (${reasonLbl}).`;
  }

  return { hasPrevDiff, newThreats, ideaSummary };
}

/**
 * Construye las formas SVG desacopladas (`orig`, `dest`, `brush`, opcional `dashed`/`opacity`)
 * aplicando deduplicación y prioridad visual (amarillo > rojo en círculos sobre piezas colgando).
 */
function buildJcaShapes(analysis) {
  if (!analysis || !analysis.active) return [];

  const arrowMap = new Map();
  const circleMap = new Map();

  const addArrow = (orig, dest, brush = 'red', extra = {}) => {
    if (!orig || !dest || orig === dest) return;
    const dashed = Boolean(extra.dashed);
    const opacity = extra.opacity;
    const key = `${orig}->${dest}:${brush}`;
    const existing = arrowMap.get(key);
    const shouldReplace = !existing
      || (existing.dashed && !dashed)
      || ((existing.opacity ?? 1) < (opacity ?? 1));
    if (shouldReplace) {
      arrowMap.set(key, {
        orig,
        dest,
        brush,
        ...(dashed ? { dashed: true, strokeWidth: extra.strokeWidth || 7 } : {}),
        ...(opacity !== undefined ? { opacity } : {})
      });
    }
  };

  const addCircle = (orig, brush = 'red') => {
    if (!orig) return;
    const current = circleMap.get(orig);
    if (current === 'yellow' && brush !== 'yellow') return;
    circleMap.set(orig, brush);
  };

  for (const ac of analysis.activeChecks || []) {
    addArrow(ac.from, ac.to, 'red');
    addCircle(ac.to, 'red');
  }

  const dimOldArrows = Boolean(analysis.hasPrevDiff);
  for (const cap of analysis.captures || []) {
    const opacity = dimOldArrows && cap.isNew === false ? 0.56 : undefined;
    addArrow(cap.from, cap.to, 'red', opacity !== undefined ? { opacity } : {});
    addCircle(cap.capturedSquare || cap.to, 'red');
  }

  const pureDiscoveredByOrigin = new Map();

  for (const chk of analysis.checks || []) {
    if (chk.isDiscovered && !chk.isDirect && !chk.isCapture && !chk.isDoubleCheck) {
      if (!pureDiscoveredByOrigin.has(chk.from)) pureDiscoveredByOrigin.set(chk.from, []);
      pureDiscoveredByOrigin.get(chk.from).push(chk);
      continue;
    }

    addArrow(chk.from, chk.to, 'red');
    if (chk.kingSquare) addCircle(chk.kingSquare, 'red');
    if (chk.isDiscovered && chk.kingSquare) {
      for (const discSq of chk.discoveredFrom || []) {
        addArrow(discSq, chk.kingSquare, 'red', { dashed: true, strokeWidth: 7 });
      }
    }
  }

  for (const [, list] of pureDiscoveredByOrigin.entries()) {
    const sample = list[0];
    if (!sample) continue;
    if (list.length <= 2) {
      for (const chk of list) {
        addArrow(chk.from, chk.to, 'red');
      }
      if (sample.kingSquare) {
        addCircle(sample.kingSquare, 'red');
        for (const discSq of sample.discoveredFrom || []) {
          addArrow(discSq, sample.kingSquare, 'red', { dashed: true, strokeWidth: 7 });
        }
      }
    } else if (sample.kingSquare) {
      addCircle(sample.kingSquare, 'red');
      for (const discSq of sample.discoveredFrom || []) {
        addArrow(discSq, sample.kingSquare, 'red');
      }
    }
  }

  for (const item of analysis.hanging || []) {
    if (item && item.square) {
      addCircle(item.square, 'yellow');
    }
  }

  const circles = Array.from(circleMap.entries()).map(([orig, brush]) => ({ orig, brush }));
  const arrows = Array.from(arrowMap.values());
  return [...circles, ...arrows];
}

/**
 * Analiza una posición FEN con el principio JCA (Jaques y Capturas desde la perspectiva indicada).
 */
function analyzeJcaPosition({
  fen,
  mode = JCA_MODES.NONE,
  hasLastMove = false,
  lastMove = null,
  prevFen = null,
  ChessCtor = globalThis.Chess
} = {}) {
  const emptyBase = {
    mode,
    active: false,
    unavailable: false,
    reason: '',
    turnColor: null,
    analyzedColor: null,
    targetColor: null,
    inActiveCheck: false,
    activeChecks: [],
    checks: [],
    captures: [],
    hanging: [],
    newThreats: [],
    hasPrevDiff: false,
    ideaSummary: '',
    lastMove: Array.isArray(lastMove) ? [...lastMove] : null,
    prevFen: prevFen || null,
    counts: {
      checks: 0,
      captures: 0,
      hanging: 0
    },
    shapes: []
  };

  if (!fen || typeof ChessCtor !== 'function') {
    return { ...emptyBase, reason: 'Posición no disponible.' };
  }

  const chess = new ChessCtor();
  if (!chess.load(fen)) {
    return { ...emptyBase, reason: 'FEN inválido.' };
  }

  const turnColor = chess.turn();

  if (mode !== JCA_MODES.SELF && mode !== JCA_MODES.RIVAL) {
    return { ...emptyBase, mode: JCA_MODES.NONE, turnColor };
  }

  if (mode === JCA_MODES.RIVAL && !hasLastMove) {
    return {
      ...emptyBase,
      mode,
      turnColor,
      analyzedColor: oppositeColor(turnColor),
      targetColor: turnColor,
      unavailable: true,
      reason: 'Sin jugada previa del rival en esta posición.'
    };
  }

  const analyzedColor = mode === JCA_MODES.SELF ? turnColor : oppositeColor(turnColor);
  const targetColor = oppositeColor(analyzedColor);

  let activeChecks = [];
  let checks = [];
  let captures = [];
  let inActiveCheck = false;

  if (mode === JCA_MODES.SELF) {
    const detected = detectLegalChecksAndCaptures(chess, ChessCtor);
    checks = detected.checks;
    captures = detected.captures;
  } else {
    const board = chess.board();
    const targetKingSq = findKingSquare(board, targetColor);
    inActiveCheck = chess.in_check();

    if (inActiveCheck && targetKingSq) {
      const directToKing = getDirectAttackersToSquare(board, targetKingSq, analyzedColor);
      activeChecks = directToKing.map(att => ({
        from: att.square,
        to: targetKingSq,
        piece: att.piece
      }));
      captures = detectRivalCapturesUnderActiveCheck(board, analyzedColor);
    } else {
      const flippedFen = flipFenTurn(fen);
      const simChess = new ChessCtor();
      if (flippedFen && simChess.load(flippedFen)) {
        const detected = detectLegalChecksAndCaptures(simChess, ChessCtor);
        checks = detected.checks;
        captures = detected.captures;
      }
    }
  }

  const boardForHanging = chess.board();
  const hanging = detectHangingPieces(boardForHanging, analyzedColor, captures);

  let hasPrevDiff = false;
  let newThreats = [];
  let ideaSummary = '';
  if (mode === JCA_MODES.RIVAL) {
    const diff = detectNewThreatsFromPrevPosition({
      prevFen,
      analyzedColor,
      activeChecks,
      checks,
      captures,
      hanging,
      lastMove,
      ChessCtor
    });
    hasPrevDiff = diff.hasPrevDiff;
    newThreats = diff.newThreats;
    ideaSummary = diff.ideaSummary;
  }

  const checkTotal = activeChecks.length + checks.length;
  const result = {
    ...emptyBase,
    mode,
    active: true,
    turnColor,
    analyzedColor,
    targetColor,
    inActiveCheck,
    activeChecks,
    checks,
    captures,
    hanging,
    newThreats,
    hasPrevDiff,
    ideaSummary,
    counts: {
      checks: checkTotal,
      captures: captures.length,
      hanging: hanging.length
    }
  };

  result.shapes = buildJcaShapes(result);
  return result;
}

/**
 * Convierte la evaluación UCI (perspectiva del bando al turno) a notación estándar (+ Blancas / - Negras).
 */
function formatEngineScore(scoreType, scoreValue, turnColor = 'w') {
  const sign = turnColor === 'b' ? -1 : 1;
  const val = Number(scoreValue) || 0;
  if (scoreType === 'mate') {
    const signedMate = val * sign;
    const prefix = signedMate >= 0 ? '+' : '-';
    return `${prefix}M${Math.abs(signedMate)}`;
  }
  const signedCp = val * sign;
  const absTenths = Math.round(Math.abs(signedCp) / 10);
  if (absTenths === 0) return '0.0';
  const pawns = (signedCp < 0 ? -absTenths : absTenths) / 10;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

/**
 * Clasifica la evaluación exacta en centipawns (o mate) de Stockfish según la escala calibrada
 * en v1.1.3 (benchmark 848 posiciones Lichess vs. Stockfish local) desde perspectiva de Blancas.
 */
function classifyEngineScore(scoreType, scoreValue, turnColor = 'w') {
  const sign = turnColor === 'b' ? -1 : 1;
  const val = Number(scoreValue) || 0;
  const scoreText = formatEngineScore(scoreType, scoreValue, turnColor);

  if (scoreType === 'mate') {
    const signedMate = val * sign;
    if (signedMate >= 0) {
      return {
        scoreText,
        symbol: '+-',
        label: 'Mate forzado blancas',
        whitePct: 100,
        cpEquivalent: 10000
      };
    }
    return {
      scoreText,
      symbol: '-+',
      label: 'Mate forzado negras',
      whitePct: 0,
      cpEquivalent: -10000
    };
  }

  const cp = Math.round(val * sign);
  let symbol = '=';
  let label = 'Posición igualada';

  if (cp >= 146) {
    symbol = '+-';
    label = 'Ventaja decisiva blanca';
  } else if (cp >= 76) {
    symbol = '+/-';
    label = 'Ventaja blanca';
  } else if (cp >= 36) {
    symbol = '+/=';
    label = 'Ligera ventaja blanca';
  } else if (cp <= -146) {
    symbol = '-+';
    label = 'Ventaja decisiva negra';
  } else if (cp <= -76) {
    symbol = '-/+';
    label = 'Ventaja negra';
  } else if (cp <= -36) {
    symbol = '=/+';
    label = 'Ligera ventaja negra';
  }

  const rawPct = 50 + 50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1);
  const whitePct = Math.max(5, Math.min(95, Math.round(rawPct)));

  return {
    scoreText,
    symbol,
    label,
    whitePct,
    cpEquivalent: cp
  };
}

/**
 * Convierte una lista de jugadas UCI (`pvUci`) desde `fen` a una línea numerada en SAN (`es`/`en`).
 */
function formatPvLineToSan({
  fen,
  pvUci = [],
  maxPlies = STOCKFISH_TOP3_DEFAULTS.maxPlies,
  notationLang = 'es',
  ChessCtor = globalThis.Chess
} = {}) {
  if (!fen || !Array.isArray(pvUci) || !pvUci.length || typeof ChessCtor !== 'function') {
    return { firstMove: null, lineText: '', movesCount: 0 };
  }

  const chess = new ChessCtor();
  if (!chess.load(fen)) {
    return { firstMove: null, lineText: '', movesCount: 0 };
  }

  const fenParts = String(fen).trim().split(/\s+/);
  let side = fenParts[1] === 'b' ? 'b' : 'w';
  let fullMove = Math.max(1, Number(fenParts[5]) || 1);
  const limit = Math.max(1, Number(maxPlies) || STOCKFISH_TOP3_DEFAULTS.maxPlies);

  const tokens = [];
  let firstMove = null;
  let movesCount = 0;

  for (let i = 0; i < pvUci.length && i < limit; i++) {
    const parsed = parseUciMove(pvUci[i]);
    if (!parsed) break;
    const applied = chess.move(parsed);
    if (!applied) break;

    const sanDisplay = formatSan(applied.san, notationLang);
    if (!firstMove) {
      firstMove = {
        from: applied.from,
        to: applied.to,
        san: sanDisplay,
        uci: pvUci[i]
      };
    }

    if (side === 'w') {
      tokens.push(`${fullMove}. ${sanDisplay}`);
      side = 'b';
    } else {
      if (i === 0) tokens.push(`${fullMove}... ${sanDisplay}`);
      else tokens.push(sanDisplay);
      fullMove++;
      side = 'w';
    }
    movesCount++;
  }

  return {
    firstMove,
    lineText: tokens.join(' '),
    movesCount
  };
}

/**
 * Transforma las líneas MultiPV crudas de Stockfish en entradas formateadas `a)`, `b)`, `c)`.
 */
function buildStockfishTopLines({
  fen,
  rawLines = [],
  maxPlies = STOCKFISH_TOP3_DEFAULTS.maxPlies,
  notationLang = 'es',
  ChessCtor = globalThis.Chess
} = {}) {
  if (!fen || !Array.isArray(rawLines) || !rawLines.length) return [];
  const turnColor = String(fen).trim().split(/\s+/)[1] === 'b' ? 'b' : 'w';

  const seenFirstMoves = new Set();
  const result = [];

  for (const raw of rawLines) {
    if (!raw || !Array.isArray(raw.pv) || !raw.pv.length) continue;
    const formatted = formatPvLineToSan({
      fen,
      pvUci: raw.pv,
      maxPlies,
      notationLang,
      ChessCtor
    });
    if (!formatted.firstMove) continue;
    const key = `${formatted.firstMove.from}-${formatted.firstMove.to}`;
    if (seenFirstMoves.has(key)) continue;
    seenFirstMoves.add(key);

    const idx = result.length;
    const scoreInfo = classifyEngineScore(raw.scoreType, raw.scoreValue, turnColor);
    result.push({
      rank: idx + 1,
      letter: TOP_LINE_LETTERS[idx] || String(idx + 1),
      depth: Number(raw.depth) || 0,
      scoreType: raw.scoreType || 'cp',
      scoreValue: Number(raw.scoreValue) || 0,
      scoreText: scoreInfo.scoreText,
      scoreSymbol: scoreInfo.symbol,
      scoreLabel: scoreInfo.label,
      whitePct: scoreInfo.whitePct,
      firstMove: formatted.firstMove,
      lineText: formatted.lineText
    });
  }

  return result;
}

/**
 * Construye las flechas azules de grosor uniforme de las mejores opciones sugeridas por Stockfish
 * y, opcionalmente, el número circulado (1, 2, 3) centrado en la casilla destino.
 */
function buildStockfishShapes(topLines = [], options = {}) {
  if (!Array.isArray(topLines) || !topLines.length) return [];
  const brush = options.brush || STOCKFISH_TOP3_DEFAULTS.brush;
  const strokeWidth = Number(options.strokeWidth) || STOCKFISH_TOP3_DEFAULTS.strokeWidth;
  const showRankBadges = options.showRankBadges !== undefined
    ? Boolean(options.showRankBadges)
    : STOCKFISH_TOP3_DEFAULTS.showRankBadges;

  const sliced = topLines.slice(0, 3);
  const arrows = [];
  const badges = [];
  const seenBadgeDest = new Set();

  // Flechas en orden inverso para que la #1 quede encima si hay cruces, todas con el mismo grosor
  for (let i = sliced.length - 1; i >= 0; i--) {
    const line = sliced[i];
    if (!line?.firstMove?.from || !line?.firstMove?.to) continue;
    arrows.push({
      orig: line.firstMove.from,
      dest: line.firstMove.to,
      brush,
      strokeWidth
    });
  }

  // Números circulados 1, 2, 3 centrados en la casilla destino (deduplicados priorizando el mejor rango)
  if (showRankBadges) {
    for (const line of sliced) {
      const dest = line?.firstMove?.to;
      if (!dest || seenBadgeDest.has(dest)) continue;
      seenBadgeDest.add(dest);
      badges.push({
        orig: dest,
        brush,
        label: String(line.rank),
        radius: 19,
        fontSize: 22
      });
    }
  }

  return [...arrows, ...badges];
}

/**
 * Comprueba si `lastMove` ([from, to]) coincide con alguna de las 3 mejores jugadas
 * recomendadas por Stockfish en la posición anterior (`prevFen`).
 */
function findMatchingStockfishMove({
  prevFen,
  prevRawLines = [],
  lastMove = null,
  notationLang = 'es',
  ChessCtor = globalThis.Chess
} = {}) {
  if (!prevFen || !Array.isArray(prevRawLines) || !prevRawLines.length) return null;
  if (!Array.isArray(lastMove) || lastMove.length !== 2) return null;

  const [lmFrom, lmTo] = lastMove;
  const topLines = buildStockfishTopLines({
    fen: prevFen,
    rawLines: prevRawLines,
    maxPlies: 1,
    notationLang,
    ChessCtor
  }).slice(0, 3);

  for (const line of topLines) {
    if (line.firstMove && line.firstMove.from === lmFrom && line.firstMove.to === lmTo) {
      return {
        rank: line.rank,
        from: lmFrom,
        to: lmTo,
        san: line.firstMove.san,
        scoreText: line.scoreText
      };
    }
  }
  return null;
}

/**
 * Formatea la última jugada realizada con su número de jugada a partir del FEN resultante
 * (p. ej. "1. e4" o "1...Cf6").
 */
function formatLastMoveLabel({ fen, lastMoveSan, notationLang = 'es' } = {}) {
  if (!lastMoveSan) return '';
  const sanDisplay = formatSan(lastMoveSan, notationLang);
  const parts = String(fen || '').trim().split(/\s+/);
  if (parts.length !== 6) return sanDisplay;
  const turn = parts[1];
  const fullMove = Math.max(1, Number(parts[5]) || 1);
  if (turn === 'b') {
    return `${fullMove}. ${sanDisplay}`;
  }
  return `${Math.max(1, fullMove - 1)}...${sanDisplay}`;
}

/**
 * Construye la leyenda de evaluación y coincidencia de la última jugada con Stockfish (RF-JCA-02 §4.1 y §6).
 */
function buildMatchLegendInfo({
  fen,
  lastMoveSan = null,
  bestLine = null,
  prevMatch = null,
  prevChecked = true,
  notationLang = 'es'
} = {}) {
  if (!lastMoveSan) return null;
  const moveLabel = formatLastMoveLabel({ fen, lastMoveSan, notationLang });
  const evalPart = bestLine && bestLine.scoreText
    ? ` (${bestLine.scoreText}, ${bestLine.scoreSymbol})`
    : '';

  if (prevMatch) {
    return {
      tone: 'match',
      text: `${moveLabel}${evalPart}, coincide con Stockfish`
    };
  }
  if (!prevChecked) {
    return {
      tone: 'pending',
      text: `${moveLabel}${evalPart}, verificando coincidencia...`
    };
  }
  return {
    tone: 'nomatch',
    text: `${moveLabel}${evalPart}, no coincide con Stockfish`
  };
}

/**
 * Controlador de interfaz desacoplado que monta el panel «Análisis Táctico JCA-Stockfish»
 * con interruptor ON/OFF, leyendas y barra vertical de evaluación en Catálogo de Variantes.
 */
class JcaBoardController {
  constructor(options = {}) {
    this.mountContainerEl = typeof options.mountContainerEl === 'string'
      ? document.getElementById(options.mountContainerEl)
      : (options.mountContainerEl || null);
    this.anchorControlsEl = typeof options.anchorControlsEl === 'string'
      ? document.getElementById(options.anchorControlsEl)
      : (options.anchorControlsEl || null);
    this.evalBarBoardOuterEl = typeof options.evalBarBoardOuterEl === 'string'
      ? document.getElementById(options.evalBarBoardOuterEl)
      : (options.evalBarBoardOuterEl || null);
    this.groupName = options.groupName || `jca-mode-${Math.random().toString(36).slice(2, 8)}`;
    this.ChessCtor = options.ChessCtor || globalThis.Chess;
    this.boardCtrl = options.boardCtrl || null;
    this.getNotationLang = typeof options.getNotationLang === 'function'
      ? options.getNotationLang
      : () => (options.notationLang || 'es');
    this.enableStockfish = options.enableStockfish !== false;
    this.stockfishOptions = {
      ...STOCKFISH_TOP3_DEFAULTS,
      ...(options.stockfishOptions || {})
    };
    this.engineFactory = typeof options.engineFactory === 'function'
      ? options.engineFactory
      : () => new StockfishEngine({
          workerPath: this.stockfishOptions.workerPath,
          skillLevel: this.stockfishOptions.skillLevel,
          movetimeMs: this.stockfishOptions.movetimeMs
        });
    this.onModeChange = typeof options.onModeChange === 'function' ? options.onModeChange : null;

    this.mode = JCA_MODES.NONE;
    this.position = null;
    this.lastAnalysis = null;
    this.rootEl = null;
    this._toggleBtnEl = null;
    this._toggleStateEl = null;
    this._summaryEl = null;
    this._sfHeaderEl = null;
    this._sfMatchEl = null;
    this._sfLinesEl = null;
    this._noticeEl = null;

    // Barra vertical de evaluación a la izquierda del tablero
    this._evalBarEl = null;
    this._evalWhiteFillEl = null;
    this._evalTopValEl = null;
    this._evalBottomValEl = null;

    // Estado interno perezoso y protegido para Stockfish Top 3
    this._engine = null;
    this._sfCache = new Map();
    this._sfDebounceTimer = null;
    this._sfRequestSeq = 0;

    if (this.mountContainerEl || this.anchorControlsEl) {
      this._mount();
    }
    if (this.evalBarBoardOuterEl) {
      this._mountEvalBar();
    }
  }

  _mount() {
    if (this.rootEl || (!this.mountContainerEl && !this.anchorControlsEl)) return;

    const fieldset = document.createElement('fieldset');
    fieldset.className = 'jca-panel';
    fieldset.dataset.jcaGroup = this.groupName;

    const header = document.createElement('div');
    header.className = 'jca-panel-header';

    const legend = document.createElement('legend');
    legend.className = 'jca-panel-title';
    legend.textContent = 'Análisis Táctico JCA-Stockfish';

    const summary = document.createElement('span');
    summary.className = 'jca-summary';
    summary.textContent = 'OFF';
    this._summaryEl = summary;

    header.appendChild(legend);
    header.appendChild(summary);
    fieldset.appendChild(header);

    // Control único ON / OFF «Analizar Posición» (RF-JCA-02 §2.1)
    const toggleRow = document.createElement('div');
    toggleRow.className = 'jca-toggle-row';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'jca-toggle-btn';
    toggleBtn.setAttribute('role', 'switch');
    toggleBtn.setAttribute('aria-checked', 'false');
    toggleBtn.setAttribute('aria-label', 'Analizar Posición');

    const toggleTextWrap = document.createElement('span');
    toggleTextWrap.className = 'jca-toggle-text';

    const toggleTitle = document.createElement('span');
    toggleTitle.className = 'jca-toggle-label';
    toggleTitle.textContent = 'Analizar Posición';

    const toggleSub = document.createElement('span');
    toggleSub.className = 'jca-toggle-sub';
    toggleSub.textContent = 'Círculos JCA + 3 mejores opciones de Stockfish';

    toggleTextWrap.appendChild(toggleTitle);
    toggleTextWrap.appendChild(toggleSub);

    const switchWrap = document.createElement('span');
    switchWrap.className = 'jca-switch-wrap';

    const statePill = document.createElement('span');
    statePill.className = 'jca-switch-state';
    statePill.textContent = 'OFF';
    this._toggleStateEl = statePill;

    const switchTrack = document.createElement('span');
    switchTrack.className = 'jca-switch-track';
    const switchThumb = document.createElement('span');
    switchThumb.className = 'jca-switch-thumb';
    switchTrack.appendChild(switchThumb);

    switchWrap.appendChild(statePill);
    switchWrap.appendChild(switchTrack);

    toggleBtn.appendChild(toggleTextWrap);
    toggleBtn.appendChild(switchWrap);
    toggleBtn.addEventListener('click', () => {
      this.setEnabled(this.mode === JCA_MODES.NONE);
    });
    this._toggleBtnEl = toggleBtn;

    toggleRow.appendChild(toggleBtn);
    fieldset.appendChild(toggleRow);

    // Leyenda de coincidencia de la jugada realizada con Stockfish (azul / gris neutro)
    const sfMatch = document.createElement('div');
    sfMatch.className = 'jca-sf-match';
    sfMatch.style.display = 'none';
    this._sfMatchEl = sfMatch;
    fieldset.appendChild(sfMatch);

    // Encabezado claro del alcance del análisis (RF-JCA-02 §2.2)
    const sfHeader = document.createElement('div');
    sfHeader.className = 'jca-sf-header';
    sfHeader.style.display = 'none';
    this._sfHeaderEl = sfHeader;
    fieldset.appendChild(sfHeader);

    // Listado compacto de las 3 mejores continuaciones
    const sfLines = document.createElement('div');
    sfLines.className = 'jca-sf-lines';
    sfLines.style.display = 'none';
    this._sfLinesEl = sfLines;
    fieldset.appendChild(sfLines);

    // Leyenda táctica JCA inferior (rojo / verde / neutro)
    const notice = document.createElement('div');
    notice.className = 'jca-notice';
    notice.style.display = 'none';
    this._noticeEl = notice;
    fieldset.appendChild(notice);

    if (this.mountContainerEl) {
      this.mountContainerEl.appendChild(fieldset);
    } else if (this.anchorControlsEl) {
      this.anchorControlsEl.insertAdjacentElement('afterend', fieldset);
    }
    this.rootEl = fieldset;
    this._syncToggleUI();
  }

  _mountEvalBar() {
    if (!this.evalBarBoardOuterEl || this._evalBarEl) return;

    const bar = document.createElement('div');
    bar.className = 'jca-eval-bar';
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', 'Barra de evaluación de Stockfish');
    bar.style.display = 'none';

    const whiteFill = document.createElement('div');
    whiteFill.className = 'jca-eval-white';
    whiteFill.style.height = '50%';

    const topVal = document.createElement('span');
    topVal.className = 'jca-eval-val is-top';
    topVal.textContent = '';

    const bottomVal = document.createElement('span');
    bottomVal.className = 'jca-eval-val is-bottom';
    bottomVal.textContent = '0.0';

    bar.appendChild(whiteFill);
    bar.appendChild(topVal);
    bar.appendChild(bottomVal);

    this.evalBarBoardOuterEl.prepend(bar);
    this._evalBarEl = bar;
    this._evalWhiteFillEl = whiteFill;
    this._evalTopValEl = topVal;
    this._evalBottomValEl = bottomVal;
  }

  _syncToggleUI() {
    const isOn = this.mode !== JCA_MODES.NONE;
    if (this._toggleBtnEl) {
      this._toggleBtnEl.setAttribute('aria-checked', isOn ? 'true' : 'false');
      this._toggleBtnEl.classList.toggle('is-on', isOn);
    }
    if (this._toggleStateEl) {
      this._toggleStateEl.textContent = isOn ? 'ON' : 'OFF';
    }
  }

  _renderEvalBarUI(bestLine = null, loading = false) {
    if (!this._evalBarEl || !this.evalBarBoardOuterEl) return;
    const isOn = this.mode === JCA_MODES.STOCKFISH;
    if (!isOn) {
      this._evalBarEl.style.display = 'none';
      this.evalBarBoardOuterEl.classList.remove('is-eval-active');
      return;
    }

    this.evalBarBoardOuterEl.classList.add('is-eval-active');
    this._evalBarEl.style.display = '';
    const isFlipped = this.position?.orientation === 'black';
    this._evalBarEl.classList.toggle('is-flipped', isFlipped);

    if (loading || !bestLine) {
      if (this._evalWhiteFillEl) this._evalWhiteFillEl.style.height = '50%';
      if (this._evalTopValEl) this._evalTopValEl.textContent = '';
      if (this._evalBottomValEl) this._evalBottomValEl.textContent = loading ? '...' : '0.0';
      this._evalBarEl.title = 'Calculando evaluación con Stockfish...';
      return;
    }

    const whitePct = Number.isFinite(bestLine.whitePct) ? bestLine.whitePct : 50;
    if (this._evalWhiteFillEl) {
      this._evalWhiteFillEl.style.height = `${whitePct}%`;
    }

    const shortScore = String(bestLine.scoreText || '0.0').replace(/^\+/, '');
    const whiteAdvantage = whitePct >= 50;
    // Mostrar el valor en el extremo del bando con ventaja (ajustado si el tablero está girado)
    const showAtBottom = isFlipped ? !whiteAdvantage : whiteAdvantage;

    if (this._evalTopValEl) {
      this._evalTopValEl.textContent = showAtBottom ? '' : shortScore;
      this._evalTopValEl.classList.toggle('is-on-white', isFlipped);
    }
    if (this._evalBottomValEl) {
      this._evalBottomValEl.textContent = showAtBottom ? shortScore : '';
      this._evalBottomValEl.classList.toggle('is-on-white', !isFlipped);
    }

    this._evalBarEl.title = `Evaluación: ${bestLine.scoreText} (${bestLine.scoreSymbol}) — ${bestLine.scoreLabel}`;
    this._evalBarEl.setAttribute('aria-label', `Evaluación ${bestLine.scoreText} (${bestLine.scoreLabel})`);
  }

  _renderSfHeaderUI(positionState) {
    if (!this._sfHeaderEl) return;
    if (this.mode !== JCA_MODES.STOCKFISH || !positionState?.fen) {
      this._sfHeaderEl.style.display = 'none';
      this._sfHeaderEl.textContent = '';
      return;
    }
    const turnToken = String(positionState.fen).trim().split(/\s+/)[1];
    const turnName = JCA_COLOR_LABELS[turnToken] || 'Blancas';
    const prefix = positionState.hasLastMove
      ? '3 mejores opciones (4–5 jugadas)'
      : '3 mejores opciones iniciales (4–5 jugadas)';
    this._sfHeaderEl.style.display = '';
    this._sfHeaderEl.textContent = `${prefix} — Turno: ${turnName}`;
  }

  _cancelStockfishPending() {
    if (this._sfDebounceTimer !== null) {
      clearTimeout(this._sfDebounceTimer);
      this._sfDebounceTimer = null;
    }
    this._sfRequestSeq++;
    if (this._engine) {
      this._engine.stop();
    }
  }

  terminateEngine() {
    this._cancelStockfishPending();
    if (this._engine) {
      this._engine.terminate();
      this._engine = null;
    }
  }

  _cacheSet(fen, rawLines) {
    const max = Math.max(10, Number(this.stockfishOptions.maxCacheSize) || 50);
    if (this._sfCache.has(fen)) {
      this._sfCache.delete(fen);
    }
    this._sfCache.set(fen, rawLines);
    while (this._sfCache.size > max) {
      const oldestKey = this._sfCache.keys().next().value;
      this._sfCache.delete(oldestKey);
    }
  }

  _renderStockfishLinesUI(topLines, loading = false) {
    if (!this._sfLinesEl) return;
    if (this.mode !== JCA_MODES.STOCKFISH) {
      this._sfLinesEl.style.display = 'none';
      this._sfLinesEl.innerHTML = '';
      return;
    }

    this._sfLinesEl.style.display = '';
    this._sfLinesEl.innerHTML = '';

    if (loading) {
      const row = document.createElement('div');
      row.className = 'jca-sf-loading';
      row.textContent = 'Calculando las 3 mejores opciones con Stockfish...';
      this._sfLinesEl.appendChild(row);
      return;
    }

    if (!topLines || !topLines.length) {
      this._sfLinesEl.style.display = 'none';
      return;
    }

    for (const item of topLines) {
      const row = document.createElement('div');
      row.className = `jca-sf-line is-rank-${item.rank}`;

      const badge = document.createElement('span');
      badge.className = 'jca-sf-letter';
      badge.textContent = `${item.rank})`;

      const score = document.createElement('span');
      score.className = 'jca-sf-score';
      score.textContent = `${item.scoreText} ${item.scoreSymbol}`;
      score.title = item.scoreLabel || '';

      const moves = document.createElement('span');
      moves.className = 'jca-sf-pv';
      moves.textContent = item.lineText;

      row.appendChild(badge);
      row.appendChild(score);
      row.appendChild(moves);
      this._sfLinesEl.appendChild(row);
    }
  }

  _renderMatchBadgeUI(legendInfo) {
    if (!this._sfMatchEl) return;
    if (this.mode !== JCA_MODES.STOCKFISH || !legendInfo || !legendInfo.text) {
      this._sfMatchEl.style.display = 'none';
      this._sfMatchEl.className = 'jca-sf-match';
      this._sfMatchEl.textContent = '';
      return;
    }
    this._sfMatchEl.style.display = '';
    this._sfMatchEl.className = legendInfo.tone === 'match'
      ? 'jca-sf-match is-match'
      : 'jca-sf-match is-nomatch';
    this._sfMatchEl.textContent = legendInfo.text;
  }

  _renderJcaNoticeUI(jcaAnalysis, { fallbackEmptyText = '' } = {}) {
    if (!this._noticeEl) return;

    if (!jcaAnalysis || !jcaAnalysis.active) {
      if (fallbackEmptyText) {
        this._noticeEl.style.display = '';
        this._noticeEl.className = 'jca-notice';
        this._noticeEl.textContent = fallbackEmptyText;
      } else {
        this._noticeEl.style.display = 'none';
        this._noticeEl.className = 'jca-notice';
        this._noticeEl.textContent = '';
      }
      return;
    }

    if (typeof jcaAnalysis.tacticalLegend === 'string') {
      this._noticeEl.style.display = '';
      if (jcaAnalysis.tacticalTone === 'danger') {
        this._noticeEl.className = 'jca-notice is-threat';
      } else if (jcaAnalysis.tacticalTone === 'fortress') {
        this._noticeEl.className = 'jca-notice is-fortress';
      } else {
        this._noticeEl.className = 'jca-notice';
      }
      this._noticeEl.textContent = jcaAnalysis.tacticalLegend;
      return;
    }

    const hasWarning = Boolean(jcaAnalysis.inActiveCheck || jcaAnalysis.counts?.hanging > 0);
    const hasThreat = Boolean(
      (jcaAnalysis.newThreats && jcaAnalysis.newThreats.length > 0)
      || jcaAnalysis.counts?.checks > 0
      || jcaAnalysis.counts?.captures > 0
    );

    if (jcaAnalysis.ideaSummary) {
      this._noticeEl.style.display = '';
      this._noticeEl.className = hasWarning ? 'jca-notice is-warning' : 'jca-notice is-threat';
      this._noticeEl.textContent = jcaAnalysis.ideaSummary;
    } else if (jcaAnalysis.inActiveCheck) {
      this._noticeEl.style.display = '';
      this._noticeEl.className = 'jca-notice is-warning';
      this._noticeEl.textContent = 'El rey se encuentra en jaque por la última jugada del rival.';
    } else if (hasThreat) {
      this._noticeEl.style.display = '';
      this._noticeEl.className = 'jca-notice is-threat';
      this._noticeEl.textContent = 'Existen amenazas previas activas en la posición; la última jugada no añade una amenaza nueva.';
    } else {
      this._noticeEl.style.display = '';
      this._noticeEl.className = 'jca-notice';
      this._noticeEl.textContent = 'Sin amenaza táctica inmediata';
    }
  }

  _applyStockfishLines(
    positionState,
    rawLines,
    jcaAnalysis = null,
    prevMatch = null,
    prevChecked = true,
    fromCache = false
  ) {
    const fen = positionState.fen;
    const topLines = buildStockfishTopLines({
      fen,
      rawLines,
      maxPlies: this.stockfishOptions.maxPlies,
      notationLang: this.getNotationLang(),
      ChessCtor: this.ChessCtor
    });
    const sfShapes = buildStockfishShapes(topLines, {
      brush: this.stockfishOptions.brush,
      strokeWidth: this.stockfishOptions.strokeWidth,
      showRankBadges: this.stockfishOptions.showRankBadges
    });
    const jcaShapes = jcaAnalysis && jcaAnalysis.active ? (jcaAnalysis.shapes || []) : [];
    const combinedShapes = [...jcaShapes, ...sfShapes];
    const matchBadges = prevMatch && prevMatch.to
      ? [{
          sq: prevMatch.to,
          text: `#${prevMatch.rank}`,
          brush: 'blue',
          highlight: true,
          title: `Coincide con la opción #${prevMatch.rank} de Stockfish`
        }]
      : [];
    const bestLine = topLines[0] || null;
    const maxDepth = topLines.reduce((acc, item) => Math.max(acc, item.depth || 0), 0);

    const matchLegend = buildMatchLegendInfo({
      fen,
      lastMoveSan: positionState.hasLastMove ? positionState.lastMoveSan : null,
      bestLine,
      prevMatch,
      prevChecked,
      notationLang: this.getNotationLang()
    });

    this.lastAnalysis = {
      mode: JCA_MODES.STOCKFISH,
      active: true,
      jca: jcaAnalysis,
      matchedLastMove: prevMatch,
      matchLegend,
      topLines,
      shapes: combinedShapes,
      badges: matchBadges,
      depth: maxDepth,
      fromCache
    };

    if (this.boardCtrl) {
      if (combinedShapes.length && typeof this.boardCtrl.setAnalysisShapes === 'function') {
        this.boardCtrl.setAnalysisShapes(combinedShapes);
      } else if (typeof this.boardCtrl.clearAnalysisShapes === 'function') {
        this.boardCtrl.clearAnalysisShapes();
      }
      if (typeof this.boardCtrl.setAnalysisBadges === 'function') {
        this.boardCtrl.setAnalysisBadges(matchBadges);
      }
    }

    if (this._summaryEl) {
      const parts = [];
      if (bestLine) {
        parts.push(`${bestLine.scoreText} (${bestLine.scoreSymbol})`);
      } else {
        parts.push('ON');
      }
      if (maxDepth > 0) parts.push(`p.${maxDepth}`);
      this._summaryEl.textContent = parts.join(' · ');
      this._summaryEl.className = 'jca-summary is-engine';
      this._summaryEl.title = bestLine ? bestLine.scoreLabel : '';
    }

    this._renderEvalBarUI(bestLine, false);
    this._renderSfHeaderUI(positionState);
    this._renderMatchBadgeUI(matchLegend);
    this._renderStockfishLinesUI(topLines, false);

    this._renderJcaNoticeUI(jcaAnalysis, {
      fallbackEmptyText: !topLines.length ? 'No hay jugadas legales disponibles en esta posición.' : ''
    });
  }

  async _resolvePrevMoveMatch(positionState, requestSeq) {
    const prevFen = positionState?.prevFen;
    const lastMove = positionState?.lastMove;
    if (!prevFen || !Array.isArray(lastMove) || lastMove.length !== 2) return null;

    let prevRawLines = this._sfCache.get(prevFen) || null;
    if (!prevRawLines) {
      if (!this._engine) {
        this._engine = this.engineFactory();
      }
      const prevRes = await this._engine.requestMultiPvAnalysis({
        fen: prevFen,
        multiPv: this.stockfishOptions.multiPv,
        depth: this.stockfishOptions.depth,
        movetimeMs: Math.min(400, this.stockfishOptions.movetimeMs),
        skillLevel: this.stockfishOptions.skillLevel
      });
      if (requestSeq !== this._sfRequestSeq || this.mode !== JCA_MODES.STOCKFISH || prevRes.cancelled) {
        return null;
      }
      prevRawLines = Array.isArray(prevRes.lines) ? prevRes.lines : [];
      if (prevRawLines.length) {
        this._cacheSet(prevFen, prevRawLines);
      }
    }

    return findMatchingStockfishMove({
      prevFen,
      prevRawLines,
      lastMove,
      notationLang: this.getNotationLang(),
      ChessCtor: this.ChessCtor
    });
  }

  _runCombinedJcaAndStockfish(positionState) {
    const fen = positionState.fen;
    const hasLastMove = Boolean(positionState.hasLastMove);
    const prevFen = positionState.prevFen || null;
    this._cancelStockfishPending();
    const requestSeq = this._sfRequestSeq;

    // 1. Calcular y dibujar inmediatamente los círculos JCA v2 (0 ms, sin flechas JCA)
    const jcaAnalysis = analyzeTacticalPosition({
      fen,
      prevFen,
      lastMove: hasLastMove ? positionState.lastMove : null,
      lastMoveSan: positionState.lastMoveSan || null,
      notationLang: this.getNotationLang(),
      ChessCtor: this.ChessCtor
    });

    const jcaShapes = jcaAnalysis && jcaAnalysis.active ? (jcaAnalysis.shapes || []) : [];

    const hasPrevCache = hasLastMove && Boolean(prevFen) && this._sfCache.has(prevFen);
    const cachedPrevMatch = hasPrevCache
      ? findMatchingStockfishMove({
          prevFen,
          prevRawLines: this._sfCache.get(prevFen),
          lastMove: positionState.lastMove,
          notationLang: this.getNotationLang(),
          ChessCtor: this.ChessCtor
        })
      : null;

    const probe = new this.ChessCtor();
    if (!probe.load(fen) || probe.game_over()) {
      this._applyStockfishLines(positionState, [], jcaAnalysis, cachedPrevMatch, !hasLastMove || hasPrevCache, true);
      return;
    }

    const hasCurCache = this._sfCache.has(fen);
    const needsPrevEval = hasLastMove && Boolean(prevFen) && !hasPrevCache;

    if (hasCurCache && !needsPrevEval) {
      this._applyStockfishLines(positionState, this._sfCache.get(fen), jcaAnalysis, cachedPrevMatch, true, true);
      return;
    }

    if (hasCurCache) {
      this._applyStockfishLines(positionState, this._sfCache.get(fen), jcaAnalysis, null, false, true);
    } else {
      const prelimBadges = cachedPrevMatch?.to
        ? [{
            sq: cachedPrevMatch.to,
            text: `#${cachedPrevMatch.rank}`,
            brush: 'blue',
            highlight: true,
            title: `Coincide con la opción #${cachedPrevMatch.rank} de Stockfish`
          }]
        : [];
      if (this.boardCtrl) {
        if (jcaShapes.length && typeof this.boardCtrl.setAnalysisShapes === 'function') {
          this.boardCtrl.setAnalysisShapes(jcaShapes);
        } else if (typeof this.boardCtrl.clearAnalysisShapes === 'function') {
          this.boardCtrl.clearAnalysisShapes();
        }
        if (typeof this.boardCtrl.setAnalysisBadges === 'function') {
          this.boardCtrl.setAnalysisBadges(prelimBadges);
        }
      }
      this._renderEvalBarUI(null, true);
      this._renderSfHeaderUI(positionState);
      this._renderMatchBadgeUI(
        hasLastMove
          ? buildMatchLegendInfo({
              fen,
              lastMoveSan: positionState.lastMoveSan,
              bestLine: null,
              prevMatch: cachedPrevMatch,
              prevChecked: hasPrevCache,
              notationLang: this.getNotationLang()
            })
          : null
      );
      if (this._summaryEl) {
        this._summaryEl.textContent = 'Calculando...';
        this._summaryEl.className = 'jca-summary is-muted';
      }
      this._renderJcaNoticeUI(jcaAnalysis);
      this._renderStockfishLinesUI([], true);
    }

    const delay = Math.max(0, Number(this.stockfishOptions.debounceMs) || 250);
    this._sfDebounceTimer = setTimeout(async () => {
      this._sfDebounceTimer = null;
      if (requestSeq !== this._sfRequestSeq || this.mode !== JCA_MODES.STOCKFISH) return;

      try {
        if (!this._engine) {
          this._engine = this.engineFactory();
        }

        let rawLines = hasCurCache ? this._sfCache.get(fen) : null;
        if (!rawLines) {
          const res = await this._engine.requestMultiPvAnalysis({
            fen,
            multiPv: this.stockfishOptions.multiPv,
            depth: this.stockfishOptions.depth,
            movetimeMs: this.stockfishOptions.movetimeMs,
            skillLevel: this.stockfishOptions.skillLevel
          });

          if (requestSeq !== this._sfRequestSeq || this.mode !== JCA_MODES.STOCKFISH || res.cancelled) {
            return;
          }

          rawLines = Array.isArray(res.lines) ? res.lines : [];
          if (rawLines.length) {
            this._cacheSet(fen, rawLines);
          }
          this._applyStockfishLines(
            positionState,
            rawLines,
            jcaAnalysis,
            cachedPrevMatch,
            !needsPrevEval,
            false
          );
        }

        if (needsPrevEval) {
          const resolvedMatch = await this._resolvePrevMoveMatch(positionState, requestSeq);
          if (requestSeq !== this._sfRequestSeq || this.mode !== JCA_MODES.STOCKFISH) return;
          this._applyStockfishLines(positionState, rawLines, jcaAnalysis, resolvedMatch, true, hasCurCache);
        }
      } catch (err) {
        if (requestSeq !== this._sfRequestSeq || this.mode !== JCA_MODES.STOCKFISH) return;
        this._renderEvalBarUI(null, false);
        this._renderStockfishLinesUI([], false);
        if (this._summaryEl) {
          this._summaryEl.textContent = 'Motor no disponible';
          this._summaryEl.className = 'jca-summary is-muted';
        }
        if (this._noticeEl) {
          this._noticeEl.style.display = '';
          this._noticeEl.className = 'jca-notice';
          this._noticeEl.textContent = err?.message || 'No se pudo completar el análisis con Stockfish.';
        }
      }
    }, delay);
  }

  setBoardController(boardCtrl) {
    const nextCtrl = boardCtrl || null;
    if (this.boardCtrl === nextCtrl) return;
    this.boardCtrl = nextCtrl;
    this.recompute();
  }

  isEnabled() {
    return this.mode !== JCA_MODES.NONE;
  }

  setEnabled(enabled) {
    this.setMode(enabled ? JCA_MODES.STOCKFISH : JCA_MODES.NONE);
  }

  getMode() {
    return this.mode;
  }

  setMode(nextMode) {
    const allowed = new Set([JCA_MODES.NONE, JCA_MODES.RIVAL]);
    if (this.enableStockfish) allowed.add(JCA_MODES.STOCKFISH);
    const valid = allowed.has(nextMode) ? nextMode : JCA_MODES.NONE;

    if (this.mode === JCA_MODES.STOCKFISH && valid !== JCA_MODES.STOCKFISH) {
      this._cancelStockfishPending();
    }

    this.mode = valid;
    this._syncToggleUI();
    if (this.mode !== JCA_MODES.NONE) {
      if (this.onModeChange) {
        this.onModeChange(this.mode, this.lastAnalysis);
      }
      this.recompute();
    } else {
      this.recompute();
      if (this.onModeChange) {
        this.onModeChange(this.mode, this.lastAnalysis);
      }
    }
  }

  updatePosition(positionState) {
    const prevOrientation = this.position?.orientation;
    const prevFen = this.position?.fen;
    this.position = positionState && positionState.fen
      ? {
          fen: positionState.fen,
          hasLastMove: Boolean(positionState.hasLastMove),
          lastMove: Array.isArray(positionState.lastMove) ? [...positionState.lastMove] : null,
          lastMoveSan: positionState.lastMoveSan || null,
          prevFen: positionState.prevFen || null,
          orientation: positionState.orientation === 'black' ? 'black' : 'white'
        }
      : null;

    // Si solo cambió la orientación del tablero (flip), actualizar la barra sin relanzar Stockfish
    if (
      this.position
      && prevFen === this.position.fen
      && prevOrientation !== this.position.orientation
      && this.mode === JCA_MODES.STOCKFISH
      && this.lastAnalysis?.topLines
    ) {
      this._renderEvalBarUI(this.lastAnalysis.topLines[0] || null, false);
      return;
    }

    this.recompute();
  }

  recompute() {
    const hasPos = Boolean(this.position && this.position.fen);
    const hasLastMove = Boolean(this.position && this.position.hasLastMove);

    this._syncToggleUI();

    if (!hasPos || this.mode === JCA_MODES.NONE) {
      this._cancelStockfishPending();
      this.lastAnalysis = null;
      if (this.boardCtrl) {
        if (typeof this.boardCtrl.clearAnalysisShapes === 'function') {
          this.boardCtrl.clearAnalysisShapes();
        }
        if (typeof this.boardCtrl.clearAnalysisBadges === 'function') {
          this.boardCtrl.clearAnalysisBadges();
        }
      }
      this._renderEvalBarUI(null, false);
      this._renderSfHeaderUI(null);
      this._renderMatchBadgeUI(null);
      this._renderStockfishLinesUI([], false);
      this._updateFeedbackUI(null);
      return null;
    }

    if (this.mode === JCA_MODES.STOCKFISH) {
      this._runCombinedJcaAndStockfish(this.position);
      return null;
    }

    // Modo JCA interno (conservado para compatibilidad programática futura)
    this._cancelStockfishPending();
    if (this.boardCtrl && typeof this.boardCtrl.clearAnalysisBadges === 'function') {
      this.boardCtrl.clearAnalysisBadges();
    }
    this._renderEvalBarUI(null, false);
    this._renderSfHeaderUI(null);
    this._renderMatchBadgeUI(null);
    this._renderStockfishLinesUI([], false);

    const analysis = analyzeJcaPosition({
      fen: this.position.fen,
      mode: this.mode,
      hasLastMove,
      lastMove: this.position.lastMove,
      prevFen: this.position.prevFen,
      ChessCtor: this.ChessCtor
    });
    this.lastAnalysis = analysis;

    if (this.boardCtrl) {
      if (analysis.active && analysis.shapes.length) {
        if (typeof this.boardCtrl.setAnalysisShapes === 'function') {
          this.boardCtrl.setAnalysisShapes(analysis.shapes);
        }
      } else if (typeof this.boardCtrl.clearAnalysisShapes === 'function') {
        this.boardCtrl.clearAnalysisShapes();
      }
    }

    this._updateFeedbackUI(analysis);
    return analysis;
  }

  _updateFeedbackUI(analysis) {
    if (!this._summaryEl || !this._noticeEl) return;

    if (!analysis || this.mode === JCA_MODES.NONE) {
      this._summaryEl.textContent = 'OFF';
      this._summaryEl.className = 'jca-summary';
      this._summaryEl.title = '';
      this._noticeEl.style.display = 'none';
      this._noticeEl.className = 'jca-notice';
      this._noticeEl.textContent = '';
      return;
    }

    if (analysis.unavailable) {
      this._summaryEl.textContent = 'Sin jugada previa';
      this._summaryEl.className = 'jca-summary is-muted';
      this._noticeEl.style.display = '';
      this._noticeEl.className = 'jca-notice';
      this._noticeEl.textContent = analysis.reason || 'Sin jugada previa del rival en esta posición.';
      return;
    }

    const sideName = JCA_COLOR_LABELS[analysis.analyzedColor] || '';
    const checkCount = analysis.counts.checks;
    const capCount = analysis.counts.captures;
    const hangCount = analysis.counts.hanging;

    const parts = [];
    if (sideName) parts.push(sideName);
    parts.push(`Jaques: ${checkCount}`);
    parts.push(`Capturas: ${capCount}`);
    if (hangCount > 0) parts.push(`Colgando: ${hangCount}`);

    this._summaryEl.textContent = parts.join(' · ');
    this._summaryEl.className = hangCount > 0 ? 'jca-summary is-warning' : 'jca-summary is-active';

    this._renderJcaNoticeUI(analysis);
  }

  reset(opts = {}) {
    const prevMode = this.mode;
    if (opts && opts.terminateEngine) {
      this.terminateEngine();
    } else {
      this._cancelStockfishPending();
    }
    this.mode = JCA_MODES.NONE;
    this.lastAnalysis = null;
    if (this.boardCtrl) {
      if (typeof this.boardCtrl.clearAnalysisShapes === 'function') {
        this.boardCtrl.clearAnalysisShapes();
      }
      if (typeof this.boardCtrl.clearAnalysisBadges === 'function') {
        this.boardCtrl.clearAnalysisBadges();
      }
    }
    this._renderEvalBarUI(null, false);
    this._renderSfHeaderUI(null);
    this._renderMatchBadgeUI(null);
    this._renderStockfishLinesUI([], false);
    this._syncToggleUI();
    this._updateFeedbackUI(null);
    if (this.onModeChange && prevMode !== JCA_MODES.NONE) {
      this.onModeChange(this.mode, null);
    }
  }

  destroy() {
    this.reset({ terminateEngine: true });
    this._sfCache.clear();
    this.boardCtrl = null;
    this.position = null;
    if (this._evalBarEl && this._evalBarEl.parentNode) {
      this._evalBarEl.parentNode.removeChild(this._evalBarEl);
    }
    if (this.evalBarBoardOuterEl) {
      this.evalBarBoardOuterEl.classList.remove('is-eval-active');
    }
    if (this.rootEl && this.rootEl.parentNode) {
      this.rootEl.parentNode.removeChild(this.rootEl);
    }
    this.rootEl = null;
    this._toggleBtnEl = null;
    this._toggleStateEl = null;
    this._summaryEl = null;
    this._sfHeaderEl = null;
    this._sfMatchEl = null;
    this._sfLinesEl = null;
    this._noticeEl = null;
    this._evalBarEl = null;
    this._evalWhiteFillEl = null;
    this._evalTopValEl = null;
    this._evalBottomValEl = null;
  }
}

export {
  JCA_MODES,
  JCA_COLOR_LABELS,
  PIECE_VALUES,
  STOCKFISH_TOP3_DEFAULTS,
  getDirectAttackersToSquare,
  isSquareAttacked,
  findKingSquare,
  flipFenTurn,
  isPieceActiveForUndefended,
  detectPins,
  evaluateSquareExchange,
  detectHangingPieces,
  detectNewThreatsFromPrevPosition,
  analyzeJcaPosition,
  analyzeTacticalPosition,
  buildJcaShapes,
  buildTacticalJcaShapes,
  formatEngineScore,
  classifyEngineScore,
  formatLastMoveLabel,
  buildMatchLegendInfo,
  formatPvLineToSan,
  buildStockfishTopLines,
  buildStockfishShapes,
  findMatchingStockfishMove,
  JcaBoardController
};
