// shared/js/game_viewer.js — Clase base desacoplada para tablero, memoria de jugadas, controles y visor PGN (v1.0.0)
// Diseñada como núcleo reutilizable para entrenadores de aperturas, finales, táctica o visores de partidas.
// Sin dependencias de OPENING_DATA ni localStorage.
'use strict';

import { chessAt } from './chess_utils.js';
import { createVisualBoard } from './board.js';
import {
  pgnNodeShapes,
  pgnLastMoveBrush,
  pgnLastMoveBadge,
  renderPgn
} from './pgn.js';

class ChessGameViewer {
  constructor(options = {}) {
    this.boardContainer = options.boardContainer || options.boardContainerId || null;
    this.pgnContainer = options.pgnContainer || options.pgnContainerId || null;
    this.ChessCtor = options.ChessCtor || globalThis.Chess;
    this.locked = options.locked !== false;
    this.orientation = options.flipped ? 'black' : 'white';
    this.getNotationLang = typeof options.getNotationLang === 'function'
      ? options.getNotationLang
      : () => (options.notationLang || 'es');
    this.getPieceImageUrl = typeof options.getPieceImageUrl === 'function'
      ? options.getPieceImageUrl
      : undefined;
    this.isDrawingEnabled = typeof options.isDrawingEnabled === 'function'
      ? options.isDrawingEnabled
      : undefined;
    this.piecesBasePath = options.piecesBasePath;
    this.pieceSet = options.pieceSet;
    this.onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : null;
    this.suppressPgnBoardAnnotations = Boolean(options.suppressPgnBoardAnnotations);

    // Memoria interna de la línea activa
    this.moves = [];
    this.nodes = [];
    this.moveIdx = 0;
    this.subvar = null;
    this.mainChess = new this.ChessCtor();
    this.displayChess = this.mainChess;
    this.boardCtrl = null;
  }

  loadLine({ moves = [], nodes = [], flipped = null } = {}) {
    this.moves = Array.isArray(moves) ? [...moves] : [];
    this.nodes = Array.isArray(nodes) ? nodes : [];
    this.moveIdx = 0;
    this.subvar = null;
    this.mainChess = new this.ChessCtor();
    this.displayChess = this.mainChess;
    if (typeof flipped === 'boolean') {
      this.orientation = flipped ? 'black' : 'white';
    }
    this._ensureBoard(this.displayChess);
    this.refresh();
    return this.getState();
  }

  _ensureBoard(chessInstance, extras = {}) {
    if (!this.boardContainer) return;
    if (!this.boardCtrl) {
      this.boardCtrl = createVisualBoard(this.boardContainer, chessInstance, {
        flipped: this.orientation === 'black',
        locked: this.locked,
        lastMove: extras.lastMove,
        lastMoveBrush: extras.lastMoveBrush || 'default',
        lastMoveBadge: extras.lastMoveBadge || '',
        shapes: extras.shapes || [],
        getPieceImageUrl: this.getPieceImageUrl,
        isDrawingEnabled: this.isDrawingEnabled,
        piecesBasePath: this.piecesBasePath,
        pieceSet: this.pieceSet
      });
    } else {
      if (this.boardCtrl.getFlipped() !== (this.orientation === 'black')) {
        this.boardCtrl.setOrientation(this.orientation);
      }
      this.boardCtrl.setPosition(chessInstance, {
        lastMove: extras.lastMove ?? null,
        lastMoveBrush: extras.lastMoveBrush || 'default',
        lastMoveBadge: extras.lastMoveBadge || '',
        shapes: extras.shapes || [],
        clearUserShapes: extras.clearUserShapes !== false
      });
    }
  }

