#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
build_opening_data.py (v1.1.3 - Script Maestro Único en la Raíz)
================================================================
Compila los repertorios PGN de una apertura específica o de todas las
subcarpetas de apertura del proyecto usando las constantes de `CONST.py`:
- Lee metadatos en español desde `<apertura>/pgn/variations/resumen_apertura.txt`
  (incluyendo `[FEN_PORTADA]` / `[JUGADAS_PORTADA]` opcionales).
- Procesa el PGN multiparida de `<apertura>/pgn/variations/*.pgn`.
- Clasifica códigos ECO y nombres oficiales desde `shared/eco/eco.json`.
- Extrae flechas `[%cal]`, círculos `[%csl]` y números circulados `[%cnl]`.
- Calcula `coverFen` (diagrama representativo de la apertura) y `previewFen` / `previewPly`
  (diagrama de bifurcación de cada variante).
- Genera `<apertura>/opening_data.js` y `<apertura>/config/apertura.json`.

Uso:
    python build_opening_data.py                     # Compila todas las aperturas
    python build_opening_data.py defensa_alekhine    # Compila una apertura específica
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

try:
    import chess
    import chess.pgn
except ImportError as exc:
    raise SystemExit(
        "Falta la dependencia python-chess. Instálala con: "
        "python -m pip install -r requirements.txt"
    ) from exc

import CONST


def slugify(text: str) -> str:
    """Genera un identificador seguro (shortCode) a partir del nombre de la apertura."""
    normalized = unicodedata.normalize("NFKD", (text or "").strip().lower())
    ascii_only = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    slug = re.sub(r"[^a-z0-9]+", "_", ascii_only).strip("_")
    return slug or "opening"


def normalize_fen_key(fen: str) -> str:
    """Normaliza un FEN conservando los primeros 4 campos (tablero, turno, enroque, al paso)."""
    parts = (fen or "").strip().split()
    return " ".join(parts[:4]) if len(parts) >= 4 else (fen or "").strip()


def normalize_moves_key(moves_text: str) -> str:
    """Normaliza una secuencia PGN eliminando números de jugada para comparación exacta."""
    tokens = re.sub(r"\d+\.(?:\.\.)?", "", moves_text or "").split()
    return " ".join(tok.strip() for tok in tokens if tok.strip())


def clean_pgn_comment(raw_comment: str) -> str:
    """Limpia etiquetas propietarias tipo @@StartBracket@@ o @@StartFEN@@ de comentarios PGN."""
    if not raw_comment:
        return ""
    text = str(raw_comment)
    text = re.sub(r"@@StartFEN@@.*?@@EndFEN@@", " ", text, flags=re.DOTALL)
    text = text.replace("@@StartBracket@@", "(").replace("@@EndBracket@@", ")")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def normalize_player_side(raw_side: str) -> str:
    """Convierte [PERSPECTIVA] ('Blancas'/'Negras' o 'White'/'Black') al estándar interno ('White'/'Black')."""
    val = (raw_side or "").strip().casefold()
    if val in {"white", "w", "blanca", "blancas"} or val.startswith("blan") or "white" in val:
        return "White"
    if val in {"black", "b", "negra", "negras"} or val.startswith("negr") or "black" in val:
        return "Black"
    return "Black"


class EcoCatalog:
    """Índice de búsqueda rápida de códigos ECO y nombres oficiales en inglés."""

    def __init__(self, entries: list[dict[str, str]]) -> None:
        self.by_fen: dict[str, dict[str, str]] = {}
        self.by_moves: dict[str, dict[str, str]] = {}
        for entry in entries:
            name = str(entry.get("name", "")).strip()
            eco = str(entry.get("eco", "")).strip()
            fen = normalize_fen_key(str(entry.get("fen", "")))
            moves = normalize_moves_key(str(entry.get("moves", "")))
            if not name or not eco:
                continue
            record = {"eco": eco, "name": name}
            if fen and fen not in self.by_fen:
                self.by_fen[fen] = record
            if moves and moves not in self.by_moves:
                self.by_moves[moves] = record

    @classmethod
    def from_file(cls, eco_path: Path) -> "EcoCatalog":
        if eco_path.is_file():
            raw = json.loads(eco_path.read_text(encoding="utf-8-sig"))
            if isinstance(raw, list):
                print(f"[OK] Catálogo ECO cargado: {eco_path} ({len(raw)} entradas)")
                return cls(raw)
        print(f"[AVISO] No se encontró {eco_path}; la clasificación ECO quedará vacía.")
        return cls([])

    def lookup_fen(self, fen: str) -> dict[str, str] | None:
        return self.by_fen.get(normalize_fen_key(fen))

    def lookup_moves(self, moves_san: list[str]) -> dict[str, str] | None:
        for length in range(len(moves_san), 0, -1):
            key = " ".join(moves_san[:length])
            if key in self.by_moves:
                return self.by_moves[key]
        return None


