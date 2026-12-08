// shared/js/stockfish_engine.js — Adaptador UCI desacoplado para Stockfish Web en Web Worker (v1.0.0)
// Módulo del núcleo reutilizable: sin dependencias de DOM, storage.js, localStorage ni OPENING_DATA.
'use strict';

import { STOCKFISH_CONFIG } from './config.js';

function parseUciInfoLine(line) {
  if (!line || !line.startsWith('info ')) return null;
  const pvIdx = line.indexOf(' pv ');
  if (pvIdx === -1) return null;

  const head = line.slice(0, pvIdx);
  const pvRaw = line.slice(pvIdx + 4).trim();
  if (!pvRaw) return null;
  const pv = pvRaw.split(/\s+/).filter(Boolean);
  if (!pv.length) return null;

  const depthMatch = head.match(/\bdepth\s+(\d+)/);
  const multiPvMatch = head.match(/\bmultipv\s+(\d+)/);
  const scoreMatch = head.match(/\bscore\s+(cp|mate)\s+(-?\d+)/);
  const isBound = /\b(?:lowerbound|upperbound)\b/.test(head);

  return {
    depth: depthMatch ? Number(depthMatch[1]) : 0,
    multipv: multiPvMatch ? Number(multiPvMatch[1]) : 1,
    scoreType: scoreMatch ? scoreMatch[1] : 'cp',
    scoreValue: scoreMatch ? Number(scoreMatch[2]) : 0,
    isBound,
    pv
  };
}

class StockfishEngine {
  constructor(options = {}) {
    this.workerPath = options.workerPath || STOCKFISH_CONFIG.workerPath;
    this.skillLevel = options.skillLevel ?? STOCKFISH_CONFIG.skillLevel;
    this.movetimeMs = options.movetimeMs ?? STOCKFISH_CONFIG.movetimeMs;
    this.initTimeoutMs = options.initTimeoutMs ?? STOCKFISH_CONFIG.initTimeoutMs;
    this.WorkerCtor = options.WorkerCtor || globalThis.Worker;
    this.onError = typeof options.onError === 'function' ? options.onError : null;

    this._worker = null;
    this._ready = false;
    this._initPromise = null;
    this._appliedSkillLevel = null;
    this._appliedMultiPv = null;
    this._requestSeq = 0;
    this._pending = null;
    this._waiters = [];
  }

  setSkillLevel(level) {
    this.skillLevel = Math.max(0, Math.min(20, Number(level) || 0));
  }

  isRunning() {
    return this._worker !== null;
  }

  _post(command) {
    if (this._worker) {
      this._worker.postMessage(command);
    }
  }

