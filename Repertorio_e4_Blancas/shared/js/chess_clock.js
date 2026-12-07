// shared/js/chess_clock.js — Reloj de ajedrez desacoplado con incremento y detección de bandera (v1.0.0)
// Módulo del núcleo reutilizable: sin dependencias de DOM, storage.js, localStorage ni OPENING_DATA.
'use strict';

function formatClockMs(ms) {
  const safe = Math.max(0, Math.floor(Number(ms) || 0));
  if (safe === 0) return '0:00.0';
  if (safe < 20000) {
    const secs = Math.floor(safe / 1000);
    const tenths = Math.floor((safe % 1000) / 100);
    return `0:${String(secs).padStart(2, '0')}.${tenths}`;
  }
  const totalSec = Math.ceil(safe / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

class ChessClock {
  constructor(options = {}) {
    this.tickMs = Math.max(50, Number(options.tickMs) || 100);
    this.lowThresholdMs = Math.max(1000, Number(options.lowThresholdMs) || 20000);
    this.nowFn = typeof options.nowFn === 'function' ? options.nowFn : () => Date.now();
    this.onTick = typeof options.onTick === 'function' ? options.onTick : null;
    this.onFlag = typeof options.onFlag === 'function' ? options.onFlag : null;

    this.enabled = false;
    this.initialMs = 0;
    this.incrementMs = 0;
    this.whiteMs = 0;
    this.blackMs = 0;
    this.activeSide = null;
    this.flaggedSide = null;
    this._running = false;
    this._lastTimestamp = null;
    this._intervalId = null;

    if (options.initialSec) {
      this.configure({
        initialSec: options.initialSec,
        incrementSec: options.incrementSec || 0
      });
    }
  }

  configure({ initialSec = 0, incrementSec = 0 } = {}) {
    this.stop();
    const initSec = Math.max(0, Number(initialSec) || 0);
    const incSec = Math.max(0, Number(incrementSec) || 0);
    this.enabled = initSec > 0;
    this.initialMs = initSec * 1000;
    this.incrementMs = incSec * 1000;
    this.whiteMs = this.initialMs;
    this.blackMs = this.initialMs;
    this.activeSide = null;
    this.flaggedSide = null;
    this._emitTick();
    return this.getSnapshot();
  }

  start(activeSide = 'white') {
    this.stop();
    if (!this.enabled) {
      this._emitTick();
      return;
    }
    this.flaggedSide = null;
    this.activeSide = activeSide === 'black' ? 'black' : 'white';
    this._running = true;
    this._lastTimestamp = this.nowFn();
    this._emitTick();
    this._intervalId = setInterval(() => this._tick(), this.tickMs);
  }

  _updateElapsed() {
    if (!this._running || !this.activeSide || this._lastTimestamp === null) return false;
    const now = this.nowFn();
    const delta = Math.max(0, now - this._lastTimestamp);
    this._lastTimestamp = now;

    if (this.activeSide === 'white') {
      this.whiteMs = Math.max(0, this.whiteMs - delta);
      if (this.whiteMs <= 0) {
        this._handleFlag('white');
        return true;
      }
    } else {
      this.blackMs = Math.max(0, this.blackMs - delta);
      if (this.blackMs <= 0) {
        this._handleFlag('black');
        return true;
      }
    }
    return false;
  }

  _handleFlag(side) {
    this._clearTimer();
    this._running = false;
    this.activeSide = null;
    this.flaggedSide = side;
    this._lastTimestamp = null;
    this._emitTick();
    if (this.onFlag) {
      this.onFlag(side, this.getSnapshot());
    }
  }

  _tick() {
    if (!this._running) return;
    const flagged = this._updateElapsed();
    if (!flagged) {
      this._emitTick();
    }
  }

  switchTurn(completedSide) {
    if (!this.enabled || !this._running || this.flaggedSide) return false;
    const flagged = this._updateElapsed();
    if (flagged) return false;

    const side = completedSide === 'black' ? 'black' : 'white';
    if (this.incrementMs > 0) {
      if (side === 'white') this.whiteMs += this.incrementMs;
      else this.blackMs += this.incrementMs;
    }
    this.activeSide = side === 'white' ? 'black' : 'white';
    this._lastTimestamp = this.nowFn();
    this._emitTick();
    return true;
  }

  getRemainingMs(side) {
    if (!this.enabled) return Infinity;
    if (this._running && this.activeSide === side && this._lastTimestamp !== null) {
      const delta = Math.max(0, this.nowFn() - this._lastTimestamp);
      const base = side === 'white' ? this.whiteMs : this.blackMs;
      return Math.max(0, base - delta);
    }
    return side === 'white' ? this.whiteMs : this.blackMs;
  }

  _clearTimer() {
    if (this._intervalId !== null) {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }
  }

  stop() {
    this._clearTimer();
    this._running = false;
    this.activeSide = null;
    this._lastTimestamp = null;
  }

  _emitTick() {
    if (this.onTick) {
      this.onTick(this.getSnapshot());
    }
  }

  getSnapshot() {
    return {
      enabled: this.enabled,
      running: this._running,
      whiteMs: this.whiteMs,
      blackMs: this.blackMs,
      whiteText: formatClockMs(this.whiteMs),
      blackText: formatClockMs(this.blackMs),
      whiteLow: this.enabled && this.whiteMs > 0 && this.whiteMs < this.lowThresholdMs,
      blackLow: this.enabled && this.blackMs > 0 && this.blackMs < this.lowThresholdMs,
      activeSide: this.activeSide,
      flaggedSide: this.flaggedSide
    };
  }
}

export { ChessClock, formatClockMs };