def load_wdl_map(path: Path) -> dict[str, dict[str, Any]]:
    """Carga métricas WDL externas opcionales (`wdl_analysis.json`)."""
    if not path.is_file():
        return {}
    raw = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(raw, dict):
        return {}
    result: dict[str, dict[str, Any]] = {}
    for fen_key, payload in raw.items():
        if isinstance(payload, dict):
            result[normalize_fen_key(fen_key)] = payload
    return result


def parse_summary_txt(filepath: Path, fallback_folder_name: str) -> dict[str, Any]:
    """Lee `pgn/variations/resumen_apertura.txt` con etiquetas en español."""
    if not filepath.is_file():
        raise FileNotFoundError(
            f"No se encontró {filepath}. Crea `pgn/variations/resumen_apertura.txt`."
        )

    raw = filepath.read_text(encoding="utf-8-sig")
    sections: dict[str, str] = {}
    current_key: str | None = None
    buffer: list[str] = []

    for line in raw.splitlines():
        match = re.match(r"^\[([A-ZÁÉÍÓÚÑ0-9_]+)\]\s*$", line.strip(), flags=re.IGNORECASE)
        if match:
            if current_key:
                sections[current_key] = "\n".join(buffer).strip()
            raw_tag = match.group(1).upper()
            normalized_tag = (
                unicodedata.normalize("NFKD", raw_tag)
                .encode("ascii", "ignore")
                .decode("ascii")
            )
            current_key = normalized_tag
            buffer = []
        else:
            buffer.append(line)

    if current_key:
        sections[current_key] = "\n".join(buffer).strip()

    opening_name = (
        sections.get("NOMBRE_APERTURA")
        or sections.get("TITULO")
        or fallback_folder_name.replace("_", " ").title()
    ).splitlines()[0].strip()

    subtitle = (sections.get("SUBTITULO") or "").strip()
    perspective = normalize_player_side(sections.get("PERSPECTIVA") or "Negras")

    raw_tags = sections.get("ETIQUETAS") or ""
    tags: list[str] = []
    for chunk in re.split(r"[,;\n]+", raw_tags):
        cleaned = chunk.lstrip("-•* ").strip()
        if cleaned and cleaned not in tags:
            tags.append(cleaned)

    description = (sections.get("DESCRIPCION") or "").strip()
    if not description:
        legacy_parts: list[str] = []
        if sections.get("PANORAMA"):
            legacy_parts.append(sections["PANORAMA"].strip())
        if sections.get("IDEAS_PRINCIPALES"):
            legacy_parts.append("Ideas principales:\n" + sections["IDEAS_PRINCIPALES"].strip())
        if sections.get("ESTRATEGIAS_TIPICAS"):
            legacy_parts.append("Estrategias típicas:\n" + sections["ESTRATEGIAS_TIPICAS"].strip())
        description = "\n\n".join(legacy_parts).strip()

    cover_fen = ""
    raw_cover_fen = (sections.get("FEN_PORTADA") or "").strip()
    if raw_cover_fen:
        cover_fen = next((ln.strip() for ln in raw_cover_fen.splitlines() if ln.strip()), "")

    cover_moves = (sections.get("JUGADAS_PORTADA") or "").strip()

    return {
        "opening_name": opening_name,
        "player_side": perspective,
        "tags": tags,
        "cover_fen": cover_fen,
        "cover_moves": cover_moves,
        "summary": {
            "titulo": opening_name,
            "subtitulo": subtitle,
            "descripcion": description,
            "panorama": description,
        },
    }


def _spanish_san_to_english(token: str) -> str:
    """Convierte iniciales de pieza en español (C/A/T/D/R) a SAN estándar inglés (N/B/R/Q/K)."""
    if not token or token.startswith(("O-O", "0-0")):
        return token.replace("0", "O")
    piece_map = {"C": "N", "A": "B", "T": "R", "D": "Q", "R": "K"}
    translated = token
    if translated[0] in piece_map:
        translated = piece_map[translated[0]] + translated[1:]
    translated = re.sub(
        r"=([CATDR])",
        lambda m: "=" + piece_map[m.group(1)],
        translated,
    )
    return translated


