// shared/js/stockfish_session.js — Controlador desacoplado de entrenamiento contra Stockfish (v1.0.0)
// Módulo del núcleo reutilizable: sin dependencias de storage.js, localStorage ni OPENING_DATA.
// Las sesiones son 100% temporales en memoria (no alteran estadísticas ni generan archivos PGN).
'use strict';

import {
  STOCKFISH_DIFFICULTY_LEVELS,
  STOCKFISH_TIME_CONTROLS,
  STOCKFISH_CONFIG,
  STOCKFISH_STATUS_LABELS
} from './config.js';
import { chessAt, formatSan, parseUciMove, moveToUci } from './chess_utils.js';
import { createVisualBoard } from './board.js';
import { renderPgn } from './pgn.js';
import { ChessClock } from './chess_clock.js';
import { StockfishEngine } from './stockfish_engine.js';

function describeGameOver(chess) {
  if (!chess || !chess.game_over()) return '';
  if (chess.in_checkmate()) {
    const winner = chess.turn() === 'w' ? 'Negras' : 'Blancas';
    return `Jaque mate — ganan las ${winner}.`;
  }
  if (chess.in_stalemate()) return 'Tablas por ahogado.';
  if (chess.in_threefold_repetition()) return 'Tablas por triple repetición.';
  if (chess.in_draw()) return 'Tablas (regla de 50 jugadas o material insuficiente).';
  return 'Partida finalizada.';
}

function formatPlyLabel(moves, ply, notationLang = 'es') {
  if (!ply || ply <= 0) return 'Posición inicial (antes de 1.)';
  const moveIdx = ply - 1;
  const moveNum = Math.floor(moveIdx / 2) + 1;
  const san = formatSan(moves[moveIdx] || '', notationLang);
  return moveIdx % 2 === 0
    ? `Tras ${moveNum}. ${san}`
    : `Tras ${moveNum}... ${san}`;
}

class StockfishTrainerSession {
  constructor(options = {}) {
    this.setupBoardContainer = options.setupBoardContainer || options.setupBoardContainerId || null;
    this.setupPgnContainer = options.setupPgnContainer || options.setupPgnContainerId || null;
    this.playBoardContainer = options.playBoardContainer || options.playBoardContainerId || null;
    this.historyContainer = options.historyContainer || options.historyContainerId || null;

    this.ChessCtor = options.ChessCtor || globalThis.Chess;
    this.getNotationLang = typeof options.getNotationLang === 'function'
      ? options.getNotationLang
      : () => (options.notationLang || 'es');
    this.getPieceImageUrl = typeof options.getPieceImageUrl === 'function'
      ? options.getPieceImageUrl
      : undefined;
    this.isDrawingEnabled = typeof options.isDrawingEnabled === 'function'
      ? options.isDrawingEnabled
      : undefined;
    this.onStatusChange = typeof options.onStatusChange === 'function' ? options.onStatusChange : null;
    this.onPositionChange = typeof options.onPositionChange === 'function' ? options.onPositionChange : null;
    this.onSetupChange = typeof options.onSetupChange === 'function' ? options.onSetupChange : null;
    this.onClockChange = typeof options.onClockChange === 'function' ? options.onClockChange : null;
    this.onError = typeof options.onError === 'function' ? options.onError : null;

    this.engine = options.engine || new StockfishEngine({
      workerPath: options.workerPath || STOCKFISH_CONFIG.workerPath,
      skillLevel: options.skillLevel ?? STOCKFISH_CONFIG.skillLevel,
      movetimeMs: options.movetimeMs ?? STOCKFISH_CONFIG.movetimeMs,
      onError: (err) => this._handleEngineError(err)
    });

    this.clock = options.clock || new ChessClock({
      onTick: (snapshot) => this._emitClockChange(snapshot),
      onFlag: (side) => this._handleClockFlag(side)
    });

    this.variant = null;
    this.defaultColor = 'white';
    this.userColor = 'white';
    this.startMode = 'random'; // 'random' | 'specific'
    this.difficultyKey = STOCKFISH_CONFIG.defaultDifficulty || 'intermediate';
    this.timeControlKey = STOCKFISH_CONFIG.defaultTimeControl || 'none';
    this.selectedPly = 0;
    this.validPlies = [0];

    this.phase = 'idle'; // 'idle' | 'setup' | 'playing' | 'finished'
    this.turnStatus = 'finished'; // 'userTurn' | 'thinking' | 'engineTurn' | 'finished'
    this.statusDetail = '';

    // Memoria temporal de la partida en curso (se borra al finalizar o reiniciar)
    this.initialPly = 0;
    this.initialFen = '';
    this.chess = null;
    this.lastMove = null;
    this.prevFen = null;
    this._lastKnownFen = '';
    this.uciMoves = [];
    this.sanMoves = [];
    this.previewBoardCtrl = null;
    this.playBoardCtrl = null;
    this._sessionToken = 0;
  }

