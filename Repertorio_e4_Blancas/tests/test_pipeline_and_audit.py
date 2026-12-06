#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Pruebas unitarias para generar_indice.py, verificar_proyecto.py e integridad estática."""

from __future__ import annotations

import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import CONST  # noqa: E402
import generar_indice as gi  # noqa: E402
import verificar_proyecto as vp  # noqa: E402


class TestGenerarIndice(unittest.TestCase):
    def test_format_eco_range(self) -> None:
        self.assertEqual(gi.format_eco_range([]), "")
        self.assertEqual(gi.format_eco_range(["B04"]), "B04")
        self.assertEqual(gi.format_eco_range(["B05", "B03", "B04"]), "B03–B05")

    def test_build_html_uses_shared_imgs_and_escapes_fields(self) -> None:
        html_doc = gi.build_html([
            {
                "folder": "apertura_demo",
                "name": "Apertura <Demo> & Test",
                "eco": "B03–B05",
                "description": "Texto con <script>alert(1)</script>",
                "order": 1,
            }
        ])
        self.assertIn("./shared/imgs/favicon-32.png", html_doc)
        self.assertNotIn("./shared/img/", html_doc)
        self.assertIn(f"v{CONST.APP_VERSION}", html_doc)
        self.assertIn("Apertura &lt;Demo&gt; &amp; Test", html_doc)
        self.assertNotIn("<script>alert(1)</script>", html_doc)

    def test_build_html_empty_state(self) -> None:
        html_doc = gi.build_html([])
        self.assertIn("Aún no hay aperturas disponibles", html_doc)

    def test_build_html_includes_dark_theme_support_and_shared_storage(self) -> None:
        html_doc = gi.build_html([])
        self.assertIn(':root[data-ui-theme="light"]', html_doc)
        self.assertIn(':root[data-ui-theme="dark"]', html_doc)
        self.assertIn("chess_sys_ui_theme", html_doc)
        self.assertIn('id="catalog-theme-toggle"', html_doc)