def parse_cover_moves_to_fen(moves_text: str) -> str:
    """Convierte una secuencia de jugadas SAN (inglés o español) en su FEN resultante."""
    cleaned = re.sub(r"\{[^}]*\}", " ", moves_text or "")
    cleaned = re.sub(r"\d+\.(?:\.\.)?", " ", cleaned)
    tokens = [
        tok.strip()
        for tok in cleaned.split()
        if tok.strip() and tok.strip() not in {"1-0", "0-1", "1/2-1/2", "*"}
    ]
    if not tokens:
        return CONST.DEFAULT_FEN_START

    board = chess.Board()
    for token in tokens:
        try:
            move = board.parse_san(token)
        except ValueError:
            alt = _spanish_san_to_english(token)
            try:
                move = board.parse_san(alt)
            except ValueError as exc:
                raise ValueError(
                    f"Jugada inválida en [JUGADAS_PORTADA]: '{token}'"
                ) from exc
        board.push(move)
    return board.fen()


def resolve_opening_cover_fen(
    variations: list[dict[str, Any]],
    cover_fen: str = "",
    cover_moves: str = "",
) -> str:
    """Determina el FEN representativo de portada para el catálogo principal de aperturas."""
    if cover_fen:
        try:
            return chess.Board(cover_fen).fen()
        except ValueError as exc:
            raise ValueError(f"FEN inválido en [FEN_PORTADA]: '{cover_fen}'") from exc

    if cover_moves:
        return parse_cover_moves_to_fen(cover_moves)

    if not variations:
        return CONST.DEFAULT_FEN_START

    move_lists = [v.get("moves") or [] for v in variations]
    min_len = min((len(ml) for ml in move_lists), default=0)
    common_len = 0
    while common_len < min_len:
        candidate = move_lists[0][common_len]
        if all(ml[common_len] == candidate for ml in move_lists[1:]):
            common_len += 1
        else:
            break

    first_nodes = variations[0].get("nodes") or []
    if common_len >= 2 and len(first_nodes) >= common_len:
        return str(first_nodes[common_len - 1].get("fen") or CONST.DEFAULT_FEN_START)

    if first_nodes:
        fallback_idx = min(3, len(first_nodes) - 1)
        return str(first_nodes[fallback_idx].get("fen") or CONST.DEFAULT_FEN_START)

    return CONST.DEFAULT_FEN_START


def assign_variant_preview_fens(variations: list[dict[str, Any]]) -> None:
    """Asigna `previewFen` y `previewPly` a cada variante según su punto de bifurcación."""
    total = len(variations)
    for idx, var in enumerate(variations):
        nodes = var.get("nodes") or []
        moves = var.get("moves") or []
        if not nodes:
            var["previewPly"] = 0
            var["previewFen"] = CONST.DEFAULT_FEN_START
            continue

        if total == 1:
            target_idx = min(len(nodes) - 1, 5)
        else:
            max_shared = 0
            for other_idx, other in enumerate(variations):
                if other_idx == idx:
                    continue
                other_moves = other.get("moves") or []
                shared = 0
                limit = min(len(moves), len(other_moves))
                while shared < limit and moves[shared] == other_moves[shared]:
                    shared += 1
                if shared > max_shared:
                    max_shared = shared
            target_idx = min(len(nodes) - 1, max(3, max_shared))

        var["previewPly"] = target_idx + 1
        var["previewFen"] = str(nodes[target_idx].get("fen") or CONST.DEFAULT_FEN_START)


