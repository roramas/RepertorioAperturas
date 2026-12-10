// shared/js/config.js — Constantes globales de interfaz, tableros, piezas y PGN (v1.1.4)
'use strict';

const APP_VERSION = '1.1.4';

const TAB_LABELS = {
  overview: 'Estadísticas de aprendizaje',
  replay: 'Catálogo de Variantes',
  variations: 'Adivina el Movimiento',
  reconstruction: 'Memorizar Variante',
  stockfish: 'Entrenar contra Stockfish',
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

const STOCKFISH_DIFFICULTY_LEVELS = {
  beginner:     { label: 'Principiante', skillLevel: 1,  depth: 4,    movetimeMs: 250  },
  intermediate: { label: 'Intermedio',   skillLevel: 6,  depth: 8,    movetimeMs: 450  },
  advanced:     { label: 'Avanzado',     skillLevel: 13, depth: 12,   movetimeMs: 750  },
  master:       { label: 'Maestro',      skillLevel: 20, depth: null, movetimeMs: 1200 }
};

const STOCKFISH_TIME_CONTROLS = {
  none:        { label: 'Sin reloj',  shortLabel: 'Sin reloj', initialSec: 0,   incrementSec: 0  },
  blitz_3_2:   { label: '3+2 Blitz',  shortLabel: '3+2',       initialSec: 180, incrementSec: 2  },
  blitz_5_3:   { label: '5+3 Blitz',  shortLabel: '5+3',       initialSec: 300, incrementSec: 3  },
  rapid_10_5:  { label: '10+5 Rápida', shortLabel: '10+5',     initialSec: 600, incrementSec: 5  },
  rapid_15_10: { label: '15+10 Rápida', shortLabel: '15+10',   initialSec: 900, incrementSec: 10 }
};

const STOCKFISH_CONFIG = {
  workerPath: '../shared/libs/stockfish/stockfish-19-lite-single.js',
  defaultDifficulty: 'intermediate',
  defaultTimeControl: 'none',
  skillLevel: STOCKFISH_DIFFICULTY_LEVELS.intermediate.skillLevel,
  movetimeMs: STOCKFISH_DIFFICULTY_LEVELS.intermediate.movetimeMs,
  initTimeoutMs: 15000
};

const STOCKFISH_STATUS_LABELS = {
  userTurn: 'Tu turno',
  thinking: 'Stockfish está pensando...',
  engineTurn: 'Turno de Stockfish',
  finished: 'Entrenamiento terminado'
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
  PRACTICE_DEFAULTS,
  STOCKFISH_DIFFICULTY_LEVELS,
  STOCKFISH_TIME_CONTROLS,
  STOCKFISH_CONFIG,
  STOCKFISH_STATUS_LABELS
};