  _handleMessage(rawEvent) {
    const data = typeof rawEvent === 'string' ? rawEvent : String(rawEvent?.data ?? '');
    const lines = data.split(/\r?\n/);

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (this._waiters.length) {
        const remaining = [];
        for (const waiter of this._waiters) {
          if (waiter.match(line)) {
            clearTimeout(waiter.timer);
            waiter.resolve(line);
          } else {
            remaining.push(waiter);
          }
        }
        this._waiters = remaining;
      }

      if (line.startsWith('info ') && this._pending && this._pending.captureMultiPv) {
        if (this._pending.requestId === this._requestSeq) {
          const parsed = parseUciInfoLine(line);
          if (parsed && parsed.multipv >= 1 && parsed.multipv <= this._pending.multiPv) {
            const existing = this._pending.multiPvLines.get(parsed.multipv);
            const skipBound = existing && !existing.isBound && parsed.isBound && parsed.depth <= existing.depth;
            if (!skipBound) {
              this._pending.multiPvLines.set(parsed.multipv, parsed);
            }
          }
        }
      }

      if (line.startsWith('bestmove') && this._pending) {
        const current = this._pending;
        const parts = line.split(/\s+/);
        const token = parts[1] || '';
        const bestmove = token && token !== '(none)' ? token : null;
        this._pending = null;
        clearTimeout(current.timer);
        if (current.requestId === this._requestSeq) {
          if (current.captureMultiPv) {
            let lines = Array.from(current.multiPvLines.values())
              .sort((a, b) => a.multipv - b.multipv)
              .slice(0, current.multiPv);
            if (!lines.length && bestmove) {
              lines = [{ multipv: 1, depth: 1, scoreType: 'cp', scoreValue: 0, isBound: false, pv: [bestmove] }];
            }
            current.resolve({ bestmove, lines, cancelled: false });
          } else {
            current.resolve({ bestmove, cancelled: false });
          }
        } else {
          current.resolve(
            current.captureMultiPv
              ? { bestmove: null, lines: [], cancelled: true }
              : { bestmove: null, cancelled: true }
          );
        }
      }
    }
  }

  _waitForLine(matchFn, timeoutMs, timeoutMsg) {
    return new Promise((resolve, reject) => {
      const entry = {
        match: matchFn,
        resolve,
        reject,
        timer: setTimeout(() => {
          this._waiters = this._waiters.filter(w => w !== entry);
          reject(new Error(timeoutMsg));
        }, timeoutMs)
      };
      this._waiters.push(entry);
    });
  }

  _clearWaiters(reason) {
    const list = this._waiters;
    this._waiters = [];
    for (const w of list) {
      clearTimeout(w.timer);
      w.reject(reason);
    }
  }

  _cancelPendingSearch() {
    this._requestSeq++;
    if (this._pending) {
      const prev = this._pending;
      this._pending = null;
      clearTimeout(prev.timer);
      prev.resolve(
        prev.captureMultiPv
          ? { bestmove: null, lines: [], cancelled: true }
          : { bestmove: null, cancelled: true }
      );
    }
  }

  async init() {
    if (this._ready && this._worker) return true;
    if (this._initPromise) return this._initPromise;

    this._initPromise = (async () => {
      if (typeof this.WorkerCtor !== 'function') {
        throw new Error('Este navegador no soporta Web Workers para ejecutar Stockfish.');
      }

      const worker = new this.WorkerCtor(this.workerPath);
      this._worker = worker;

      worker.onmessage = (ev) => this._handleMessage(ev);
      worker.onerror = (err) => {
        const message = err?.message || 'Error al inicializar el motor Stockfish Web.';
        const errorObj = new Error(message);
        this._ready = false;
        this._initPromise = null;
        this._cancelPendingSearch();
        this._clearWaiters(errorObj);
        if (this.onError) this.onError(errorObj);
      };

      const uciOk = this._waitForLine(
        line => line === 'uciok',
        this.initTimeoutMs,
        'Tiempo de espera agotado al iniciar el protocolo UCI de Stockfish.'
      );
      this._post('uci');
      await uciOk;

      const skill = Math.max(0, Math.min(20, Number(this.skillLevel) || 0));
      this._post(`setoption name Skill Level value ${skill}`);
      this._appliedSkillLevel = skill;
      this._appliedMultiPv = 1;
      this._post('ucinewgame');

      const readyOk = this._waitForLine(
        line => line === 'readyok',
        this.initTimeoutMs,
        'Stockfish no respondió a la señal de preparación (readyok).'
      );
      this._post('isready');
      await readyOk;

      this._ready = true;
      return true;
    })();

    try {
      return await this._initPromise;
    } catch (err) {
      this.terminate();
      throw err;
    }
  }

  async requestBestMove({ initialFen, uciMoves = [], skillLevel = null, movetimeMs = null, depth = null } = {}) {
    await this.init();
    this.stop();

    if (skillLevel !== null && skillLevel !== undefined) {
      this.setSkillLevel(skillLevel);
    }

    const requestId = ++this._requestSeq;
    const movesList = Array.isArray(uciMoves) ? uciMoves.filter(Boolean) : [];
    const safeFen = String(initialFen || '').trim();
    const posCmd = movesList.length
      ? `position fen ${safeFen} moves ${movesList.join(' ')}`
      : `position fen ${safeFen}`;

    if (this._appliedSkillLevel !== this.skillLevel) {
      this._post(`setoption name Skill Level value ${this.skillLevel}`);
      this._appliedSkillLevel = this.skillLevel;
    }
    if (this._appliedMultiPv !== 1) {
      this._post('setoption name MultiPV value 1');
      this._appliedMultiPv = 1;
    }

    // Sincronizar con readyok antes de iniciar el cálculo para descartar respuestas previas
    const syncReady = this._waitForLine(
      line => line === 'readyok',
      this.initTimeoutMs,
      'El motor no quedó listo antes de analizar la posición.'
    );
    this._post('isready');
    try {
      await syncReady;
    } catch {
      return { bestmove: null, cancelled: true };
    }

    if (requestId !== this._requestSeq || !this._worker) {
      return { bestmove: null, cancelled: true };
    }

    const timeBudget = Math.max(100, Number(movetimeMs ?? this.movetimeMs) || 450);
    const goCmd = depth !== null && depth !== undefined && Number(depth) > 0
      ? `go depth ${Math.floor(Number(depth))} movetime ${timeBudget}`
      : `go movetime ${timeBudget}`;
    const hardTimeout = Math.max(this.initTimeoutMs, timeBudget + 10000);

    return new Promise((resolve) => {
      const pending = {
        requestId,
        resolve,
        timer: setTimeout(() => {
          if (this._pending === pending) {
            this._pending = null;
            this._post('stop');
            resolve({ bestmove: null, cancelled: true });
          }
        }, hardTimeout)
      };
      this._pending = pending;
      this._post(posCmd);
      this._post(goCmd);
    });
  }

  async requestMultiPvAnalysis({ fen, multiPv = 3, depth = 12, movetimeMs = 550, skillLevel = 20 } = {}) {
    await this.init();
    this.stop();

    const safeMultiPv = Math.max(1, Math.min(5, Math.floor(Number(multiPv) || 3)));
    const safeSkill = Math.max(0, Math.min(20, Number(skillLevel ?? 20)));
    const requestId = ++this._requestSeq;
    const safeFen = String(fen || '').trim();
    if (!safeFen) {
      return { bestmove: null, lines: [], cancelled: false };
    }

    if (this._appliedSkillLevel !== safeSkill) {
      this._post(`setoption name Skill Level value ${safeSkill}`);
      this._appliedSkillLevel = safeSkill;
    }
    if (this._appliedMultiPv !== safeMultiPv) {
      this._post(`setoption name MultiPV value ${safeMultiPv}`);
      this._appliedMultiPv = safeMultiPv;
    }

    const syncReady = this._waitForLine(
      line => line === 'readyok',
      this.initTimeoutMs,
      'El motor no quedó listo antes de analizar las variantes.'
    );
    this._post('isready');
    try {
      await syncReady;
    } catch {
      return { bestmove: null, lines: [], cancelled: true };
    }

    if (requestId !== this._requestSeq || !this._worker) {
      return { bestmove: null, lines: [], cancelled: true };
    }

    const timeBudget = Math.max(150, Number(movetimeMs) || 550);
    const safeDepth = depth !== null && depth !== undefined && Number(depth) > 0
      ? Math.floor(Number(depth))
      : 12;
    const goCmd = `go depth ${safeDepth} movetime ${timeBudget}`;
    const hardTimeout = Math.max(this.initTimeoutMs, timeBudget + 8000);

    return new Promise((resolve) => {
      const pending = {
        requestId,
        captureMultiPv: true,
        multiPv: safeMultiPv,
        multiPvLines: new Map(),
        resolve,
        timer: setTimeout(() => {
          if (this._pending === pending) {
            this._pending = null;
            this._post('stop');
            const lines = Array.from(pending.multiPvLines.values())
              .sort((a, b) => a.multipv - b.multipv)
              .slice(0, safeMultiPv);
            resolve({ bestmove: lines[0]?.pv?.[0] || null, lines, cancelled: false });
          }
        }, hardTimeout)
      };
      this._pending = pending;
      this._post(`position fen ${safeFen}`);
      this._post(goCmd);
    });
  }

  stop() {
    this._cancelPendingSearch();
    if (this._worker) {
      this._post('stop');
    }
  }

  newGame() {
    this.stop();
    if (this._worker && this._ready) {
      this._post('ucinewgame');
    }
  }

  terminate() {
    this._cancelPendingSearch();
    this._clearWaiters(new Error('Sesión del motor finalizada.'));
    if (this._worker) {
      try {
        this._worker.postMessage('quit');
      } catch {}
      try {
        this._worker.terminate();
      } catch {}
    }
    this._worker = null;
    this._ready = false;
    this._initPromise = null;
    this._appliedSkillLevel = null;
    this._appliedMultiPv = null;
  }
}

export { StockfishEngine, parseUciInfoLine };