  _resolveCurrentDisplayAndExtras() {
    if (!this.mainChess) this.mainChess = new this.ChessCtor();

    let displayChess = this.mainChess;
    let extraShapes = [];
    let lmBrush = 'default';
    let lmBadge = '';

    if (
      this.subvar &&
      this.nodes[this.subvar.branchAt]?.subvariations?.[this.subvar.subIdx]
    ) {
      const sv = this.nodes[this.subvar.branchAt].subvariations[this.subvar.subIdx];
      displayChess = chessAt(this.moves, this.subvar.branchAt, this.ChessCtor);
      for (let k = 0; k <= this.subvar.subMoveIdx && k < sv.moves.length; k++) {
        if (!displayChess.move(sv.moves[k], { sloppy: true })) break;
      }
      if (!this.suppressPgnBoardAnnotations) {
        extraShapes = pgnNodeShapes(sv.nodes || [], this.subvar.subMoveIdx);
        lmBrush = pgnLastMoveBrush(sv.nodes || [], this.subvar.subMoveIdx);
        lmBadge = pgnLastMoveBadge(sv.nodes || [], this.subvar.subMoveIdx);
      }
    } else {
      this.subvar = null;
      if (!this.suppressPgnBoardAnnotations) {
        extraShapes = pgnNodeShapes(this.nodes, this.moveIdx - 1);
        lmBrush = pgnLastMoveBrush(this.nodes, this.moveIdx - 1);
        lmBadge = pgnLastMoveBadge(this.nodes, this.moveIdx - 1);
      }
    }

    return { displayChess, extraShapes, lmBrush, lmBadge };
  }

  _syncMainChessToMoveIdx() {
    if (!this.mainChess) this.mainChess = new this.ChessCtor();
    const curLen = this.mainChess.history().length;
    if (curLen > this.moveIdx) {
      while (this.mainChess.history().length > this.moveIdx) {
        if (!this.mainChess.undo()) break;
      }
    } else if (curLen < this.moveIdx) {
      for (let i = curLen; i < this.moveIdx; i++) {
        if (!this.mainChess.move(this.moves[i], { sloppy: true })) break;
      }
    }
  }

  refresh() {
    const {
      displayChess,
      extraShapes,
      lmBrush,
      lmBadge
    } = this._resolveCurrentDisplayAndExtras();

    this.displayChess = displayChess;
    const hist = displayChess.history({ verbose: true });
    const lastMv = hist[hist.length - 1];

    this._ensureBoard(displayChess, {
      lastMove: lastMv ? [lastMv.from, lastMv.to] : null,
      lastMoveBrush: lmBrush,
      lastMoveBadge: lmBadge,
      shapes: extraShapes,
      clearUserShapes: true
    });

    if (this.pgnContainer) {
      renderPgn(
        this.pgnContainer,
        this.moves,
        this.moveIdx - 1,
        (idx) => this.goToMove(idx + 1),
        this.nodes,
        this.subvar,
        (branchAt, subIdx, subMoveIdx) => this.goToSubvariation(branchAt, subIdx, subMoveIdx),
        this.getNotationLang()
      );
    }

    if (this.onStateChange) {
      this.onStateChange(this.getState());
    }
  }

  setSuppressPgnBoardAnnotations(suppress) {
    const next = Boolean(suppress);
    if (this.suppressPgnBoardAnnotations === next) return next;
    this.suppressPgnBoardAnnotations = next;
    if (!this.boardCtrl) return next;

    const {
      displayChess,
      extraShapes,
      lmBrush,
      lmBadge
    } = this._resolveCurrentDisplayAndExtras();
    this.displayChess = displayChess;
    const hist = displayChess.history({ verbose: true });
    const lastMv = hist[hist.length - 1];

    this._ensureBoard(displayChess, {
      lastMove: lastMv ? [lastMv.from, lastMv.to] : null,
      lastMoveBrush: lmBrush,
      lastMoveBadge: lmBadge,
      shapes: extraShapes,
      clearUserShapes: false
    });
    return next;
  }

  getSuppressPgnBoardAnnotations() {
    return this.suppressPgnBoardAnnotations;
  }

  goToMove(targetPly) {
    this.subvar = null;
    const clamped = Math.max(0, Math.min(this.moves.length, Number(targetPly) || 0));
    this.moveIdx = clamped;
    this._syncMainChessToMoveIdx();
    this.refresh();
    return this.getState();
  }

