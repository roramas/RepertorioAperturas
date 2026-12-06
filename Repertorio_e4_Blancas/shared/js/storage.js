// shared/js/storage.js — Persistencia local, configuración y utilidades de partida (v1.0.0)
'use strict';

import {
  TAB_LABELS,
  PIECE_NAMES_ES,
  BOARD_THEMES,
  UI_THEMES,
  UI_THEME_STORAGE_KEY,
  PIECE_SETS,
  PRACTICE_DEFAULTS
} from './config.js';

import {
  formatSan,
  normalizeSan as norm,
  chessAt,
  getLegalDestsMap,
  findMoveDetailsForSan,
  moveMatchesExpected
} from './chess_utils.js';

function fmtSan(san) {
  return formatSan(san, getNotationLang());
}

const SK = 'chess_sys_es_' + (typeof OPENING_DATA !== 'undefined' && OPENING_DATA?.shortCode ? OPENING_DATA.shortCode : 'default');

function defaultRepertoireSide() {
  const side = typeof OPENING_DATA !== 'undefined' ? OPENING_DATA?.playerSide : 'black';
  return String(side || 'black').trim().toLowerCase() === 'white' ? 'white' : 'black';
}

function getSharedUiThemePref() {
  try {
    const shared = localStorage.getItem(UI_THEME_STORAGE_KEY);
    if (shared && UI_THEMES[shared]) return shared;
  } catch {}
  return 'light';
}

function blankData() {
  return {
    varStats: {},
    posStats: {},
    recallResults: {},
    rcResults: {},
    streak: 0,
    lastPlay: null,
    totalDrills: 0,
    totalCorrect: 0,
    daysDone: {},
    tasksDone: {},
    settings: {
      side: defaultRepertoireSide(),
      sideCustomized: false,
      notationLang: 'es',
      drawingEnabled: true,
      boardTheme: 'classic',
      pieceSet: 'merida-shadow',
      uiTheme: getSharedUiThemePref()
    },
    checklist: {},
    dailyPerf: {}
  };
}

function loadData() {
  try {
    const r = localStorage.getItem(SK);
    if (!r) return blankData();
    const parsed = JSON.parse(r);
    if (parsed && typeof parsed === 'object') {
      delete parsed.quizResults;
      const merged = { ...blankData(), ...parsed };
      merged.settings = { ...blankData().settings, ...(parsed.settings || {}) };
      return merged;
    }
    return blankData();
  } catch {
    return blankData();
  }
}

function saveData(d) {
  try { localStorage.setItem(SK, JSON.stringify(d)); } catch {}
}

function formatLocalDayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function dayKeyNow() { return formatLocalDayKey(new Date()); }

function getVariantMasteryPct(d, varIdx) {
  const s = (d.varStats && d.varStats[varIdx]) || {};
  if (s.mastered || (d.checklist && d.checklist[varIdx])) return 100;
  const rc = d.rcResults && d.rcResults[varIdx];
  const rr = d.recallResults && d.recallResults[varIdx];
  const rcPct = rc ? Number(rc.pct || 0) : 0;
  const rrPct = (rr && rr.total > 0) ? Math.round((rr.correct || 0) / rr.total * 100) : 0;
  const attPct = (s.att > 0) ? Math.round((s.ok || 0) / s.att * 100) : 0;
  return Math.max(rcPct, rrPct, attPct);
}

function masteredCountFromData(d) {
  const vars = OPENING_DATA.variations.length;
  let mast = 0;
  for (let i = 0; i < vars; i++) {
    const s = d.varStats && d.varStats[i];
    if ((s && s.mastered) || (d.checklist && d.checklist[i])) mast++;
  }
  return mast;
}

function touchDailyPerf(d) {
  if (!d.dailyPerf) d.dailyPerf = {};
  const k = dayKeyNow();
  if (!d.dailyPerf[k]) d.dailyPerf[k] = { att: 0, ok: 0, mastered: masteredCountFromData(d) };
  return k;
}

function recordResult(vi, mi, ok) {
  const d = loadData();
  const vk = String(vi), pk = `${vi}:${mi}`;
  if (!d.posStats[pk]) d.posStats[pk] = { att: 0, ok: 0 };
  d.posStats[pk].att++; if (ok) d.posStats[pk].ok++;
  if (!d.varStats[vk]) d.varStats[vk] = { att: 0, ok: 0, mastered: false };
  d.varStats[vk].att++; if (ok) d.varStats[vk].ok++;
  d.totalDrills = (d.totalDrills || 0) + 1;
  if (ok) d.totalCorrect = (d.totalCorrect || 0) + 1;
  const k = touchDailyPerf(d);
  d.dailyPerf[k].att++;
  if (ok) d.dailyPerf[k].ok++;
  d.dailyPerf[k].mastered = masteredCountFromData(d);
  saveData(d);
}

