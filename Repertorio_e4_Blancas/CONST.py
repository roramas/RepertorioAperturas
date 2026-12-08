#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CONST.py — Constantes globales y rutas centralizadas (v1.1.1)
=============================================================
Única fuente de verdad para los scripts Python del Entrenador de Aperturas:
- `iniciar_servidor_local.py`
- `build_opening_data.py`
- `generar_indice.py`
- `verificar_proyecto.py`
"""

from __future__ import annotations

import re
from pathlib import Path

# ---------------------------------------------------------------------------
# Rutas principales del proyecto
# ---------------------------------------------------------------------------
ROOT_DIR: Path = Path(__file__).resolve().parent
VERSION_FILE: Path = ROOT_DIR / "version.txt"
LOG_FILE: Path = ROOT_DIR / "servidor.log"
ROOT_INDEX_FILE: Path = ROOT_DIR / "index.html"

SHARED_DIR: Path = ROOT_DIR / "shared"
ECO_CATALOG_FILE: Path = SHARED_DIR / "eco" / "eco.json"
SHARED_IMG_DIR: Path = SHARED_DIR / "imgs"
SHARED_PIECES_DIR: Path = SHARED_DIR / "pieces"

# ---------------------------------------------------------------------------
# Versión de la aplicación
# ---------------------------------------------------------------------------
FALLBACK_VERSION: str = "1.1.1"


def get_app_version() -> str:
    """Lee la versión actual desde `version.txt` en la raíz del proyecto."""
    if VERSION_FILE.is_file():
        raw = VERSION_FILE.read_text(encoding="utf-8-sig").strip()
        match = re.search(r"(\d+\.\d+(?:\.\d+)?)", raw)
        if match:
            return match.group(1)
    return FALLBACK_VERSION


APP_VERSION: str = get_app_version()

# ---------------------------------------------------------------------------
# Parámetros del servidor local y visualización
# ---------------------------------------------------------------------------
DEFAULT_HOST: str = "127.0.0.1"
DEFAULT_PORT: int = 8000
WINDOW_WIDTH: int = 1800
WINDOW_HEIGHT: int = 1600

CHROMIUM_BINARIES: tuple[str, ...] = (
    "brave-browser",
    "brave",
    "google-chrome",
    "google-chrome-stable",
    "chromium",
    "chromium-browser",
    "microsoft-edge",
)

HTTP_EXTENSIONS_MAP: dict[str, str] = {
    ".wasm": "application/wasm",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".pgn": "text/plain; charset=utf-8",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".png": "image/png",
}

# ---------------------------------------------------------------------------
# Estructura de cada carpeta de apertura y compilación PGN
# ---------------------------------------------------------------------------
VARIATIONS_REL_DIR: Path = Path("pgn") / "variations"
SUMMARY_REL_FILE: Path = VARIATIONS_REL_DIR / "resumen_apertura.txt"
CONFIG_REL_DIR: Path = Path("config")
APERTURA_JSON_REL_FILE: Path = CONFIG_REL_DIR / "apertura.json"
OUTPUT_JS_FILENAME: str = "opening_data.js"
WDL_FILENAME: str = "wdl_analysis.json"

DEFAULT_DRILL_SKIP_FIRST_N: int = 2
DEFAULT_OPENING_ORDER: int = 99
DEFAULT_FEN_START: str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"

PGN_BRUSH_MAP: dict[str, str] = {
    "G": "green",
    "R": "red",
    "Y": "yellow",
    "B": "blue",
}

PGN_NAME_HEADERS: tuple[str, ...] = (
    "Variant",
    "Variation",
    "Black",
    "Opening",
    "Event",
)

IGNORED_PGN_HEADER_VALUES: set[str] = {"?", "-", "Unknown", "NN", ""}

# ---------------------------------------------------------------------------
# Estándares de activos compartidos y reglas de auditoría
# ---------------------------------------------------------------------------
EXCLUDED_ROOT_DIRS: set[str] = {"shared", "docs", "scripts", "tests", "__pycache__"}

PIECE_CODES: tuple[str, ...] = tuple(
    f"{color}{piece}"
    for color in ("w", "b")
    for piece in ("p", "n", "b", "r", "q", "k")
)

PIECE_SETS_SPEC: dict[str, str] = {
    "merida-shadow": "png",
    "merida-new": "svg",
    "chessmonk": "svg",
    "leipzig": "svg",
}

REQUIRED_SHARED_FILES: tuple[str, ...] = (
    "shared/eco/eco.json",
    "shared/css/blast.css",
    "shared/css/styles.css",
    "shared/libs/chess.js",
    "shared/libs/stockfish/stockfish-19-lite-single.js",
    "shared/libs/stockfish/stockfish-19-lite-single.wasm",
    "shared/libs/stockfish/LICENSE",
    "shared/js/config.js",
    "shared/js/chess_utils.js",
    "shared/js/board.js",
    "shared/js/jca.js",
    "shared/js/pgn.js",
    "shared/js/game_viewer.js",
    "shared/js/chess_clock.js",
    "shared/js/stockfish_engine.js",
    "shared/js/stockfish_session.js",
    "shared/js/storage.js",
    "shared/js/app.js",
)

DECOUPLED_CORE_JS_FILES: tuple[str, ...] = (
    "shared/js/config.js",
    "shared/js/chess_utils.js",
    "shared/js/board.js",
    "shared/js/jca.js",
    "shared/js/pgn.js",
    "shared/js/game_viewer.js",
    "shared/js/chess_clock.js",
    "shared/js/stockfish_engine.js",
    "shared/js/stockfish_session.js",
)

REQUIRED_OPENING_FILES: tuple[str, ...] = (
    "pgn/variations/resumen_apertura.txt",
    "config/apertura.json",
    "index.html",
    "opening_data.js",
)

FORBIDDEN_HTML_PATTERNS: tuple[str, ...] = (
    "unpkg.com",
    "jsdelivr.net",
    "cdnjs.cloudflare.com",
    "fonts.googleapis.com",
    "fonts.gstatic.com",
    "local_engine.js",
)

OBSOLETE_PATTERNS: tuple[str, ...] = (
    "*.csv",
    "opening_meta.js",
    "opening_config.json",
    "local_engine.js",
    "HOWTO_OFFLINE.txt",
    "INICIAR_ENTRENADOR.bat",
    "INICIAR_INDICE.bat",
)