  step(dir) {
    this.subvar = null;
    const nextIdx = Math.max(0, Math.min(this.moves.length, this.moveIdx + dir));
    if (nextIdx === this.moveIdx) return this.getState();
    if (dir === 1 && this.mainChess && this.mainChess.history().length === this.moveIdx) {
      if (this.mainChess.move(this.moves[this.moveIdx], { sloppy: true })) this.moveIdx++;
    } else if (dir === -1 && this.mainChess && this.mainChess.history().length === this.moveIdx) {
      this.mainChess.undo();
      this.moveIdx--;
    } else {
      this.moveIdx = nextIdx;
      this._syncMainChessToMoveIdx();
    }
    this.refresh();
    return this.getState();
  }

  goToStart() {
    return this.goToMove(0);
  }

  goToEnd() {
    return this.goToMove(this.moves.length);
  }

  goToSubvariation(branchAt, subIdx, subMoveIdx) {
    this.subvar = { branchAt, subIdx, subMoveIdx };
    this.refresh();
    return this.getState();
  }

  flip() {
    this.orientation = this.orientation === 'white' ? 'black' : 'white';
    if (this.boardCtrl) this.boardCtrl.setOrientation(this.orientation);
    if (this.onStateChange) this.onStateChange(this.getState());
    return this.orientation;
  }

  setOrientation(side) {
    this.orientation = side === 'black' ? 'black' : 'white';
    if (this.boardCtrl) this.boardCtrl.setOrientation(this.orientation);
    return this.orientation;
  }

  getOrientation() {
    return this.orientation;
  }

  getBoardController() {
    return this.boardCtrl;
  }

  syncBoard() {
    if (this.boardCtrl) this.boardCtrl.sync();
  }

  clearUserShapes() {
    if (this.boardCtrl) this.boardCtrl.clearUserShapes();
  }

  bindControls({ startBtn, prevBtn, nextBtn, endBtn, flipBtn } = {}) {
    const resolveEl = ref => (typeof ref === 'string' ? document.getElementById(ref) : ref);
    const bind = (ref, handler) => {
      const el = resolveEl(ref);
      if (el) el.addEventListener('click', handler);
    };
    bind(startBtn, () => this.goToStart());
    bind(prevBtn, () => this.step(-1));
    bind(nextBtn, () => this.step(1));
    bind(endBtn, () => this.goToEnd());
    bind(flipBtn, () => this.flip());
  }

  _resolvePrevFen() {
    if (!this.displayChess) return null;
    const hist = this.displayChess.history({ verbose: true });
    if (!hist.length) return null;
    if (
      this.subvar &&
      this.nodes[this.subvar.branchAt]?.subvariations?.[this.subvar.subIdx]
    ) {
      const sv = this.nodes[this.subvar.branchAt].subvariations[this.subvar.subIdx];
      const prevChess = chessAt(this.moves, this.subvar.branchAt, this.ChessCtor);
      for (let k = 0; k < this.subvar.subMoveIdx && k < sv.moves.length; k++) {
        if (!prevChess.move(sv.moves[k], { sloppy: true })) break;
      }
      return prevChess.fen();
    }
    if (this.moveIdx <= 1) {
      return new this.ChessCtor().fen();
    }
    const prevNodeFen = this.nodes[this.moveIdx - 2]?.fen;
    if (prevNodeFen) return prevNodeFen;
    return chessAt(this.moves, this.moveIdx - 1, this.ChessCtor).fen();
  }

  getState() {
    const hist = this.displayChess ? this.displayChess.history({ verbose: true }) : [];
    const lastMv = hist[hist.length - 1] || null;
    return {
      moveIdx: this.moveIdx,
      totalMoves: this.moves.length,
      subvar: this.subvar ? { ...this.subvar } : null,
      fen: this.displayChess ? this.displayChess.fen() : '',
      prevFen: lastMv ? this._resolvePrevFen() : null,
      hasLastMove: Boolean(lastMv),
      orientation: this.orientation,
      lastMove: lastMv ? [lastMv.from, lastMv.to] : null,
      lastMoveSan: lastMv ? lastMv.san : null
    };
  }

  destroy() {
    if (this.boardCtrl) {
      this.boardCtrl.destroy();
      this.boardCtrl = null;
    }
    this.moves = [];
    this.nodes = [];
    this.moveIdx = 0;
    this.subvar = null;
  }
}

export { ChessGameViewer };
