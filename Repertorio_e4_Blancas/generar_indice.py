#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
generar_indice.py (v1.1.3)
==========================
Genera el índice global (`index.html`) detectando subcarpetas que contengan
`index.html` y `opening_data.js`, usando las constantes de `CONST.py`, con
diagramas de tablero a escala (`coverFen`) para cada apertura.
"""
from __future__ import annotations

import html
import json
import re
from pathlib import Path
from typing import Any

import CONST


def read_json_dict(path: Path) -> dict[str, Any]:
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig"))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        print(f"[AVISO] No se pudo leer {path}")
        return {}


def read_opening_data_summary(path: Path) -> dict[str, Any]:
    if not path.is_file():
        return {}
    try:
        raw = path.read_text(encoding="utf-8-sig")
        match = re.search(r"const\s+OPENING_DATA\s*=\s*(\{[\s\S]*\})\s*;\s*$", raw)
        if not match:
            return {}
        data = json.loads(match.group(1))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def format_eco_range(eco_codes: list[str]) -> str:
    clean = sorted({str(c).strip() for c in eco_codes if str(c).strip()})
    if not clean:
        return ""
    if len(clean) == 1:
        return clean[0]
    return f"{clean[0]}–{clean[-1]}"


def discover_openings() -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = []
    seen_folders: set[str] = set()
    seen_titles: dict[str, str] = {}

    for folder in sorted(CONST.ROOT_DIR.iterdir(), key=lambda p: p.name.casefold()):
        if not folder.is_dir() or folder.name.startswith((".", "_")) or folder.name in CONST.EXCLUDED_ROOT_DIRS:
            continue
        if folder.name in seen_folders:
            continue
        if not (folder / "index.html").is_file():
            continue
        if not (folder / CONST.OUTPUT_JS_FILENAME).is_file():
            print(f"[AVISO] {folder.name} tiene index.html pero falta {CONST.OUTPUT_JS_FILENAME}; se omitirá.")
            continue

        seen_folders.add(folder.name)
        cfg = read_json_dict(folder / CONST.APERTURA_JSON_REL_FILE)
        compiled = read_opening_data_summary(folder / CONST.OUTPUT_JS_FILENAME)

        name = str(cfg.get("name") or compiled.get("name") or folder.name).strip()
        eco = str(cfg.get("eco") or format_eco_range(compiled.get("ecoCodes") or [])).strip()
        description = str(
            cfg.get("description")
            or (compiled.get("summary") or {}).get("subtitulo")
            or "Módulo interactivo de estudio y práctica de esta apertura."
        ).strip()
        cover_fen = str(
            cfg.get("coverFen")
            or compiled.get("coverFen")
            or CONST.DEFAULT_FEN_START
        ).strip()
        player_side = str(
            cfg.get("playerSide")
            or compiled.get("playerSide")
            or "White"
        ).strip()

        title_key = name.casefold()
        if title_key in seen_titles:
            print(
                f"[AVISO] Apertura duplicada detectada: '{name}' en carpeta '{folder.name}' "
                f"(ya registrada desde '{seen_titles[title_key]}'). Se omitirá el duplicado."
            )
            continue
        seen_titles[title_key] = folder.name

        raw_order = cfg.get("order", 9999)
        try:
            order = int(raw_order)
        except (TypeError, ValueError):
            order = 9999

        result.append({
            "folder": folder.name,
            "name": name,
            "eco": eco,
            "description": description,
            "coverFen": cover_fen,
            "playerSide": player_side,
            "order": order,
        })
    return sorted(result, key=lambda x: (x["order"], x["name"].casefold()))


def _parse_fen_grid(fen: str) -> list[list[str]]:
    """Convierte el campo de colocación de piezas de un FEN en una matriz 8x8."""
    placement = (fen or "").strip().split()[0] if (fen or "").strip() else ""
    ranks = placement.split("/") if placement else []
    if len(ranks) != 8:
        ranks = CONST.DEFAULT_FEN_START.split()[0].split("/")

    grid: list[list[str]] = []
    valid_pieces = set("pnbrqkPNBRQK")
    for rank_str in ranks:
        row: list[str] = []
        for ch in rank_str:
            if ch.isdigit():
                row.extend([""] * int(ch))
            elif ch in valid_pieces:
                row.append(ch)
            else:
                return _parse_fen_grid(CONST.DEFAULT_FEN_START)
        if len(row) != 8:
            return _parse_fen_grid(CONST.DEFAULT_FEN_START)
        grid.append(row)
    return grid


def render_mini_board_html(
    fen: str,
    flipped: bool = False,
    pieces_base: str = "./shared/pieces/merida-new",
) -> str:
    """Genera el HTML estático de un diagrama de tablero 8x8 a escala sin JS en tiempo de ejecución."""
    grid = _parse_fen_grid(fen)
    row_indices = range(7, -1, -1) if flipped else range(8)
    col_indices = range(7, -1, -1) if flipped else range(8)
    base = pieces_base.rstrip("/")

    cells: list[str] = []
    for r in row_indices:
        for c in col_indices:
            sq_cls = "mb-light" if (r + c) % 2 == 0 else "mb-dark"
            piece = grid[r][c]
            if piece:
                color = "w" if piece.isupper() else "b"
                ptype = piece.lower()
                img_src = html.escape(f"{base}/{color}{ptype}.svg", quote=True)
                inner = f'<img src="{img_src}" alt="" loading="lazy" decoding="async">'
            else:
                inner = ""
            cells.append(f'<span class="mb-sq {sq_cls}">{inner}</span>')

    return '<div class="mini-board" aria-hidden="true">' + "".join(cells) + "</div>"


def build_html(openings: list[dict[str, Any]]) -> str:
    ver = html.escape(CONST.APP_VERSION)
    cards: list[str] = []
    for item in openings:
        folder = html.escape(item["folder"], quote=True)
        name = html.escape(item["name"])
        eco = html.escape(item["eco"])
        description = html.escape(item["description"])
        eco_badge = f'<span class="eco-badge">{eco}</span>' if eco else ""
        cover_fen = str(item.get("coverFen") or CONST.DEFAULT_FEN_START)
        side_raw = str(item.get("playerSide") or "White").strip().casefold()
        flipped = side_raw in {"black", "b", "negra", "negras"}
        mini_board = render_mini_board_html(cover_fen, flipped=flipped)

        cards.append(f'''
        <article class="opening-card">
          <a class="card-diagram" href="./{folder}/index.html" tabindex="-1" aria-hidden="true">
            {mini_board}
          </a>
          <div class="card-content">
            <div class="card-title-row">
              <h2>{name}</h2>
              {eco_badge}
            </div>
            <p>{description}</p>
            <a class="open-link" href="./{folder}/index.html">
              Estudiar/entrenar <span aria-hidden="true">→</span>
            </a>
          </div>
        </article>''')

    if cards:
        content = '<div class="opening-grid">' + "\n".join(cards) + "</div>"
    else:
        content = '''
        <div class="empty-state">
          <div class="empty-icon">♙</div>
          <h2>Aún no hay aperturas disponibles</h2>
          <p>Agrega una subcarpeta con <code>index.html</code> y <code>opening_data.js</code> y ejecuta <code>python generar_indice.py</code>.</p>
        </div>'''

    return f'''<!doctype html>
<html lang="es" translate="no">
<head>
<meta charset="utf-8">
<meta name="google" content="notranslate">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="Índice de aperturas disponibles.">
<title>Catálogo de Aperturas · v{ver}</title>
<link rel="icon" href="./shared/imgs/favicon.ico">
<link rel="icon" type="image/png" sizes="32x32" href="./shared/imgs/favicon-32.png">
<link rel="icon" type="image/png" sizes="16x16" href="./shared/imgs/favicon-16.png">
<link rel="stylesheet" href="./shared/css/blast.css">
<script>
(function(){{try{{var t=localStorage.getItem('chess_sys_ui_theme');document.documentElement.setAttribute('data-ui-theme',t==='dark'?'dark':'light');}}catch(e){{document.documentElement.setAttribute('data-ui-theme','light');}}}})();
</script>
<style>
:root,
:root[data-ui-theme="light"] {{
  --bg: #fcf9f4;
  --surface: #ffffff;
  --surface-low: #f6f3ee;
  --text: #1c1c19;
  --text-muted: #45464d;
  --text-faint: #76777d;
  --navy: #0F172A;
  --navy-hover: #0045ab;
  --gold: #B45309;
  --gold-dim: rgba(180, 83, 9, 0.12);
  --crimson: #ab1300;
  --border: rgba(15, 23, 42, 0.12);
  --border-med: rgba(15, 23, 42, 0.20);
  --shadow-sm: 0 1px 3px rgba(15, 23, 42, 0.05);
  --shadow: 0 8px 22px rgba(15, 23, 42, 0.08);
  --cta-bg: #2C3E50;
  --rule-bg: #2c3e50;
}}
:root[data-ui-theme="dark"] {{
  --bg: #0f172a;
  --surface: #1e293b;
  --surface-low: #162032;
  --text: #f1f5f9;
  --text-muted: #cbd5e1;
  --text-faint: #94a3b8;
  --navy: #e2e8f0;
  --navy-hover: #1d4ed8;
  --gold: #f59e0b;
  --gold-dim: rgba(245, 158, 11, 0.18);
  --crimson: #f87171;
  --border: rgba(148, 163, 184, 0.18);
  --border-med: rgba(148, 163, 184, 0.28);
  --shadow-sm: 0 1px 3px rgba(2, 6, 23, 0.35);
  --shadow: 0 8px 22px rgba(2, 6, 23, 0.45);
  --cta-bg: #2563eb;
  --rule-bg: #3b82f6;
}}
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
body {{
  min-height: 100vh;
  font-family: Arial, Helvetica, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.55;
}}
.topbar-strip {{
  height: 48px;
  background: var(--surface);
  border-bottom: 1px solid var(--border-med);
  box-shadow: var(--shadow-sm);
  display: flex;
  align-items: center;
  padding: 0 28px;
}}
.topbar-strip-inner {{
  width: min(1120px, 100%);
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-faint);
}}
.topbar-strip-inner strong {{ color: var(--navy); }}
.page {{ width: min(1120px, 92%); margin: 0 auto; padding: 34px 0 36px; }}
header {{ margin-bottom: 26px; }}
.catalog-header-brand {{
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}}
.catalog-logo-wrap {{
  display: inline-flex;
  align-items: center;
  border-radius: 8px;
}}
.catalog-logo {{
  width: auto;
  max-width: 240px;
  height: 58px;
  display: block;
  object-fit: contain;
}}
:root[data-ui-theme="dark"] .catalog-logo-wrap {{
  background: #f8fafc;
  padding: 6px 12px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  box-shadow: 0 2px 10px rgba(2, 6, 23, 0.35);
}}
.eyebrow {{
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--crimson);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  margin-bottom: 6px;
}}
.eyebrow::before {{
  content: '';
  display: block;
  width: 16px;
  height: 1px;
  background: var(--gold);
}}
h1 {{
  font-size: clamp(24px, 3.6vw, 34px);
  line-height: 1.15;
  font-weight: 700;
  color: var(--navy);
  letter-spacing: -0.015em;
}}
.title-rule {{
  width: 72px;
  height: 3px;
  background: var(--rule-bg);
  margin: 10px 0 14px;
  border-radius: 999px;
}}
.intro-banner {{
  background: var(--surface);
  border: 1px solid var(--border-med);
  border-left: 3px solid var(--navy);
  border-radius: 0 6px 6px 0;
  padding: 14px 18px;
  box-shadow: var(--shadow-sm);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}}
.intro {{
  max-width: 720px;
  color: var(--text-muted);
  font-size: 13.5px;
  line-height: 1.55;
}}
.count {{
  display: inline-block;
  padding: 5px 12px;
  border: 1px solid rgba(15, 23, 42, 0.15);
  border-radius: 999px;
  background: var(--surface-low);
  color: var(--navy);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  white-space: nowrap;
}}
.opening-grid {{
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr));
  gap: 18px;
}}
.opening-card {{
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 18px;
  border: 1px solid var(--border-med);
  border-left: 3px solid var(--navy);
  border-radius: 8px;
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  transition: transform 0.14s ease, box-shadow 0.14s ease, border-left-color 0.14s ease;
}}
.opening-card:hover {{
  transform: translateY(-2px);
  box-shadow: var(--shadow);
  border-left-color: var(--crimson);
}}
.card-diagram {{
  flex: 0 0 132px;
  width: 132px;
  height: 132px;
  display: block;
  text-decoration: none;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid var(--border-med);
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.14);
  transition: transform 0.14s ease;
}}
.opening-card:hover .card-diagram {{
  transform: scale(1.02);
}}
.mini-board {{
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  grid-template-rows: repeat(8, 1fr);
  user-select: none;
}}
.mb-sq {{
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}}
.mb-light {{ background: #f0d9b5; }}
.mb-dark {{ background: #b58863; }}
.mb-sq img {{
  width: 92%;
  height: 92%;
  object-fit: contain;
  display: block;
  pointer-events: none;
  user-select: none;
}}
.card-content {{
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}}
@media (max-width: 560px) {{
  .opening-card {{
    flex-direction: column;
    align-items: flex-start;
    gap: 14px;
  }}
  .card-diagram {{
    flex: 0 0 auto;
    width: 120px;
    height: 120px;
  }}
}}
.card-title-row {{
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}}
h2 {{
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--navy);
}}
.eco-badge {{
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--gold-dim);
  color: var(--gold);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  white-space: nowrap;
}}
.card-content p {{
  min-height: 40px;
  margin: 0 0 14px;
  color: var(--text-muted);
  font-size: 13px;
  line-height: 1.5;
}}
.open-link {{
  display: inline-flex;
  gap: 6px;
  align-items: center;
  padding: 10px 16px;
  min-height: 44px;
  min-width: 44px;
  border-radius: 6px;
  background: var(--cta-bg);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  text-decoration: none;
  transition: background 0.12s ease;
}}
.open-link:hover {{ background: var(--navy-hover); }}
.theme-toggle-btn {{
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--border-med);
  background: var(--surface-low);
  color: var(--navy);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
}}
.theme-toggle-btn:hover {{ border-color: var(--navy); }}
.empty-state {{
  max-width: 650px;
  margin: 30px auto;
  padding: 30px;
  border: 1px dashed var(--border-med);
  border-radius: 10px;
  background: var(--surface);
  text-align: center;
  color: var(--text-muted);
}}
.empty-icon {{ color: var(--gold); font-size: 40px; margin-bottom: 8px; }}
footer {{
  margin-top: 40px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  color: var(--text-faint);
  text-align: center;
  font-size: 11px;
}}
code {{ color: var(--gold); font-weight: 700; }}
</style>
</head>
<body>
<div class="topbar-strip">
  <div class="topbar-strip-inner">
    <span>Sistema de entrenamiento: Aperturas v{ver}</span>
    <div style="display:flex;align-items:center;gap:12px">
      <button type="button" class="theme-toggle-btn" id="catalog-theme-toggle" aria-label="Alternar tema Claro u Oscuro">☾ Oscuro</button>
      <strong>Índice General</strong>
    </div>
  </div>
</div>
<main class="page">
<header>
  <div class="catalog-header-brand">
    <div class="catalog-logo-wrap">
      <img class="catalog-logo" src="./shared/imgs/entrenador_aperturas_logo.png" alt="Entrenador de Aperturas">
    </div>
  </div>
  <h1>Catálogo de Aperturas</h1>
  <div class="title-rule"></div>
  <div class="intro-banner">
    <p class="intro">Selecciona una apertura para empezar a estudiarla. Cada módulo de apertura conserva sus ejercicios, análisis y progreso.</p>
    <div class="count">{len(openings)} apertura(es) disponible(s)</div>
  </div>
</header>
{content}
<footer>Entrenador de Aperturas v{ver}</footer>
</main>
<script>
(function(){{
  var btn = document.getElementById('catalog-theme-toggle');
  if (!btn) return;
  function syncBtn() {{
    var isDark = document.documentElement.getAttribute('data-ui-theme') === 'dark';
    btn.textContent = isDark ? '☀ Claro' : '☾ Oscuro';
    btn.title = isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro';
  }}
  btn.addEventListener('click', function() {{
    var next = document.documentElement.getAttribute('data-ui-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-ui-theme', next);
    try {{ localStorage.setItem('chess_sys_ui_theme', next); }} catch (e) {{}}
    syncBtn();
  }});
  syncBtn();
}})();
</script>
</body>
</html>'''


def main() -> None:
    openings = discover_openings()
    CONST.ROOT_INDEX_FILE.write_text(build_html(openings), encoding="utf-8")
    print(f"Índice generado: {CONST.ROOT_INDEX_FILE}")
    print(f"Aperturas encontradas: {len(openings)}")
    for item in openings:
        eco_str = f" [{item['eco']}]" if item["eco"] else ""
        print(f" - {item['name']}{eco_str} -> {item['folder']}/index.html")


if __name__ == "__main__":
    main()