function markMastered(vi) {
  const d = loadData();
  if (!d.varStats[vi]) d.varStats[vi] = { att: 0, ok: 0, mastered: false };
  d.varStats[vi].mastered = true;
  const k = touchDailyPerf(d);
  d.dailyPerf[k].mastered = masteredCountFromData(d);
  saveData(d);
}

function updateStreak() {
  const d = loadData();
  const now = new Date();
  const todayKey = formatLocalDayKey(now);
  const todayLegacy = now.toDateString();
  if (d.lastPlay === todayKey || d.lastPlay === todayLegacy) return;
  const yestDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yestKey = formatLocalDayKey(yestDate);
  const yestLegacy = yestDate.toDateString();
  d.streak = (d.lastPlay === yestKey || d.lastPlay === yestLegacy) ? (d.streak || 0) + 1 : 1;
  d.lastPlay = todayKey;
  saveData(d);
  const el = document.getElementById('h-streak');
  if (el) el.textContent = d.streak;
}

function userSide() {
  const s = loadData().settings;
  if (s && s.sideCustomized && (s.side === 'white' || s.side === 'black')) {
    return s.side;
  }
  return defaultRepertoireSide();
}

function getNotationLang() {
  return loadData().settings?.notationLang || 'es';
}

function getBoardTheme() {
  const theme = loadData().settings?.boardTheme || 'classic';
  return BOARD_THEMES[theme] ? theme : 'classic';
}

function getPieceSet() {
  const set = loadData().settings?.pieceSet || 'merida-shadow';
  return PIECE_SETS[set] ? set : 'merida-shadow';
}

function getPieceImageUrl(color, type) {
  const setKey = getPieceSet();
  const meta = PIECE_SETS[setKey] || PIECE_SETS['merida-shadow'];
  return `../shared/pieces/${setKey}/${color}${type}.${meta.ext}`;
}

function getUiTheme() {
  try {
    const shared = localStorage.getItem(UI_THEME_STORAGE_KEY);
    if (shared && UI_THEMES[shared]) return shared;
  } catch {}
  const theme = loadData().settings?.uiTheme || 'light';
  return UI_THEMES[theme] ? theme : 'light';
}

function saveUiThemeShared(themeKey) {
  const safeKey = UI_THEMES[themeKey] ? themeKey : 'light';
  try {
    localStorage.setItem(UI_THEME_STORAGE_KEY, safeKey);
  } catch {}
  return safeKey;
}

function applyUiThemeToDom(themeKey = null) {
  const key = UI_THEMES[themeKey] ? themeKey : getUiTheme();
  document.documentElement.setAttribute('data-ui-theme', key);
  return key;
}

function applyBoardThemeToDom(themeKey = null) {
  const key = BOARD_THEMES[themeKey] ? themeKey : getBoardTheme();
  document.documentElement.setAttribute('data-board-theme', key);
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function randVarIdx() { return Math.floor(Math.random() * OPENING_DATA.variations.length); }
function getDrillSkip() { return OPENING_DATA.drillSkipFirstN ?? PRACTICE_DEFAULTS.defaultDrillSkip; }
function naturalCmp(a, b) { return String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' }); }
function naturalVarOrder() { return OPENING_DATA.variations.map((v, i) => ({ i, n: v.name })).sort((a, b) => naturalCmp(a.n, b.n)); }

function isBoardDrawingEnabled() {
  const s = loadData().settings;
  return s && typeof s.drawingEnabled === 'boolean' ? s.drawingEnabled : true;
}

export {
  BOARD_THEMES,
  UI_THEMES,
  UI_THEME_STORAGE_KEY,
  PIECE_SETS,
  isBoardDrawingEnabled,
  TAB_LABELS,
  PIECE_NAMES_ES,
  fmtSan,
  chessAt,
  getLegalDestsMap,
  findMoveDetailsForSan,
  SK,
  loadData,
  defaultRepertoireSide,
  blankData,
  saveData,
  dayKeyNow,
  getVariantMasteryPct,
  masteredCountFromData,
  touchDailyPerf,
  recordResult,
  markMastered,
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
  norm,
  moveMatchesExpected,
  shuffle,
  randVarIdx,
  getDrillSkip,
  naturalCmp,
  naturalVarOrder
};