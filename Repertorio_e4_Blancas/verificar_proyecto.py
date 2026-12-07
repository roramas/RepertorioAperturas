#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
verificar_proyecto.py (v1.1.0)
==============================
Auditoría integral para el proyecto Entrenador de Aperturas usando
las constantes centralizadas de `CONST.py`.
"""

from __future__ import annotations

import json
import re
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

try:
    import chess
except ImportError:
    chess = None  # type: ignore[assignment]

import CONST

REQUIRED_ROOT_FILES: tuple[str, ...] = (
    "CONST.py",
    "version.txt",
    "requirements.txt",
    "build_opening_data.py",
    "generar_indice.py",
    "iniciar_servidor_local.py",
    "index.html",
)

REQUIRED_FAVICON_FILES: tuple[str, ...] = (
    "favicon.ico",
    "favicon-16.png",
    "favicon-32.png",
)


class TagBalanceParser(HTMLParser):
    TARGET_TAGS = {"div", "section", "aside", "nav"}

    def __init__(self) -> None:
        super().__init__()
        self.stack: list[tuple[str, str, int]] = []
        self.errors: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in self.TARGET_TAGS:
            attr_map = dict(attrs)
            ident = attr_map.get("id") or attr_map.get("class") or ""
            self.stack.append((tag, str(ident), self.getpos()[0]))

    def handle_endtag(self, tag: str) -> None:
        if tag in self.TARGET_TAGS:
            if not self.stack:
                self.errors.append(f"Cierre inesperado </{tag}> en línea {self.getpos()[0]}")
                return
            open_tag, ident, line = self.stack.pop()
            if open_tag != tag:
                self.errors.append(
                    f"Desbalance en línea {self.getpos()[0]}: se esperaba </{open_tag}> "
                    f"(abierto en línea {line} '{ident}'), se encontró </{tag}>"
                )


def parse_opening_data_js(path: Path) -> dict[str, Any]:
    raw = path.read_text(encoding="utf-8-sig")
    match = re.search(r"const\s+OPENING_DATA\s*=\s*(\{[\s\S]*\})\s*;\s*$", raw)
    if not match:
        raise ValueError(f"No se pudo extraer `const OPENING_DATA = {{...}};` en {path}")
    data = json.loads(match.group(1))
    if not isinstance(data, dict):
        raise ValueError(f"OPENING_DATA no es un objeto JSON válido en {path}")
    return data


def audit_shared_assets(errors: list[str], root_dir: Path | None = None) -> None:
    base = root_dir or CONST.ROOT_DIR

    for rel in CONST.REQUIRED_SHARED_FILES:
        if not (base / rel).is_file():
            errors.append(f"[SHARED] Falta archivo compartido requerido: {rel}")

    imgs_dir = base / "shared" / "imgs"
    for fav in REQUIRED_FAVICON_FILES:
        if not (imgs_dir / fav).is_file():
            errors.append(f"[SHARED] Falta recurso de imagen requerido: shared/imgs/{fav}")

    pieces_root = base / "shared" / "pieces"
    for set_name, ext in CONST.PIECE_SETS_SPEC.items():
        set_dir = pieces_root / set_name
        if not set_dir.is_dir():
            errors.append(f"[SHARED] Falta carpeta de piezas: shared/pieces/{set_name}/")
            continue
        for code in CONST.PIECE_CODES:
            piece_file = f"{code}.{ext}"
            if not (set_dir / piece_file).is_file():
                errors.append(
                    f"[SHARED] Falta imagen de pieza: shared/pieces/{set_name}/{piece_file}"
                )

    audit_core_decoupling(errors, root_dir=base)


def audit_core_decoupling(errors: list[str], root_dir: Path | None = None) -> None:
    """Verifica que los módulos del núcleo reutilizable no se acoplen a storage.js, localStorage ni OPENING_DATA."""
    base = root_dir or CONST.ROOT_DIR
    forbidden_tokens = ("storage.js", "OPENING_DATA", "localStorage.")
    for rel in CONST.DECOUPLED_CORE_JS_FILES:
        file_path = base / rel
        if not file_path.is_file():
            continue
        for lineno, line in enumerate(file_path.read_text(encoding="utf-8-sig").splitlines(), start=1):
            code_part = line.split("//", 1)[0]
            for token in forbidden_tokens:
                if token in code_part:
                    errors.append(
                        f"[CORE] Acoplamiento prohibido en {rel}:{lineno} ('{token}')"
                    )


def audit_opening_folder(
    folder: Path,
    errors: list[str],
    warnings: list[str],
    verbose: bool = True,
) -> None:
    if verbose:
        print(f"\n--- Auditando apertura: {folder.name} ---")
    if " " in folder.name:
        warnings.append(
            f"[{folder.name}] El nombre de carpeta contiene espacios; se recomienda slug limpio."
        )

    for rel in CONST.REQUIRED_OPENING_FILES:
        if not (folder / rel).is_file():
            errors.append(f"[{folder.name}] Falta archivo requerido: {rel}")

    if (folder / "pgn" / "master_games").exists():
        warnings.append(f"[{folder.name}] Carpeta descontinuada pgn/master_games/ aún presente.")

    for pattern in CONST.OBSOLETE_PATTERNS:
        for found in folder.rglob(pattern):
            warnings.append(
                f"[{folder.name}] Archivo obsoleto que debe eliminarse: {found.relative_to(folder)}"
            )

    html_path = folder / "index.html"
    if html_path.is_file():
        html_text = html_path.read_text(encoding="utf-8-sig")
        for forbidden in CONST.FORBIDDEN_HTML_PATTERNS:
            if forbidden.lower() in html_text.lower():
                errors.append(
                    f"[{folder.name}] Referencia prohibida/obsoleta en index.html: '{forbidden}'"
                )

        if "../shared/img/" in html_text:
            errors.append(
                f"[{folder.name}] index.html referencia la ruta obsoleta ../shared/img/ (usar ../shared/imgs/)"
            )
        if "../shared/css/styles.css" not in html_text:
            errors.append(f"[{folder.name}] index.html no enlaza la hoja compartida ../shared/css/styles.css")
        if "../shared/js/app.js" not in html_text:
            errors.append(f"[{folder.name}] index.html no enlaza el módulo ../shared/js/app.js")

        parser = TagBalanceParser()
        parser.feed(html_text)
        for err in parser.errors:
            errors.append(f"[{folder.name}] HTML DOM: {err}")
        if parser.stack:
            errors.append(f"[{folder.name}] Etiquetas HTML sin cerrar: {parser.stack}")

    data_path = folder / CONST.OUTPUT_JS_FILENAME
    cfg_path = folder / CONST.APERTURA_JSON_REL_FILE
    data: dict[str, Any] | None = None

    if data_path.is_file():
        try:
            data = parse_opening_data_js(data_path)
            for key in ("name", "shortCode", "playerSide", "summary", "variations"):
                if key not in data:
                    errors.append(f"[{folder.name}] Falta clave '{key}' en {CONST.OUTPUT_JS_FILENAME}")

            variations = data.get("variations") or []
            if not variations:
                errors.append(f"[{folder.name}] 'variations' está vacío en {CONST.OUTPUT_JS_FILENAME}")

            for v in variations:
                vname = v.get("name", "?")
                moves = v.get("moves") or []
                nodes = v.get("nodes") or []
                if len(moves) != len(nodes):
                    errors.append(
                        f"[{folder.name}] Variante '{vname}': len(moves)={len(moves)} != len(nodes)={len(nodes)}"
                    )
                if chess is not None:
                    board = chess.Board()
                    for idx, san in enumerate(moves):
                        pre_board = board.copy()
                        try:
                            board.push_san(san)
                        except ValueError as exc:
                            errors.append(
                                f"[{folder.name}] Jugada ilegal '{san}' en '{vname}' (#{idx + 1}): {exc}"
                            )
                            break
                        if idx < len(nodes):
                            node = nodes[idx]
                            if node.get("fen") != board.fen():
                                errors.append(
                                    f"[{folder.name}] FEN desincronizado en nodo #{idx + 1} de '{vname}'"
                                )
                            for sv_idx, sv in enumerate(node.get("subvariations") or []):
                                sv_board = pre_board.copy()
                                sv_moves = sv.get("moves") or []
                                sv_nodes = sv.get("nodes") or []
                                if len(sv_moves) != len(sv_nodes):
                                    errors.append(
                                        f"[{folder.name}] Subvariante #{sv_idx + 1} en '{vname}' "
                                        f"(nodo #{idx + 1}): len(moves)={len(sv_moves)} != len(nodes)={len(sv_nodes)}"
                                    )
                                for sm_idx, sm_san in enumerate(sv_moves):
                                    try:
                                        sv_board.push_san(sm_san)
                                    except ValueError as exc:
                                        errors.append(
                                            f"[{folder.name}] Jugada ilegal '{sm_san}' en subvariante #{sv_idx + 1} "
                                            f"de '{vname}' (nodo #{idx + 1}): {exc}"
                                        )
                                        break
                                    if sm_idx < len(sv_nodes) and sv_nodes[sm_idx].get("fen") != sv_board.fen():
                                        errors.append(
                                            f"[{folder.name}] FEN desincronizado en subvariante #{sv_idx + 1} "
                                            f"de '{vname}' (nodo #{idx + 1}, ply #{sm_idx + 1})"
                                        )

            if verbose:
                print(
                    f"[OK] Datos verificados: {data.get('name')} | "
                    f"Variantes: {len(variations)}"
                )
        except Exception as exc:
            errors.append(f"[{folder.name}] Error al auditar {CONST.OUTPUT_JS_FILENAME}: {exc}")

    if data is not None and cfg_path.is_file():
        try:
            cfg = json.loads(cfg_path.read_text(encoding="utf-8-sig"))
            if not isinstance(cfg, dict):
                errors.append(f"[{folder.name}] config/apertura.json no contiene un objeto JSON válido")
            else:
                for field in ("name", "shortCode", "playerSide"):
                    if cfg.get(field) != data.get(field):
                        errors.append(
                            f"[{folder.name}] Desincronización en '{field}': "
                            f"apertura.json={cfg.get(field)!r} vs opening_data.js={data.get(field)!r}"
                        )
        except (OSError, json.JSONDecodeError) as exc:
            errors.append(f"[{folder.name}] Error al leer config/apertura.json: {exc}")


def run_audit(
    root_dir: Path | None = None,
    verbose: bool = True,
) -> tuple[list[str], list[str]]:
    base = root_dir or CONST.ROOT_DIR
    errors: list[str] = []
    warnings: list[str] = []

    if verbose:
        print(f"=== Auditoría del Proyecto: Entrenador de Aperturas v{CONST.APP_VERSION} ===")

    for root_file in REQUIRED_ROOT_FILES:
        if not (base / root_file).is_file():
            errors.append(f"[RAÍZ] Falta archivo requerido: {root_file}")

    root_index = base / "index.html"
    if root_index.is_file():
        root_html = root_index.read_text(encoding="utf-8-sig")
        if "./shared/img/" in root_html:
            errors.append("[RAÍZ] index.html referencia la ruta obsoleta ./shared/img/ (usar ./shared/imgs/)")

    audit_shared_assets(errors, root_dir=base)

    for pattern in CONST.OBSOLETE_PATTERNS:
        for found in base.glob(pattern):
            warnings.append(f"[RAÍZ] Archivo obsoleto que debe eliminarse: {found.name}")

    opening_folders = [
        d for d in sorted(base.iterdir(), key=lambda p: p.name.casefold())
        if d.is_dir()
        and not d.name.startswith((".", "_"))
        and d.name not in CONST.EXCLUDED_ROOT_DIRS
        and ((d / "index.html").is_file() or (d / CONST.VARIATIONS_REL_DIR).is_dir())
    ]

    if not opening_folders:
        errors.append("[RAÍZ] No se encontró ninguna subcarpeta de apertura válida")

    for folder in opening_folders:
        audit_opening_folder(folder, errors, warnings, verbose=verbose)

    return errors, warnings


def main() -> int:
    errors, warnings = run_audit(verbose=True)

    print("\n=== Resumen de Auditoría ===")
    if warnings:
        print(f"Avisos ({len(warnings)}):")
        for w in warnings:
            print(f"  [AVISO] {w}")
    if errors:
        print(f"Errores críticos ({len(errors)}):")
        for e in errors:
            print(f"  [ERROR] {e}")
        return 1

    print(
        f"[OK] Proyecto v{CONST.APP_VERSION} verificado con 0 errores críticos. "
        "Listo para servidor local y hosting."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
