// shared/js/config.js — Constantes globales de interfaz, tableros, piezas y PGN (v1.0.0)
'use strict';

const APP_VERSION = '1.0.0';

const TAB_LABELS = {
  overview: 'Resumen',
  replay: 'Catálogo de Variantes',
  variations: 'Adivina el Movimiento',
  reconstruction: 'Memorizar Variante',
  daily: 'Plan Diario',
  progress: 'Progreso'
};

const PIECE_NAMES_ES = {
  k: 'Rey',
  q: 'Dama',
  r: 'Torre',
  b: 'Alfil',
  n: 'Caballo',
  p: 'Peón'
};

const BOARD_THEMES = {
  classic: { label: 'Clásico (Madera)', light: '#f0d9b5', dark: '#b58863' },
  gray:    { label: 'Gris (Lichess)',   light: '#dee3e6', dark: '#8ca2ad' },
  green:   { label: 'Verde (Chess.com)', light: '#eeeed2', dark: '#769656' }
};

const UI_THEMES = {
  light: { label: 'Claro' },
  dark:  { label: 'Oscuro' }
};

const UI_THEME_STORAGE_KEY = 'chess_sys_ui_theme';

const PIECE_SETS = {
  'merida-shadow': { label: 'Merida Shadow', ext: 'png' },
  'merida-new':    { label: 'Merida Vector', ext: 'svg' },
  'alpha':         { label: 'Alpha',         ext: 'svg' },
  'chessmonk':     { label: 'Chessmonk',     ext: 'svg' },
  'leipzig':       { label: 'Leipzig',       ext: 'svg' }
};

const PGN_NAG_SYMBOLS = {
  1: '!',
  2: '?',
  3: '!!',
  4: '??',
  5: '!?',
  6: '?!',
  7: '□',
  8: '□',
  10: '=',
  11: '=',
  13: '∞',
  14: '⩲',
  15: '⩱',
  16: '±',
  17: '∓',
  18: '+-',
  19: '-+',
  22: '⟳',
  32: '⟳',
  36: '→',
  40: '↑',
  132: '⇆'
};

const BOARD_ARROW_COLORS = {
  default: 'rgba(180, 83, 9, 0.55)',
  green:   'rgba(21, 128, 61, 0.65)',
  blue:    'rgba(29, 78, 216, 0.65)',
  gray:    'rgba(100, 116, 139, 0.65)',
  orange:  'rgba(217, 119, 6, 0.65)',
  yellow:  'rgba(217, 119, 6, 0.68)',
  red:     'rgba(185, 28, 28, 0.65)',
  purple:  'rgba(109, 40, 217, 0.65)',
  threat:  'rgba(126, 34, 206, 0.72)'
};

const BOARD_SOLID_COLORS = {
  green:  'rgba(22, 132, 68, 0.86)',
  blue:   'rgba(29, 78, 216, 0.86)',
  gray:   'rgba(71, 85, 105, 0.86)',
  orange: 'rgba(217, 119, 6, 0.88)',
  yellow: 'rgba(217, 145, 0, 0.90)',
  red:    'rgba(185, 28, 28, 0.86)',
  purple: 'rgba(109, 40, 217, 0.88)',
  threat: 'rgba(126, 34, 206, 0.90)'
};

const PRACTICE_DEFAULTS = {
  recallTarget: 10,
  dailyVarCount: 1,
  defaultDrillSkip: 2
};

export {
  APP_VERSION,
  TAB_LABELS,
  PIECE_NAMES_ES,
  BOARD_THEMES,
  UI_THEMES,
  UI_THEME_STORAGE_KEY,
  PIECE_SETS,
  PGN_NAG_SYMBOLS,
  BOARD_ARROW_COLORS,
  BOARD_SOLID_COLORS,
  PRACTICE_DEFAULTS
};