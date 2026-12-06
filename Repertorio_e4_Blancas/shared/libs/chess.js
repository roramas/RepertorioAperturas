/* Chess.js-compatible local engine for the Entrenador de Aperturas.
 * Implements standard chess legality, FEN, SAN, history, undo and draw checks.
 * No network access or external runtime dependency is required.
 */
(function (global) {
  'use strict';
  const FILES = 'abcdefgh';
  const PIECES = 'pnbrqk';
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const OFFSETS = {
    n: [-17, -15, -10, -6, 6, 10, 15, 17],
    b: [-9, -7, 7, 9],
    r: [-8, -1, 1, 8],
    q: [-9, -8, -7, -1, 1, 7, 8, 9],
    k: [-9, -8, -7, -1, 1, 7, 8, 9]
  };
  const clone = value => JSON.parse(JSON.stringify(value));
  const sqName = i => FILES[i % 8] + (8 - Math.floor(i / 8));
  const sqIndex = s => {
    if (typeof s !== 'string' || !/^[a-h][1-8]$/.test(s)) return -1;
    return (8 - Number(s[1])) * 8 + FILES.indexOf(s[0]);
  };
  const opposite = c => c === 'w' ? 'b' : 'w';
  const colorOf = p => p && (p === p.toUpperCase() ? 'w' : 'b');
  const typeOf = p => p ? p.toLowerCase() : null;
  const cleanSan = s => String(s || '').replace(/0-0-0/g, 'O-O-O').replace(/0-0/g, 'O-O')
    .replace(/[+#?!]+$/g, '').replace(/e\.p\./gi, '').replace(/\s+/g, '');
  class Chess {
    constructor(fen) {
      this._history = [];
      this._repetition = [];
      this.load(fen || START_FEN);
    }
    load(fen) {
      const parts = String(fen || '').trim().split(/\s+/);
      if (parts.length !== 6) return false;
      const rows = parts[0].split('/');
      if (rows.length !== 8 || !/^[wb]$/.test(parts[1]) ||
          !/^(?:K?Q?k?q?|Q?k?q?|k?q?|q?|-)$/i.test(parts[2]) ||
          !/^(?:-|[a-h][36])$/.test(parts[3]) ||
          !/^\d+$/.test(parts[4]) || !/^[1-9]\d*$/.test(parts[5])) return false;
      const board = Array(64).fill(null);
      for (let r = 0; r < 8; r++) {
        let f = 0;
        for (const ch of rows[r]) {
          if (/^[1-8]$/.test(ch)) f += Number(ch);
          else if (/[pnbrqkPNBRQK]/.test(ch) && f < 8) board[r * 8 + f++] = ch;
          else return false;
        }
        if (f !== 8) return false;
      }
      if (board.filter(p => p === 'K').length !== 1 || board.filter(p => p === 'k').length !== 1) return false;
      this._board = board;
      this._turn = parts[1];
      this._castling = parts[2] === '-' ? '' : parts[2];
      this._ep = parts[3] === '-' ? -1 : sqIndex(parts[3]);
      this._half = Number(parts[4]);
      this._full = Number(parts[5]);
      this._history = [];
      this._repetition = [this._positionKey()];
      return true;
    }
    reset() { this.load(START_FEN); }
    fen() {
      const rows = [];
      for (let r = 0; r < 8; r++) {
        let row = '', empty = 0;
        for (let f = 0; f < 8; f++) {
          const p = this._board[r * 8 + f];
          if (!p) empty++;
          else { if (empty) row += empty; empty = 0; row += p; }
        }
        if (empty) row += empty;
        rows.push(row);
      }
      return `${rows.join('/')} ${this._turn} ${this._castling || '-'} ${this._ep < 0 ? '-' : sqName(this._ep)} ${this._half} ${this._full}`;
    }
    turn() { return this._turn; }
    board() {
      const out = [];
      for (let r = 0; r < 8; r++) {
        const row = [];
        for (let f = 0; f < 8; f++) {
          const p = this._board[r * 8 + f];
          row.push(p ? { type: typeOf(p), color: colorOf(p) } : null);
        }
        out.push(row);
      }
      return out;
    }
    _king(color) { return this._board.indexOf(color === 'w' ? 'K' : 'k'); }
    _attacked(square, byColor, board = this._board) {
      if (square < 0) return false;
      const r = Math.floor(square / 8), f = square % 8;
      const pawnSourceRow = r + (byColor === 'w' ? 1 : -1);
      for (const df of [-1, 1]) {
        const pf = f + df;
        if (pawnSourceRow >= 0 && pawnSourceRow < 8 && pf >= 0 && pf < 8) {
          const p = board[pawnSourceRow * 8 + pf];
          if (p && colorOf(p) === byColor && typeOf(p) === 'p') return true;
        }
      }
      for (let rr = 0; rr < 8; rr++) {
        for (let ff = 0; ff < 8; ff++) {
          if (Math.abs(rr - r) * Math.abs(ff - f) !== 2 ||
              Math.max(Math.abs(rr - r), Math.abs(ff - f)) !== 2) continue;
          const p = board[rr * 8 + ff];
          if (p && colorOf(p) === byColor && typeOf(p) === 'n') return true;
        }
      }
      for (const [type, dirs] of [['b', OFFSETS.b], ['r', OFFSETS.r], ['q', OFFSETS.q], ['k', OFFSETS.k]]) {
        for (const d of dirs) {
          let t = square + d, steps = 0;
          while (t >= 0 && t < 64 && Math.abs((t % 8) - ((t - d) % 8)) <= 1) {
            steps++;
            const p = board[t];
            if (p) {
              if (colorOf(p) === byColor && (typeOf(p) === type ||
                  (type === 'b' && typeOf(p) === 'q') ||
                  (type === 'r' && typeOf(p) === 'q') ||
                  (type === 'k' && typeOf(p) === 'k' && steps === 1))) return true;
              break;
            }
            if (type === 'k') break;
            t += d;
          }
        }
      }
      return false;
    }
    _inCheck(color = this._turn, board = this._board) {
      const king = board.indexOf(color === 'w' ? 'K' : 'k');
      return king >= 0 && this._attacked(king, opposite(color), board);
    }
    in_check() { return this._inCheck(); }
    _apply(move) {
      const board = this._board;
      const moving = board[move.from];
      const captured = move.ep ? board[move.to + (moving === 'P' ? 8 : -8)] : board[move.to];
      const snapshot = {
        board: board.slice(), turn: this._turn, castling: this._castling,
        ep: this._ep, half: this._half, full: this._full,
        move: clone(move), captured
      };
      board[move.from] = null;
      if (move.ep) board[move.to + (moving === 'P' ? 8 : -8)] = null;
      if (move.castle === 'K') {
        const rookFrom = moving === 'K' ? 63 : 7, rookTo = moving === 'K' ? 61 : 5;
        board[rookTo] = board[rookFrom]; board[rookFrom] = null;
      } else if (move.castle === 'Q') {
        const rookFrom = moving === 'K' ? 56 : 0, rookTo = moving === 'K' ? 59 : 3;
        board[rookTo] = board[rookFrom]; board[rookFrom] = null;
      }
      board[move.to] = move.promotion ? (this._turn === 'w' ? move.promotion.toUpperCase() : move.promotion) : moving;
      if (moving === 'K') this._castling = this._castling.replace(/[KQ]/g, '');
      if (moving === 'k') this._castling = this._castling.replace(/[kq]/g, '');
      const rightsBySquare = { 0: 'q', 7: 'k', 56: 'Q', 63: 'K' };
      if (rightsBySquare[move.from]) this._castling = this._castling.replace(rightsBySquare[move.from], '');
      if (rightsBySquare[move.to] && captured) this._castling = this._castling.replace(rightsBySquare[move.to], '');
      this._ep = move.doublePawn ? (move.from + move.to) / 2 : -1;
      this._half = typeOf(moving) === 'p' || captured ? 0 : this._half + 1;
      if (this._turn === 'b') this._full++;
      this._turn = opposite(this._turn);
      return snapshot;
    }
    _pseudoMoves(fromSquare = null) {
      const moves = [], color = this._turn;
      const add = (from, to, extra = {}) => {
        const p = this._board[from], target = this._board[to];
        if (target && colorOf(target) === color) return;
        const base = { from, to, piece: typeOf(p), color, captured: target ? typeOf(target) : null, ...extra };
        if (base.piece === 'p' && (Math.floor(to / 8) === 0 || Math.floor(to / 8) === 7)) {
          for (const promotion of ['q','r','b','n']) moves.push({ ...base, promotion });
        } else moves.push(base);
      };
      for (let from = 0; from < 64; from++) {
        if (fromSquare !== null && from !== fromSquare) continue;
        const p = this._board[from];
        if (!p || colorOf(p) !== color) continue;
        const type = typeOf(p), r = Math.floor(from / 8), f = from % 8;
        if (type === 'p') {
          const dir = color === 'w' ? -1 : 1, start = color === 'w' ? 6 : 1;
          const one = from + dir * 8;
          if (one >= 0 && one < 64 && !this._board[one]) {
            add(from, one);
            const two = from + dir * 16;
            if (r === start && !this._board[two]) add(from, two, { doublePawn: true });
          }
          for (const df of [-1, 1]) {
            const nf = f + df, to = from + dir * 8 + df;
            if (nf < 0 || nf > 7 || to < 0 || to > 63) continue;
            if (this._board[to] && colorOf(this._board[to]) !== color) add(from, to);
            else if (to === this._ep) add(from, to, { ep: true, captured: 'p' });
          }
          continue;
        }
        if (type === 'n') {
          for (const d of OFFSETS.n) {
            const to = from + d;
            if (to < 0 || to >= 64) continue;
            const dr = Math.abs(Math.floor(to / 8) - r), df = Math.abs((to % 8) - f);
            if ((dr === 2 && df === 1) || (dr === 1 && df === 2)) add(from, to);
          }
          continue;
        }
        const dirs = OFFSETS[type];
        for (const d of dirs) {
          let to = from + d;
          while (to >= 0 && to < 64 && Math.abs((to % 8) - ((to - d) % 8)) <= 1) {
            add(from, to);
            if (this._board[to] || type === 'k') break;
            to += d;
          }
        }
        if (type === 'k') {
          const home = color === 'w' ? 60 : 4;
          const enemy = opposite(color);
          if (from === home && !this._inCheck(color)) {
            const K = color === 'w' ? 'K' : 'k', Q = color === 'w' ? 'Q' : 'q';
            if (this._castling.includes(K) && !this._board[home+1] && !this._board[home+2] &&
                this._board[home+3] === (color === 'w' ? 'R' : 'r') &&
                !this._attacked(home+1, enemy) && !this._attacked(home+2, enemy)) {
              add(from, home+2, { castle: 'K' });
            }
            if (this._castling.includes(Q) && !this._board[home-1] && !this._board[home-2] && !this._board[home-3] &&
                this._board[home-4] === (color === 'w' ? 'R' : 'r') &&
                !this._attacked(home-1, enemy) && !this._attacked(home-2, enemy)) {
              add(from, home-2, { castle: 'Q' });
            }
          }
        }
      }
      return moves;
    }
    _legalMoves(fromSquare = null) {
      const color = this._turn, legal = [];
      for (const m of this._pseudoMoves(fromSquare)) {
        const snap = this._apply(m);
        const safe = !this._inCheck(color);
        this._board = snap.board; this._turn = snap.turn; this._castling = snap.castling;
        this._ep = snap.ep; this._half = snap.half; this._full = snap.full;
        if (safe) legal.push(m);
      }
      return legal;
    }
    _san(move, legalMoves) {
      let san = '';
      if (move.castle === 'K') san = 'O-O';
      else if (move.castle === 'Q') san = 'O-O-O';
      else {
        const piece = move.piece;
        if (piece !== 'p') {
          san += piece.toUpperCase();
          const rivals = legalMoves.filter(m => m.from !== move.from && m.to === move.to && m.piece === piece);
          if (rivals.length) {
            const sameFile = rivals.some(m => m.from % 8 === move.from % 8);
            const sameRank = rivals.some(m => Math.floor(m.from/8) === Math.floor(move.from/8));
            if (!sameFile) san += FILES[move.from % 8];
            else if (!sameRank) san += String(8 - Math.floor(move.from/8));
            else san += sqName(move.from);
          }
        } else if (move.captured) san += FILES[move.from % 8];
        if (move.captured) san += 'x';
        san += sqName(move.to);
        if (move.promotion) san += '=' + move.promotion.toUpperCase();
      }
      const snap = this._apply(move);
      if (this._inCheck()) san += this._legalMoves().length === 0 ? '#' : '+';
      this._board = snap.board; this._turn = snap.turn; this._castling = snap.castling;
      this._ep = snap.ep; this._half = snap.half; this._full = snap.full;
      return san;
    }
    moves(options = {}) {
      const from = options.square ? sqIndex(options.square) : null;
      const legal = this._legalMoves(from);
      const verbose = legal.map(m => ({
        ...m, from: sqName(m.from), to: sqName(m.to),
        san: this._san(m, legal), flags: m.castle ? (m.castle === 'K' ? 'k' : 'q') : m.ep ? 'e' : m.doublePawn ? 'b' : m.captured ? 'c' : 'n'
      }));
      return options.verbose ? verbose : verbose.map(m => m.san);
    }
    move(input, options = {}) {
      const legal = this._legalMoves();
      let chosen = null;
      if (typeof input === 'string') {
        const target = cleanSan(input);
        const verbose = legal.map(m => ({ raw: m, san: this._san(m, legal) }));
        chosen = verbose.find(x => cleanSan(x.san) === target)?.raw || null;
        if (!chosen && options.sloppy) {
          const s = target.replace(/=/g, '');
          chosen = verbose.find(x => {
            const san = cleanSan(x.san).replace(/=/g, '');
            return san.replace(/[+#]/g,'') === s || san.includes(s);
          })?.raw || null;
          if (!chosen) {
            const dest = s.match(/([a-h][1-8])(?:=?([QRBN]))?$/i);
            if (dest) {
              const piece = (s.match(/[KQRBN]/i) || [''])[0].toLowerCase() || 'p';
              chosen = legal.find(m => sqName(m.to) === dest[1] && (piece === 'p' || m.piece === piece) &&
                (!dest[2] || m.promotion === dest[2].toLowerCase())) || null;
            }
          }
        }
      } else if (input && typeof input === 'object') {
        const from = sqIndex(input.from), to = sqIndex(input.to);
        chosen = legal.find(m => m.from === from && m.to === to &&
          (!m.promotion || m.promotion === String(input.promotion || 'q').toLowerCase())) || null;
      }
      if (!chosen) return null;
      const san = this._san(chosen, legal);
      const snap = this._apply(chosen);
      const moveObj = {
        color: chosen.color, from: sqName(chosen.from), to: sqName(chosen.to),
        piece: chosen.piece, captured: chosen.captured || null,
        promotion: chosen.promotion || undefined, san,
        flags: chosen.castle ? (chosen.castle === 'K' ? 'k' : 'q') : chosen.ep ? 'e' : chosen.doublePawn ? 'b' : chosen.captured ? 'c' : 'n'
      };
      this._history.push({ snapshot: snap, move: moveObj });
      this._repetition.push(this._positionKey());
      return clone(moveObj);
    }
    undo() {
      const item = this._history.pop();
      if (!item) return null;
      const s = item.snapshot;
      this._board = s.board; this._turn = s.turn; this._castling = s.castling;
      this._ep = s.ep; this._half = s.half; this._full = s.full;
      this._repetition.pop();
      return clone(item.move);
    }
    history(options = {}) {
      const h = this._history.map(x => x.move);
      return options.verbose ? clone(h) : h.map(m => m.san);
    }
    in_checkmate() { return this.in_check() && this._legalMoves().length === 0; }
    in_stalemate() { return !this.in_check() && this._legalMoves().length === 0; }
    in_threefold_repetition() {
      const key = this._positionKey();
      return this._repetition.filter(x => x === key).length >= 3;
    }
    in_draw() {
      return this.in_stalemate() || this._half >= 100 || this.in_threefold_repetition() || this._insufficientMaterial();
    }
    game_over() { return this.in_checkmate() || this.in_draw(); }
    _insufficientMaterial() {
      const pieces = this._board.filter(Boolean).map(typeOf);
      if (pieces.some(p => p === 'p' || p === 'r' || p === 'q')) return false;
      const bishops = [], knights = [];
      this._board.forEach((p, i) => { if (p && typeOf(p) === 'b') bishops.push(i); if (p && typeOf(p) === 'n') knights.push(i); });
      if (bishops.length + knights.length <= 1) return true;
      if (!knights.length && bishops.length) {
        const colors = new Set(bishops.map(i => (Math.floor(i/8) + i%8) % 2));
        return colors.size === 1;
      }
      return false;
    }
    _positionKey() {
      return `${this._board.map(p => p || '.').join('')}:${this._turn}:${this._castling}:${this._ep}`;
    }
  }
  Chess.DEFAULT_POSITION = START_FEN;
  global.Chess = Chess;
})(typeof window !== 'undefined' ? window : globalThis);