def extract_visual_shapes(comment: str) -> list[dict[str, str]]:
    """Extrae flechas `[%cal ...]`, círculos `[%csl ...]` y números circulados `[%cnl ...]` desde PGN."""
    if not comment:
        return []
    brush_map = CONST.PGN_BRUSH_MAP
    shapes: list[dict[str, str]] = []

    for cal_match in re.finditer(r"\[%cal\s+([^\]]+)\]", comment, flags=re.IGNORECASE):
        for item in cal_match.group(1).split(","):
            m = re.match(r"^([GRYB])([a-h][1-8])([a-h][1-8])$", item.strip(), flags=re.IGNORECASE)
            if m:
                shapes.append({
                    "orig": m.group(2).lower(),
                    "dest": m.group(3).lower(),
                    "brush": brush_map.get(m.group(1).upper(), "green"),
                })

    for csl_match in re.finditer(r"\[%csl\s+([^\]]+)\]", comment, flags=re.IGNORECASE):
        for item in csl_match.group(1).split(","):
            m = re.match(r"^([GRYB])([a-h][1-8])$", item.strip(), flags=re.IGNORECASE)
            if m:
                shapes.append({
                    "orig": m.group(2).lower(),
                    "brush": brush_map.get(m.group(1).upper(), "yellow"),
                })

    for cnl_match in re.finditer(r"\[%cnl\s+([^\]]+)\]", comment, flags=re.IGNORECASE):
        for item in cnl_match.group(1).split(","):
            m = re.match(r"^([GRYB])?([a-h][1-8]):([0-9])$", item.strip(), flags=re.IGNORECASE)
            if m:
                shapes.append({
                    "orig": m.group(2).lower(),
                    "brush": brush_map.get((m.group(1) or "G").upper(), "green"),
                    "label": m.group(3),
                })

    return shapes