class TestVerificarProyecto(unittest.TestCase):
    def test_real_project_passes_audit_cleanly(self) -> None:
        errors, warnings = vp.run_audit(root_dir=PROJECT_ROOT, verbose=False)
        self.assertEqual(errors, [], f"Errores inesperados en auditoría: {errors}")
        self.assertEqual(warnings, [], f"Avisos inesperados en auditoría: {warnings}")

    def test_tag_balance_parser_catches_errors(self) -> None:
        parser = vp.TagBalanceParser()
        parser.feed("<div><section></div></section>")
        self.assertTrue(len(parser.errors) >= 1)

    def test_audit_detects_missing_assets_obsolete_img_path_and_desync(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for fname in vp.REQUIRED_ROOT_FILES:
                (root / fname).write_text("ok", encoding="utf-8")
            (root / "index.html").write_text('<link href="./shared/img/favicon-16.png">', encoding="utf-8")

            for rel in CONST.REQUIRED_SHARED_FILES:
                target = root / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text("ok", encoding="utf-8")

            imgs = root / "shared" / "imgs"
            imgs.mkdir(parents=True, exist_ok=True)
            for fav in vp.REQUIRED_FAVICON_FILES:
                (imgs / fav).write_text("ok", encoding="utf-8")

            for set_name, ext in CONST.PIECE_SETS_SPEC.items():
                pdir = root / "shared" / "pieces" / set_name
                pdir.mkdir(parents=True, exist_ok=True)
                for code in CONST.PIECE_CODES:
                    if set_name == "alpha" and code == "wk":
                        continue
                    (pdir / f"{code}.{ext}").write_text("ok", encoding="utf-8")

            op = root / "apertura_prueba"
            (op / "pgn" / "variations").mkdir(parents=True, exist_ok=True)
            (op / "config").mkdir(parents=True, exist_ok=True)
            (op / "pgn" / "variations" / "resumen_apertura.txt").write_text("[NOMBRE_APERTURA]\nDemo\n", encoding="utf-8")
            (op / "index.html").write_text(
                '<html><head>'
                '<link rel="icon" href="../shared/img/favicon-32.png">'
                '<link rel="stylesheet" href="../shared/css/styles.css">'
                '</head><body><script type="module" src="../shared/js/app.js"></script></body></html>',
                encoding="utf-8",
            )
            opening_data = {
                "name": "Demo Opening",
                "shortCode": "demo_opening",
                "playerSide": "White",
                "summary": {"titulo": "Demo Opening"},
                "variations": [
                    {
                        "name": "Line 1",
                        "moves": ["e4"],
                        "nodes": [
                            {
                                "move": "e4",
                                "fen": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
                                "subvariations": [],
                            }
                        ],
                    }
                ],
            }
            (op / "opening_data.js").write_text(
                "const OPENING_DATA = " + json.dumps(opening_data) + ";\n",
                encoding="utf-8",
            )
            (op / "config" / "apertura.json").write_text(
                json.dumps({"name": "Otro Nombre", "shortCode": "demo_opening", "playerSide": "White"}),
                encoding="utf-8",
            )

            errors, _ = vp.run_audit(root_dir=root, verbose=False)
            joined = "\n".join(errors)
            self.assertIn("shared/pieces/alpha/wk.svg", joined)
            self.assertIn("./shared/img/", joined)
            self.assertIn("../shared/img/", joined)
            self.assertIn("Desincronización en 'name'", joined)


class TestFrontendStaticIntegrity(unittest.TestCase):
    def test_board_js_regex_anchors_not_escaped(self) -> None:
        board_js = (PROJECT_ROOT / "shared" / "js" / "board.js").read_text(encoding="utf-8")
        self.assertNotIn(r"/^[a-h][1-8]\$/", board_js)
        self.assertNotIn(r"/^[0-9]\$/", board_js)
        self.assertIn("/^[a-h][1-8]$/", board_js)
        self.assertIn("/^[0-9]$/", board_js)

    def test_config_js_version_matches_const(self) -> None:
        config_js = (PROJECT_ROOT / "shared" / "js" / "config.js").read_text(encoding="utf-8")
        match = re.search(r"const\s+APP_VERSION\s*=\s*['\"]([^'\"]+)['\"]", config_js)
        self.assertIsNotNone(match)
        self.assertEqual(match.group(1), CONST.APP_VERSION)

    def test_mark_day_complete_saves_before_update_streak(self) -> None:
        app_js = (PROJECT_ROOT / "shared" / "js" / "app.js").read_text(encoding="utf-8")
        match = re.search(r"function\s+markDayComplete\s*\(\)\s*\{([\s\S]*?)\n\}", app_js)
        self.assertIsNotNone(match)
        body = match.group(1)
        save_pos = body.find("saveData(d);")
        streak_pos = body.find("updateStreak();")
        self.assertGreater(save_pos, -1)
        self.assertGreater(streak_pos, -1)
        self.assertLess(save_pos, streak_pos)

    def test_styles_css_defines_light_and_dark_ui_themes_and_compact_controls(self) -> None:
        styles_css = (PROJECT_ROOT / "shared" / "css" / "styles.css").read_text(encoding="utf-8")
        self.assertIn(':root[data-ui-theme="light"]', styles_css)
        self.assertIn(':root[data-ui-theme="dark"]', styles_css)
        self.assertIn("#0f172a", styles_css)
        self.assertIn("#1e293b", styles_css)
        self.assertIn(".board-controls.board-controls-compact", styles_css)
        self.assertNotIn(".modal-box-analysis", styles_css)

    def test_opening_htmls_have_v100_compact_controls_theme_and_no_experimental_analysis(self) -> None:
        for folder in ("defensa_alekhine", "defensa_siciliana"):
            html_doc = (PROJECT_ROOT / folder / "index.html").read_text(encoding="utf-8")
            self.assertIn(f"Entrenador de Aperturas v{CONST.APP_VERSION}", html_doc)
            self.assertIn('id="uitheme-light"', html_doc)
            self.assertIn('id="uitheme-dark"', html_doc)
            self.assertNotIn('id="modal-lichess-analysis"', html_doc)
            self.assertNotIn("openLichessAnalysis", html_doc)

            controls_match = re.search(
                r'<div class="board-controls board-controls-compact">([\s\S]*?)</div>',
                html_doc,
            )
            self.assertIsNotNone(controls_match, f"Falta barra compacta en {folder}/index.html")
            block = controls_match.group(1)
            ordered_tokens = [
                'onclick="ovReset()"',
                'onclick="ovStep(-1)"',
                'onclick="ovStep(1)"',
                'onclick="ovFwd()"',
                'onclick="ovFlip()"',
            ]
            positions = [block.find(tok) for tok in ordered_tokens]
            self.assertTrue(all(pos >= 0 for pos in positions), f"Faltan botones compactos en {folder}")
            self.assertEqual(positions, sorted(positions), f"Orden de controles incorrecto en {folder}")
            self.assertEqual(block.count("title="), 5)
            self.assertEqual(block.count("aria-label="), 5)

    def test_core_modules_are_decoupled_and_expose_game_viewer_api(self) -> None:
        errors: list[str] = []
        vp.audit_core_decoupling(errors, root_dir=PROJECT_ROOT)
        self.assertEqual(errors, [], f"Acoplamiento detectado en núcleo: {errors}")

        viewer_js = (PROJECT_ROOT / "shared" / "js" / "game_viewer.js").read_text(encoding="utf-8")
        for method in (
            "class ChessGameViewer",
            "loadLine(",
            "step(",
            "goToMove(",
            "goToStart(",
            "goToEnd(",
            "goToSubvariation(",
            "flip(",
            "setOrientation(",
            "bindControls(",
            "getState(",
            "destroy(",
        ):
            self.assertIn(method, viewer_js)

        with tempfile.TemporaryDirectory() as tmp:
            bad_root = Path(tmp)
            bad_board = bad_root / "shared" / "js" / "board.js"
            bad_board.parent.mkdir(parents=True, exist_ok=True)
            bad_board.write_text("import { loadData } from './storage.js';\nconst x = OPENING_DATA;\n", encoding="utf-8")
            bad_errors: list[str] = []
            vp.audit_core_decoupling(bad_errors, root_dir=bad_root)
            joined = "\n".join(bad_errors)
            self.assertIn("storage.js", joined)
            self.assertIn("OPENING_DATA", joined)

    def test_local_server_configures_coop_and_coep(self) -> None:
        server_py = (PROJECT_ROOT / "iniciar_servidor_local.py").read_text(encoding="utf-8")
        self.assertIn('"Cross-Origin-Opener-Policy", "same-origin"', server_py)
        self.assertIn('"Cross-Origin-Embedder-Policy", "require-corp"', server_py)


if __name__ == "__main__":
    unittest.main()