  _computeValidPlies(moves) {
    const list = Array.isArray(moves) ? moves : [];
    const valid = [];
    const c = new this.ChessCtor();
    if (!c.game_over()) valid.push(0);
    for (let i = 0; i < list.length; i++) {
      if (!c.move(list[i], { sloppy: true })) break;
      if (!c.game_over()) valid.push(i + 1);
    }
    return valid.length ? valid : [0];
  }

  _pickRandomPly() {
    const preferred = this.validPlies.filter(ply => ply >= 2);
    const pool = preferred.length ? preferred : this.validPlies;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  _getDifficultySpec() {
    return STOCKFISH_DIFFICULTY_LEVELS[this.difficultyKey] || STOCKFISH_DIFFICULTY_LEVELS.intermediate;
  }

  _getTimeControlSpec() {
    return STOCKFISH_TIME_CONTROLS[this.timeControlKey] || STOCKFISH_TIME_CONTROLS.none;
  }

  _emitClockChange(snapshot) {
    if (this.onClockChange) {
      this.onClockChange({
        ...snapshot,
        userColor: this.userColor,
        timeControlKey: this.timeControlKey,
        timeControlLabel: this._getTimeControlSpec().shortLabel
      });
    }
  }

  _handleClockFlag(flaggedSide) {
    if (this.phase !== 'playing') return;
    this._sessionToken++;
    const winner = flaggedSide === 'white' ? 'Negras' : 'Blancas';
    this._concludeGame(`Tiempo agotado — ganan las ${winner}.`);
  }

  _emitSetupChange() {
    if (!this.onSetupChange || !this.variant) return;
    const previewChess = chessAt(this.variant.moves, this.selectedPly, this.ChessCtor);
    const diffSpec = this._getDifficultySpec();
    const tcSpec = this._getTimeControlSpec();
    this.onSetupChange({
      variant: this.variant,
      defaultColor: this.defaultColor,
      userColor: this.userColor,
      startMode: this.startMode,
      difficultyKey: this.difficultyKey,
      difficultyLabel: diffSpec.label,
      timeControlKey: this.timeControlKey,
      timeControlLabel: tcSpec.label,
      selectedPly: this.selectedPly,
      selectedPlyLabel: formatPlyLabel(this.variant.moves, this.selectedPly, this.getNotationLang()),
      turnToMove: previewChess.turn() === 'w' ? 'white' : 'black',
      fen: previewChess.fen()
    });
  }

  _emitPositionChange() {
    if (this.onPositionChange) {
      this.onPositionChange(this.getPositionState());
    }
  }

  getPlayBoardController() {
    return this.playBoardCtrl;
  }

  getPositionState() {
    return {
      phase: this.phase,
      fen: this.chess ? this.chess.fen() : '',
      prevFen: this.prevFen || null,
      hasLastMove: Boolean(Array.isArray(this.lastMove) && this.lastMove.length === 2),
      lastMove: Array.isArray(this.lastMove) ? [...this.lastMove] : null
    };
  }

  _emitStatus(statusKey, detail = '') {
    this.turnStatus = statusKey;
    this.statusDetail = detail;
    if (this.onStatusChange) {
      this.onStatusChange({
        statusKey,
        label: STOCKFISH_STATUS_LABELS[statusKey] || statusKey,
        detail,
        phase: this.phase,
        userColor: this.userColor,
        difficultyKey: this.difficultyKey,
        difficultyLabel: this._getDifficultySpec().label,
        timeControlKey: this.timeControlKey,
        timeControlLabel: this._getTimeControlSpec().shortLabel,
        initialPly: this.initialPly,
        initialPlyLabel: this.variant
          ? formatPlyLabel(this.variant.moves, this.initialPly, this.getNotationLang())
          : '',
        turnToMove: this.chess ? (this.chess.turn() === 'w' ? 'white' : 'black') : 'white',
        movesPlayed: this.sanMoves.length
      });
    }
  }

  _handleEngineError(err) {
    const msg = err?.message || 'Error inesperado en el motor Stockfish.';
    if (this.phase === 'playing') {
      this.clock.stop();
      this.phase = 'finished';
      if (this.playBoardCtrl) this.playBoardCtrl.lock();
      this._emitStatus('finished', msg);
    }
    if (this.onError) this.onError(msg);
  }

  _renderSetupPreview() {
    if (!this.variant) return;
    const moves = this.variant.moves || [];
    const previewChess = chessAt(moves, this.selectedPly, this.ChessCtor);
    const hist = previewChess.history({ verbose: true });
    const lastMv = hist[hist.length - 1];

    if (this.setupBoardContainer) {
      if (!this.previewBoardCtrl) {
        this.previewBoardCtrl = createVisualBoard(this.setupBoardContainer, previewChess, {
          flipped: this.userColor === 'black',
          locked: true,
          lastMove: lastMv ? [lastMv.from, lastMv.to] : undefined,
          getPieceImageUrl: this.getPieceImageUrl,
          isDrawingEnabled: this.isDrawingEnabled
        });
      } else {
        this.previewBoardCtrl.setOrientation(this.userColor);
        this.previewBoardCtrl.setPosition(previewChess, {
          lastMove: lastMv ? [lastMv.from, lastMv.to] : undefined,
          clearUserShapes: true
        });
      }
    }

    if (this.setupPgnContainer) {
      renderPgn(
        this.setupPgnContainer,
        moves,
        this.selectedPly - 1,
        (idx) => {
          this.startMode = 'specific';
          this.selectStartPly(idx + 1);
        },
        [],
        null,
        null,
        this.getNotationLang()
      );
    }

    this._emitSetupChange();
  }

  _renderSessionHistory() {
    if (!this.historyContainer || !this.chess) return;
    const el = typeof this.historyContainer === 'string'
      ? document.getElementById(this.historyContainer)
      : this.historyContainer;
    if (!el) return;
    el.innerHTML = '';

    if (!this.sanMoves.length) {
      const empty = document.createElement('span');
      empty.className = 'pgn-num';
      empty.textContent = 'Sin jugadas todavía en esta sesión.';
      el.appendChild(empty);
      return;
    }

    const lang = this.getNotationLang();
    const initialParts = this.initialFen.split(/\s+/);
    const startTurn = initialParts[1] === 'b' ? 'b' : 'w';
    let fullMove = Math.max(1, Number(initialParts[5]) || 1);
    let side = startTurn;

    this.sanMoves.forEach((san, idx) => {
      if (side === 'w') {
        const num = document.createElement('span');
        num.className = 'pgn-num';
        num.textContent = `${fullMove}. `;
        el.appendChild(num);
      } else if (idx === 0) {
        const num = document.createElement('span');
        num.className = 'pgn-num';
        num.textContent = `${fullMove}... `;
        el.appendChild(num);
      }

      const mv = document.createElement('span');
      mv.className = `pgn-move ${idx === this.sanMoves.length - 1 ? 'active' : 'done'}`;
      mv.style.cursor = 'default';
      mv.textContent = formatSan(san, lang);
      el.appendChild(mv);
      el.appendChild(document.createTextNode(' '));

      if (side === 'b') {
        fullMove++;
        side = 'w';
      } else {
        side = 'b';
      }
    });
  }

  _getGameResultToken() {
    if (this.clock && this.clock.flaggedSide) {
      return this.clock.flaggedSide === 'white' ? '0-1' : '1-0';
    }
    if (this.chess && this.chess.in_checkmate()) {
      return this.chess.turn() === 'w' ? '0-1' : '1-0';
    }
    if (this.chess && this.chess.in_draw()) {
      return '1/2-1/2';
    }
    return '*';
  }

  buildSessionPgn() {
    if (!this.variant || !this.initialFen) return '';
    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
    const diffSpec = this._getDifficultySpec();
    const tcSpec = this._getTimeControlSpec();
    const whiteName = this.userColor === 'white' ? 'Usuario' : `Stockfish (${diffSpec.label})`;
    const blackName = this.userColor === 'black' ? 'Usuario' : `Stockfish (${diffSpec.label})`;
    const result = this._getGameResultToken();
    const safeVariant = String(this.variant.name || 'Variante').replace(/"/g, "'");

    const headers = [
      `[Event "Entrenamiento contra Stockfish: ${safeVariant}"]`,
      `[Site "Entrenador de Aperturas"]`,
      `[Date "${dateStr}"]`,
      `[White "${whiteName}"]`,
      `[Black "${blackName}"]`,
      `[Result "${result}"]`
    ];
    if (this.variant.eco) headers.push(`[ECO "${this.variant.eco}"]`);
    if (tcSpec.initialSec > 0) headers.push(`[TimeControl "${tcSpec.initialSec}+${tcSpec.incrementSec}"]`);
    if (this.initialPly > 0) {
      headers.push('[SetUp "1"]');
      headers.push(`[FEN "${this.initialFen}"]`);
    }

    const parts = this.initialFen.split(/\s+/);
    let side = parts[1] === 'b' ? 'b' : 'w';
    let fullMove = Math.max(1, Number(parts[5]) || 1);
    const tokens = [];

    this.sanMoves.forEach((san, idx) => {
      if (side === 'w') {
        tokens.push(`${fullMove}. ${san}`);
        side = 'b';
      } else {
        if (idx === 0) tokens.push(`${fullMove}... ${san}`);
        else tokens.push(san);
        fullMove++;
        side = 'w';
      }
    });
    tokens.push(result);

    return `${headers.join('\n')}\n\n${tokens.join(' ')}\n`;
  }

  getConfigSnapshot() {
    const previewChess = this.variant
      ? chessAt(this.variant.moves, this.selectedPly, this.ChessCtor)
      : new this.ChessCtor();
    return {
      variant: this.variant,
      defaultColor: this.defaultColor,
      userColor: this.userColor,
      startMode: this.startMode,
      difficultyKey: this.difficultyKey,
      difficultyLabel: this._getDifficultySpec().label,
      timeControlKey: this.timeControlKey,
      timeControlLabel: this._getTimeControlSpec().label,
      selectedPly: this.selectedPly,
      selectedPlyLabel: this.variant
        ? formatPlyLabel(this.variant.moves, this.selectedPly, this.getNotationLang())
        : '',
      validPlies: [...this.validPlies],
      turnToMove: previewChess.turn() === 'w' ? 'white' : 'black'
    };
  }

  async applyConfigAndStart({
    startMode = null,
    selectedPly = null,
    userColor = null,
    difficultyKey = null,
    timeControlKey = null
  } = {}) {
    if (!this.variant) return;
    if (startMode === 'random' || startMode === 'specific') {
      this.startMode = startMode;
    }
    if (selectedPly !== null && selectedPly !== undefined) {
      const requested = Math.max(0, Math.min(this.variant.moves.length, Number(selectedPly) || 0));
      this.selectedPly = this.validPlies.includes(requested)
        ? requested
        : this.validPlies[this.validPlies.length - 1];
    }
    if (userColor === 'white' || userColor === 'black') {
      this.userColor = userColor;
    }
    if (difficultyKey && STOCKFISH_DIFFICULTY_LEVELS[difficultyKey]) {
      this.difficultyKey = difficultyKey;
    }
    if (timeControlKey && STOCKFISH_TIME_CONTROLS[timeControlKey]) {
      this.timeControlKey = timeControlKey;
    }
    await this.startSession();
  }

  prepareVariant({ name = '', eco = '', moves = [], defaultColor = 'white', resetDefaults = true } = {}) {
    this._sessionToken++;
    this.clock.stop();
    this.engine.terminate();
    this._destroyPlayBoard();

    const safeMoves = Array.isArray(moves) ? [...moves] : [];
    this.variant = { name, eco, moves: safeMoves };
    this.defaultColor = defaultColor === 'black' ? 'black' : 'white';
    if (resetDefaults) {
      this.userColor = this.defaultColor;
      this.startMode = 'random';
      this.difficultyKey = STOCKFISH_CONFIG.defaultDifficulty || 'intermediate';
      this.timeControlKey = STOCKFISH_CONFIG.defaultTimeControl || 'none';
    }
    this.validPlies = this._computeValidPlies(safeMoves);
    this.selectedPly = this.validPlies[this.validPlies.length - 1] || 0;
    this.phase = 'setup';
    this.initialPly = 0;
    this.initialFen = '';
    this.chess = null;
    this.lastMove = null;
    this.prevFen = null;
    this._lastKnownFen = '';
    this.uciMoves = [];
    this.sanMoves = [];

    this._renderSetupPreview();
  }

  setStartMode(mode) {
    if (this.phase !== 'setup') return;
    this.startMode = mode === 'specific' ? 'specific' : 'random';
    this._renderSetupPreview();
  }

  setDifficulty(levelKey) {
    if (this.phase !== 'setup') return;
    if (STOCKFISH_DIFFICULTY_LEVELS[levelKey]) {
      this.difficultyKey = levelKey;
      this._emitSetupChange();
    }
  }

  setTimeControl(timeControlKey) {
    if (this.phase !== 'setup') return;
    if (STOCKFISH_TIME_CONTROLS[timeControlKey]) {
      this.timeControlKey = timeControlKey;
      this._emitSetupChange();
    }
  }

  selectStartPly(ply) {
    if (this.phase !== 'setup' || !this.variant) return;
    const requested = Math.max(0, Math.min(this.variant.moves.length, Number(ply) || 0));
    this.selectedPly = this.validPlies.includes(requested)
      ? requested
      : this.validPlies[this.validPlies.length - 1];
    this._renderSetupPreview();
  }

  setUserColor(color) {
    // RF-03: solo editable antes de iniciar la partida
    if (this.phase !== 'setup') return;
    this.userColor = color === 'black' ? 'black' : 'white';
    this._renderSetupPreview();
  }

  async startSession() {
    if (!this.variant) return;
    const token = ++this._sessionToken;

    this.clock.stop();
    this.engine.stop();
    this._destroyPreviewBoard();
    this._destroyPlayBoard();

    const chosenPly = this.startMode === 'random'
      ? this._pickRandomPly()
      : this.selectedPly;

    const baseChess = chessAt(this.variant.moves, chosenPly, this.ChessCtor);
    this.initialPly = chosenPly;
    this.initialFen = baseChess.fen();
    this.chess = new this.ChessCtor(this.initialFen);
    this.uciMoves = [];
    this.sanMoves = [];
    this.phase = 'playing';

    const tcSpec = this._getTimeControlSpec();
    this.clock.configure({
      initialSec: tcSpec.initialSec,
      incrementSec: tcSpec.incrementSec
    });

    const prevHist = baseChess.history({ verbose: true });
    const prevLast = prevHist[prevHist.length - 1];
    this.lastMove = prevLast ? [prevLast.from, prevLast.to] : null;
    this.prevFen = chosenPly > 0
      ? chessAt(this.variant.moves, chosenPly - 1, this.ChessCtor).fen()
      : null;
    this._lastKnownFen = this.chess.fen();
    const allowedColor = this.userColor === 'black' ? 'b' : 'w';

    this.playBoardCtrl = createVisualBoard(this.playBoardContainer, this.chess, {
      flipped: this.userColor === 'black',
      allowedColor,
      locked: true,
      lastMove: prevLast ? [prevLast.from, prevLast.to] : undefined,
      getPieceImageUrl: this.getPieceImageUrl,
      isDrawingEnabled: this.isDrawingEnabled,
      onMove: (from, to, san, _chess, moveObj) => this._handleUserMove(token, from, to, san, moveObj)
    });

    this._renderSessionHistory();
    this._emitPositionChange();

    if (this.chess.game_over()) {
      this._concludeGame(describeGameOver(this.chess));
      return;
    }

    const turnColor = this.chess.turn() === 'w' ? 'white' : 'black';
    this.clock.start(turnColor);
    if (turnColor === this.userColor) {
      if (this.playBoardCtrl) this.playBoardCtrl.unlock();
      this._emitStatus('userTurn', 'Realiza tu jugada en el tablero.');
    } else {
      // RF-04: si desde la posición inicial corresponde mover primero al motor, juega antes de habilitar al usuario
      this._emitStatus('engineTurn', 'Stockfish realiza la primera jugada desde esta posición.');
      await this._requestEngineMove(token);
    }
  }

  _handleUserMove(token, from, to, san, moveObj) {
    if (token !== this._sessionToken || this.phase !== 'playing' || !this.chess) return;

    this.prevFen = this._lastKnownFen || null;
    this._lastKnownFen = this.chess.fen();
    this.lastMove = [from, to];

    const uci = moveToUci(moveObj || { from, to });
    if (uci) this.uciMoves.push(uci);
    this.sanMoves.push(san);
    this._renderSessionHistory();
    this._emitPositionChange();

    if (this.chess.game_over()) {
      this._concludeGame(describeGameOver(this.chess));
      return;
    }

    if (this.clock.enabled && !this.clock.switchTurn(this.userColor)) {
      return;
    }

    if (this.playBoardCtrl) this.playBoardCtrl.lock();
    this._emitStatus('engineTurn', 'Esperando respuesta de Stockfish.');
    this._requestEngineMove(token);
  }

  async _requestEngineMove(token) {
    if (token !== this._sessionToken || this.phase !== 'playing' || !this.chess) return;
    if (this.playBoardCtrl) this.playBoardCtrl.lock();
    this._emitStatus('thinking', 'Analizando la mejor respuesta...');

    const diffSpec = this._getDifficultySpec();
    const engineColor = this.userColor === 'white' ? 'black' : 'white';
    let movetimeMs = diffSpec.movetimeMs;
    if (this.clock.enabled) {
      const remainingMs = this.clock.getRemainingMs(engineColor);
      movetimeMs = Math.min(diffSpec.movetimeMs, Math.max(120, Math.floor(remainingMs * 0.15)));
    }

    try {
      const result = await this.engine.requestBestMove({
        initialFen: this.initialFen,
        uciMoves: this.uciMoves,
        skillLevel: diffSpec.skillLevel,
        movetimeMs,
        depth: diffSpec.depth
      });

      if (token !== this._sessionToken || this.phase !== 'playing' || !this.chess) {
        return;
      }
      if (result.cancelled) {
        return;
      }
      if (!result.bestmove) {
        this._concludeGame(describeGameOver(this.chess) || 'Stockfish no dispone de jugadas legales.');
        return;
      }

      const parsed = parseUciMove(result.bestmove);
      const beforeEngineFen = this.chess.fen();
      const applied = parsed ? this.chess.move(parsed) : null;
      if (!applied) {
        this._concludeGame(`No se pudo aplicar la respuesta del motor (${result.bestmove}).`);
        return;
      }

      this.prevFen = beforeEngineFen;
      this._lastKnownFen = this.chess.fen();
      this.lastMove = [applied.from, applied.to];
      this.uciMoves.push(result.bestmove);
      this.sanMoves.push(applied.san);

      if (this.playBoardCtrl) {
        this.playBoardCtrl.setLastMove(applied.from, applied.to, 'default');
      }
      this._renderSessionHistory();
      this._emitPositionChange();

      if (this.chess.game_over()) {
        this._concludeGame(describeGameOver(this.chess));
        return;
      }

      if (this.clock.enabled && !this.clock.switchTurn(engineColor)) {
        return;
      }

      if (this.playBoardCtrl) this.playBoardCtrl.unlock();
      this._emitStatus('userTurn', `Stockfish jugó ${formatSan(applied.san, this.getNotationLang())}.`);
    } catch (err) {
      if (token !== this._sessionToken) return;
      this._handleEngineError(err);
    }
  }

  _concludeGame(detail) {
    this.clock.stop();
    this.phase = 'finished';
    if (this.playBoardCtrl) this.playBoardCtrl.lock();
    this.engine.terminate();
    this._emitStatus('finished', detail);
  }

  flipBoard() {
    if (this.phase === 'playing' || this.phase === 'finished') {
      if (this.playBoardCtrl) this.playBoardCtrl.flip();
    } else if (this.previewBoardCtrl) {
      this.previewBoardCtrl.flip();
    }
  }

  syncBoards() {
    if (this.previewBoardCtrl) this.previewBoardCtrl.sync();
    if (this.playBoardCtrl) this.playBoardCtrl.sync();
    if (this.phase === 'setup') this._renderSetupPreview();
    if (this.phase === 'playing' || this.phase === 'finished') this._renderSessionHistory();
  }

  clearUserShapes() {
    if (this.previewBoardCtrl) this.previewBoardCtrl.clearUserShapes();
    if (this.playBoardCtrl) this.playBoardCtrl.clearUserShapes();
  }

  restartToSetup() {
    if (!this.variant) return;
    this.prepareVariant({
      name: this.variant.name,
      eco: this.variant.eco,
      moves: this.variant.moves,
      defaultColor: this.defaultColor
    });
  }

  finish() {
    this._sessionToken++;
    this.clock.stop();
    this.engine.terminate();
    this._destroyPreviewBoard();
    this._destroyPlayBoard();
    this.phase = 'idle';
    this.initialPly = 0;
    this.initialFen = '';
    this.chess = null;
    this.lastMove = null;
    this.prevFen = null;
    this._lastKnownFen = '';
    this.uciMoves = [];
    this.sanMoves = [];
    this._emitPositionChange();
    this._emitStatus('finished', 'Sesión finalizada.');
  }

  _destroyPreviewBoard() {
    if (this.previewBoardCtrl) {
      this.previewBoardCtrl.destroy();
      this.previewBoardCtrl = null;
    }
  }

  _destroyPlayBoard() {
    if (this.playBoardCtrl) {
      this.playBoardCtrl.destroy();
      this.playBoardCtrl = null;
    }
  }

  destroy() {
    this._sessionToken++;
    this.clock.stop();
    this.engine.terminate();
    this._destroyPreviewBoard();
    this._destroyPlayBoard();
    this.variant = null;
    this.phase = 'idle';
    this.chess = null;
    this.lastMove = null;
    this.prevFen = null;
    this._lastKnownFen = '';
    this.uciMoves = [];
    this.sanMoves = [];
  }
}

export { StockfishTrainerSession, describeGameOver, formatPlyLabel };