def build_node_payload(
    san: str,
    fen_after: str,
    comment_str: str,
    nags_list: list[int],
    eco_catalog: EcoCatalog,
    wdl_map: dict[str, dict[str, Any]],
    subvariations: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    fen_key = normalize_fen_key(fen_after)
    eco_hit = eco_catalog.lookup_fen(fen_after)
    node: dict[str, Any] = {
        "move": san,
        "fen": fen_after,
        "eco": eco_hit["eco"] if eco_hit else "",
        "comment": comment_str,
        "nags": nags_list,
        "shapes": extract_visual_shapes(comment_str),
        "wdl": wdl_map.get(fen_key),
    }
    if subvariations is not None:
        node["subvariations"] = subvariations
    return node


def resolve_variation_name(
    headers: dict[str, str],
    deepest_eco: dict[str, str] | None,
    index: int,
) -> str:
    for key in CONST.PGN_NAME_HEADERS:
        val = str(headers.get(key, "")).strip()
        if val and val not in CONST.IGNORED_PGN_HEADER_VALUES:
            return " ".join(val.split())
    if deepest_eco and deepest_eco.get("name"):
        return deepest_eco["name"]
    return f"Variation {index}"


def parse_single_game(
    game: chess.pgn.Game,
    source_name: str,
    game_index: int,
    eco_catalog: EcoCatalog,
    wdl_map: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    if game.errors:
        details = "; ".join(str(error) for error in game.errors)
        print(f"[AVISO] Advertencias PGN en {source_name} (partida #{game_index}): {details}")

    headers = {str(key): str(value) for key, value in game.headers.items()}
    board = game.board()
    moves_san: list[str] = []
    nodes: list[dict[str, Any]] = []
    deepest_eco: dict[str, str] | None = None

    current = game
    while current.variations:
        main_child = current.variations[0]
        move = main_child.move
        if move not in board.legal_moves:
            raise ValueError(
                f"Jugada ilegal {move} en {source_name} (partida #{game_index}); posición: {board.fen()}"
            )

        subvariations: list[dict[str, Any]] = []
        for alt_start in current.variations[1:]:
            sub_board = board.copy()
            sub_moves: list[str] = []
            sub_nodes: list[dict[str, Any]] = []
            sub_node = alt_start
            while sub_node is not None:
                sm = sub_node.move
                if sm not in sub_board.legal_moves:
                    raise ValueError(
                        f"Jugada ilegal en subvariante {sm} en {source_name} (partida #{game_index})"
                    )
                s_san = sub_board.san(sm)
                sub_board.push(sm)
                s_fen = sub_board.fen()
                s_comment = clean_pgn_comment(sub_node.comment or "")
                s_nags = sorted(int(nag) for nag in sub_node.nags)

                sub_moves.append(s_san)
                sub_nodes.append(
                    build_node_payload(
                        san=s_san,
                        fen_after=s_fen,
                        comment_str=s_comment,
                        nags_list=s_nags,
                        eco_catalog=eco_catalog,
                        wdl_map=wdl_map,
                    )
                )
                sub_node = sub_node.variations[0] if sub_node.variations else None

            if sub_moves:
                subvariations.append({
                    "moves": sub_moves,
                    "nodes": sub_nodes,
                })

        san = board.san(move)
        board.push(move)
        fen_after = board.fen()

        eco_hit = eco_catalog.lookup_fen(fen_after)
        if eco_hit:
            deepest_eco = eco_hit

        comment_str = clean_pgn_comment(main_child.comment or "")
        nags_list = sorted(int(nag) for nag in main_child.nags)

        moves_san.append(san)
        nodes.append(
            build_node_payload(
                san=san,
                fen_after=fen_after,
                comment_str=comment_str,
                nags_list=nags_list,
                eco_catalog=eco_catalog,
                wdl_map=wdl_map,
                subvariations=subvariations,
            )
        )

        current = main_child

    if not moves_san:
        raise ValueError(f"La partida #{game_index} en {source_name} no contiene jugadas.")

    if not deepest_eco:
        deepest_eco = eco_catalog.lookup_moves(moves_san)

    final_fen = board.fen()
    chess.Board(final_fen)

    var_name = resolve_variation_name(headers, deepest_eco, game_index)
    eco_code = deepest_eco["eco"] if deepest_eco else ""
    eco_name = deepest_eco["name"] if deepest_eco else var_name

    return {
        "name": var_name,
        "eco": eco_code,
        "ecoName": eco_name,
        "pgnHeaders": headers,
        "finalFen": final_fen,
        "wdl": wdl_map.get(normalize_fen_key(final_fen)),
        "moves": moves_san,
        "nodes": nodes,
    }


def load_all_variations(
    variations_dir: Path,
    eco_catalog: EcoCatalog,
    wdl_map: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    if not variations_dir.is_dir():
        raise FileNotFoundError(f"No existe la carpeta: {variations_dir}")

    pgn_files = sorted(variations_dir.glob("*.pgn"), key=lambda p: p.name.casefold())
    if not pgn_files:
        raise ValueError(f"No se encontró ningún archivo .pgn en {variations_dir}")

    if len(pgn_files) > 1:
        print(
            f"[AVISO] Se encontraron {len(pgn_files)} archivos .pgn en {variations_dir}; "
            "se recomienda consolidarlos en un único archivo PGN."
        )

    variations: list[dict[str, Any]] = []
    seen_names: dict[str, int] = {}
    game_counter = 0

    for pgn_path in pgn_files:
        with pgn_path.open("r", encoding="utf-8-sig", errors="replace") as handle:
            while True:
                game = chess.pgn.read_game(handle)
                if game is None:
                    break
                game_counter += 1
                var_obj = parse_single_game(
                    game=game,
                    source_name=pgn_path.name,
                    game_index=game_counter,
                    eco_catalog=eco_catalog,
                    wdl_map=wdl_map,
                )
                base_name = var_obj["name"]
                key = base_name.casefold()
                if key in seen_names:
                    seen_names[key] += 1
                    var_obj["name"] = f"{base_name} ({seen_names[key]})"
                else:
                    seen_names[key] = 1

                variations.append(var_obj)
                eco_badge = f" [{var_obj['eco']} - {var_obj['ecoName']}]" if var_obj["eco"] else ""
                print(
                    f"  [OK] Variante #{game_counter}: {var_obj['name']} "
                    f"({len(var_obj['moves'])} plies){eco_badge}"
                )

    if not variations:
        raise ValueError(f"No se extrajo ninguna variante válida desde {variations_dir}")
    return variations


def discover_opening_dirs(target_names: list[str] | None = None) -> list[Path]:
    """Detecta las subcarpetas de apertura en `CONST.ROOT_DIR`."""
    if target_names:
        dirs: list[Path] = []
        for name in target_names:
            candidate = (CONST.ROOT_DIR / name).resolve()
            if not candidate.is_dir():
                raise FileNotFoundError(f"No existe la carpeta de apertura: {name}")
            dirs.append(candidate)
        return dirs

    found: list[Path] = []
    for folder in sorted(CONST.ROOT_DIR.iterdir(), key=lambda p: p.name.casefold()):
        if not folder.is_dir():
            continue
        if folder.name.startswith((".", "_")) or folder.name in CONST.EXCLUDED_ROOT_DIRS:
            continue
        if (folder / CONST.VARIATIONS_REL_DIR).is_dir() or (folder / "index.html").is_file():
            found.append(folder)
    return found


def compile_opening_dir(opening_dir: Path, eco_catalog: EcoCatalog) -> None:
    """Compila una carpeta de apertura individual."""
    print(f"\n=== Compilando apertura: {opening_dir.name} ===")
    summary_file = opening_dir / CONST.SUMMARY_REL_FILE
    variations_dir = opening_dir / CONST.VARIATIONS_REL_DIR
    config_dir = opening_dir / CONST.CONFIG_REL_DIR
    apertura_json_file = opening_dir / CONST.APERTURA_JSON_REL_FILE
    output_js_file = opening_dir / CONST.OUTPUT_JS_FILENAME
    wdl_file = opening_dir / CONST.WDL_FILENAME

    meta = parse_summary_txt(summary_file, opening_dir.name)
    opening_name = meta["opening_name"]
    short_code = slugify(opening_name)
    player_side = meta["player_side"]
    opening_tags = list(meta["tags"])
    summary_data = meta["summary"]

    wdl_map = load_wdl_map(wdl_file)
    variations = load_all_variations(variations_dir, eco_catalog, wdl_map)
    assign_variant_preview_fens(variations)
    cover_fen = resolve_opening_cover_fen(
        variations=variations,
        cover_fen=meta.get("cover_fen", ""),
        cover_moves=meta.get("cover_moves", ""),
    )
    detected_ecos = sorted({v["eco"] for v in variations if v.get("eco")})

    for eco_code in detected_ecos:
        if eco_code not in opening_tags:
            opening_tags.append(eco_code)

    output_data = {
        "name": opening_name,
        "shortCode": short_code,
        "playerSide": player_side,
        "coverFen": cover_fen,
        "ecoCodes": detected_ecos,
        "tags": opening_tags,
        "drillSkipFirstN": CONST.DEFAULT_DRILL_SKIP_FIRST_N,
        "summary": summary_data,
        "variations": variations,
    }

    js_content = (
        f"// {CONST.OUTPUT_JS_FILENAME} — generado automáticamente por build_opening_data.py (v{CONST.APP_VERSION})\n"
        "// No editar manualmente: volver a ejecutar el generador.\n"
        "const OPENING_DATA = "
        + json.dumps(output_data, ensure_ascii=False, indent=2)
        + ";\n"
    )
    output_js_file.write_text(js_content, encoding="utf-8")

    config_dir.mkdir(parents=True, exist_ok=True)
    eco_range = (
        f"{detected_ecos[0]}–{detected_ecos[-1]}"
        if len(detected_ecos) > 1
        else (detected_ecos[0] if detected_ecos else "")
    )
    existing_order = CONST.DEFAULT_OPENING_ORDER
    if apertura_json_file.is_file():
        try:
            old_cfg = json.loads(apertura_json_file.read_text(encoding="utf-8-sig"))
            if isinstance(old_cfg, dict) and "order" in old_cfg:
                existing_order = int(old_cfg["order"])
        except (OSError, ValueError, json.JSONDecodeError):
            pass

    auto_config = {
        "name": opening_name,
        "shortCode": short_code,
        "playerSide": player_side,
        "coverFen": cover_fen,
        "eco": eco_range,
        "description": summary_data.get("subtitulo")
        or f"Módulo interactivo de estudio y práctica para {opening_name}.",
        "order": existing_order,
    }
    apertura_json_file.write_text(
        json.dumps(auto_config, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print(f"  [OK] {output_js_file.relative_to(CONST.ROOT_DIR)} y {apertura_json_file.relative_to(CONST.ROOT_DIR)}")
    print(f"  [OK] {opening_name} ({player_side}) | ECO: {', '.join(detected_ecos) or 'N/A'} | Variantes: {len(variations)}")


def main() -> int:
    parser = argparse.ArgumentParser(
        description=f"Compilador maestro de aperturas PGN (v{CONST.APP_VERSION})."
    )
    parser.add_argument(
        "openings",
        nargs="*",
        help="Carpeta(s) de apertura a compilar (si se omite, compila todas).",
    )
    args = parser.parse_args()

    try:
        opening_dirs = discover_opening_dirs(args.openings or None)
        if not opening_dirs:
            print("[AVISO] No se encontraron carpetas de apertura para compilar.")
            return 0

        eco_catalog = EcoCatalog.from_file(CONST.ECO_CATALOG_FILE)
        for opening_dir in opening_dirs:
            compile_opening_dir(opening_dir, eco_catalog)

        print(f"\nCompilación v{CONST.APP_VERSION} finalizada ({len(opening_dirs)} apertura(s)).")
        return 0
    except (FileNotFoundError, ValueError, KeyError, json.JSONDecodeError) as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
