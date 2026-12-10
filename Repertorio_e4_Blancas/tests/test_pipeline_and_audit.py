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
                    if set_name == "leipzig" and code == "wk":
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
            self.assertIn("shared/pieces/leipzig/wk.svg", joined)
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
        self.assertIn("applyDragHighlights(", board_js)
        self.assertIn("piece-drag-ghost", board_js)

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
        self.assertIn(".piece-drag-ghost", styles_css)
        self.assertIn(".sq.drag-over", styles_css)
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

    def test_stockfish_assets_config_and_core_modules(self) -> None:
        sf_dir = PROJECT_ROOT / "shared" / "libs" / "stockfish"
        self.assertTrue((sf_dir / "stockfish-19-lite-single.js").is_file())
        wasm_path = sf_dir / "stockfish-19-lite-single.wasm"
        self.assertTrue(wasm_path.is_file())
        self.assertGreater(wasm_path.stat().st_size, 1_000_000)
        self.assertTrue((sf_dir / "LICENSE").is_file())

        config_js = (PROJECT_ROOT / "shared" / "js" / "config.js").read_text(encoding="utf-8")
        for expected in (
            "STOCKFISH_DIFFICULTY_LEVELS",
            "STOCKFISH_TIME_CONTROLS",
            "STOCKFISH_CONFIG",
            "STOCKFISH_STATUS_LABELS",
            "stockfish-19-lite-single.js",
            "beginner:",
            "intermediate:",
            "advanced:",
            "master:",
            "blitz_3_2:",
            "blitz_5_3:",
            "rapid_10_5:",
            "rapid_15_10:",
            "Tu turno",
            "Stockfish está pensando...",
            "Turno de Stockfish",
            "Entrenamiento terminado",
        ):
            self.assertIn(expected, config_js)

        self.assertNotIn("alpha", CONST.PIECE_SETS_SPEC)
        self.assertFalse((PROJECT_ROOT / "shared" / "pieces" / "alpha").exists())
        self.assertNotIn("'alpha':", config_js)

        clock_js = (PROJECT_ROOT / "shared" / "js" / "chess_clock.js").read_text(encoding="utf-8")
        for token in ("class ChessClock", "formatClockMs(", "configure(", "start(", "switchTurn(", "stop(", "getSnapshot("):
            self.assertIn(token, clock_js)

        engine_js = (PROJECT_ROOT / "shared" / "js" / "stockfish_engine.js").read_text(encoding="utf-8")
        for token in ("class StockfishEngine", "setSkillLevel(", "requestBestMove(", "terminate()", "isready", "readyok"):
            self.assertIn(token, engine_js)

        session_js = (PROJECT_ROOT / "shared" / "js" / "stockfish_session.js").read_text(encoding="utf-8")
        for token in (
            "class StockfishTrainerSession",
            "prepareVariant(",
            "getConfigSnapshot(",
            "applyConfigAndStart(",
            "buildSessionPgn(",
            "setDifficulty(",
            "setTimeControl(",
            "startSession(",
            "restartToSetup(",
            "finish()",
            "destroy()",
        ):
            self.assertIn(token, session_js)

    def test_opening_htmls_have_stockfish_tab_below_reconstruction_and_controls(self) -> None:
        for folder in ("defensa_alekhine", "defensa_siciliana"):
            html_doc = (PROJECT_ROOT / folder / "index.html").read_text(encoding="utf-8")
            rec_pos = html_doc.find('data-tab="reconstruction"')
            sf_pos = html_doc.find('data-tab="stockfish"')
            daily_pos = html_doc.find('data-tab="daily"')
            self.assertGreater(rec_pos, -1)
            self.assertGreater(sf_pos, rec_pos, f"Stockfish debe ir debajo de Memorizar Variante en {folder}")
            self.assertLess(sf_pos, daily_pos, f"Stockfish debe ir dentro de Práctica antes de Plan Diario en {folder}")
            self.assertNotIn('id="pset-alpha"', html_doc)
            self.assertNotIn("Jugadas de la sesión (temporal)", html_doc)
            self.assertNotIn("1800×1600", html_doc)
            self.assertNotIn("Configurar sesión", html_doc)
            self.assertNotIn('id="ov-subtitle"', html_doc)
            self.assertNotIn('id="ov-tags"', html_doc)
            self.assertEqual(html_doc.count('class="active-variant-header"'), 4)

            ov_pos = html_doc.find('data-tab="overview"')
            stats_pos = html_doc.find('class="sidebar-stats"')
            replay_pos = html_doc.find('data-tab="replay"')
            self.assertGreater(ov_pos, -1)
            self.assertLess(ov_pos, stats_pos, f"Estadísticas de aprendizaje debe ir debajo del logo antes de Dominio/Racha en {folder}")
            self.assertLess(ov_pos, replay_pos, f"Estadísticas de aprendizaje debe ir fuera de Estudio en {folder}")

            for marker in (
                "Entrenar contra Stockfish",
                "🏠",
                "📊",
                "📚",
                "🎯",
                "📚 Catálogo de Variantes",
                "📊 Estadísticas de aprendizaje",
                "📅 Plan Diario",
                "⚙ Configurar entrenamiento",
                "entrenador_aperturas_logo.png",
                'id="view-stockfish"',
                'id="sf-list-view"',
                'id="sf-play-view"',
                'id="modal-stockfish-config"',
                'id="sf-mode-random"',
                'id="sf-mode-specific"',
                'id="sf-color-white"',
                'id="sf-color-black"',
                'id="sf-diff-beginner"',
                'id="sf-diff-intermediate"',
                'id="sf-diff-advanced"',
                'id="sf-diff-master"',
                'id="sf-tc-none"',
                'id="sf-tc-blitz_3_2"',
                'id="sf-tc-blitz_5_3"',
                'id="sf-tc-rapid_10_5"',
                'id="sf-tc-rapid_15_10"',
                'id="sf-clock-panel"',
                'id="sf-clock-engine-time"',
                'id="sf-clock-user-time"',
                'id="sf-turn-badge"',
                'id="sf-turn-text"',
                'id="sf-history"',
                "Jugadas del entrenamiento",
                'id="sf-download-pgn-btn"',
                'onclick="sfDownloadPgn()"',
                'aria-label="Ayuda de Entrenar contra Stockfish"',
                'onclick="sfOpenConfigModal()"',
                'onclick="sfApplyConfig()"',
                'onclick="sfRestart()"',
                'onclick="sfFinish()"',
            ):
                self.assertIn(marker, html_doc, f"Falta '{marker}' en {folder}/index.html")

    def test_stockfish_app_integration_does_not_touch_stats_and_cleans_up_on_tab_change(self) -> None:
        app_js = (PROJECT_ROOT / "shared" / "js" / "app.js").read_text(encoding="utf-8")
        self.assertIn("defaultRepertoireSide,", app_js)
        self.assertIn("if (id !== 'stockfish' && sfSession)", app_js)

        match = re.search(
            r"PESTAÑA: ENTRENAR CONTRA STOCKFISH([\s\S]*?)PESTAÑA: PLAN DIARIO",
            app_js,
        )
        self.assertIsNotNone(match)
        sf_block = match.group(1)
        self.assertNotIn("plies", sf_block)
        for forbidden_stat_call in ("recordResult(", "markMastered(", "updateStreak(", "markTaskDoneByKey(", "saveData("):
            self.assertNotIn(forbidden_stat_call, sf_block)

    def test_jca_core_module_board_overlay_and_views_integration(self) -> None:
        self.assertIn("shared/js/jca.js", CONST.REQUIRED_SHARED_FILES)
        self.assertIn("shared/js/jca.js", CONST.DECOUPLED_CORE_JS_FILES)

        jca_js = (PROJECT_ROOT / "shared" / "js" / "jca.js").read_text(encoding="utf-8")
        for token in (
            "JCA_MODES",
            "PIECE_VALUES",
            "STOCKFISH_TOP3_DEFAULTS",
            "getDirectAttackersToSquare(",
            "flipFenTurn(",
            "isPieceActiveForUndefended(",
            "detectPins(",
            "evaluateSquareExchange(",
            "detectHangingPieces(",
            "detectNewThreatsFromPrevPosition(",
            "analyzeJcaPosition(",
            "analyzeTacticalPosition(",
            "buildJcaShapes(",
            "buildTacticalJcaShapes(",
            "formatEngineScore(",
            "classifyEngineScore(",
            "formatLastMoveLabel(",
            "buildMatchLegendInfo(",
            "formatPvLineToSan(",
            "buildStockfishTopLines(",
            "buildStockfishShapes(",
            "findMatchingStockfishMove(",
            "class JcaBoardController",
            "Análisis Táctico JCA-Stockfish",
            "Analizar Posición",
            "3 mejores opciones iniciales (4–5 jugadas)",
        ):
            self.assertIn(token, jca_js)

        engine_js = (PROJECT_ROOT / "shared" / "js" / "stockfish_engine.js").read_text(encoding="utf-8")
        self.assertIn("parseUciInfoLine(", engine_js)
        self.assertIn("requestMultiPvAnalysis(", engine_js)

        board_js = (PROJECT_ROOT / "shared" / "js" / "board.js").read_text(encoding="utf-8")
        self.assertIn("setAnalysisShapes(", board_js)
        self.assertIn("clearAnalysisShapes(", board_js)
        self.assertIn("setAnalysisBadges(", board_js)
        self.assertIn("clearAnalysisBadges(", board_js)

        viewer_js = (PROJECT_ROOT / "shared" / "js" / "game_viewer.js").read_text(encoding="utf-8")
        self.assertIn("getBoardController()", viewer_js)
        self.assertIn("hasLastMove:", viewer_js)
        self.assertIn("lastMoveSan:", viewer_js)

        pgn_js = (PROJECT_ROOT / "shared" / "js" / "pgn.js").read_text(encoding="utf-8")
        self.assertIn("else if (!activeEl && activeIdx < 0)", pgn_js)
        self.assertIn("el.scrollTo({ top: 0, behavior: 'auto' });", pgn_js)

        app_js = (PROJECT_ROOT / "shared" / "js" / "app.js").read_text(encoding="utf-8")
        self.assertIn("import { JcaBoardController, JCA_MODES } from './jca.js';", app_js)
        self.assertIn("groupName: 'jca-ov-mode'", app_js)
        self.assertIn("mountContainerEl: rightColEl", app_js)
        self.assertIn("evalBarBoardOuterEl: boardOuterEl", app_js)
        self.assertNotIn("groupName: 'jca-sf-mode'", app_js)
        self.assertNotIn("groupName: 'jca-vt-mode'", app_js)
        self.assertNotIn("groupName: 'jca-rc-mode'", app_js)

        styles_css = (PROJECT_ROOT / "shared" / "css" / "styles.css").read_text(encoding="utf-8")
        for selector in (
            "#ov-study-view .ov-right-col",
            ".jca-panel",
            ".jca-toggle-btn",
            ".jca-switch-track",
            ".jca-eval-bar",
            ".jca-summary",
            ".jca-sf-header",
            ".jca-sf-match.is-match",
            ".jca-sf-match.is-nomatch",
            ".jca-sf-lines",
            ".jca-sf-line",
            ".sq-analysis-badge",
        ):
            self.assertIn(selector, styles_css)

    def test_v113_calibrated_thresholds_and_scaled_mini_diagrams(self) -> None:
        jca_js = (PROJECT_ROOT / "shared" / "js" / "jca.js").read_text(encoding="utf-8")
        for token in ("cp >= 146", "cp <= -146", "cp >= 76", "cp <= -76", "cp >= 36", "cp <= -36"):
            self.assertIn(token, jca_js)

        mini_html = gi.render_mini_board_html(
            "rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2",
            flipped=False,
        )
        self.assertIn('class="mini-board"', mini_html)
        self.assertEqual(mini_html.count('class="mb-sq '), 64)
        self.assertIn("./shared/pieces/merida-new/bn.svg", mini_html)
        self.assertIn("./shared/pieces/merida-new/wp.svg", mini_html)

        flipped_html = gi.render_mini_board_html(CONST.DEFAULT_FEN_START, flipped=True)
        self.assertEqual(flipped_html.count('class="mb-sq '), 64)
        # Al girar para Negras, la primera casilla visible (esquina superior izquierda) es h1 (Torre blanca)
        first_cell = flipped_html.split('<span class="mb-sq ')[1].split("</span>")[0]
        self.assertIn("./shared/pieces/merida-new/wr.svg", first_cell)

        catalog_html = gi.build_html([
            {
                "folder": "defensa_alekhine",
                "name": "Alekhine Defense",
                "eco": "B02",
                "description": "Prueba",
                "coverFen": "rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2",
                "playerSide": "White",
                "order": 1,
            }
        ])
        self.assertIn('class="card-diagram"', catalog_html)
        self.assertIn('class="mini-board"', catalog_html)
        self.assertNotIn('class="card-mark"', catalog_html)

        app_js = (PROJECT_ROOT / "shared" / "js" / "app.js").read_text(encoding="utf-8")
        for token in (
            "function renderMiniBoardHtml(",
            "function renderReplayVarList(",
            "var-row var-row-with-diagram",
            "v.previewFen",
        ):
            self.assertIn(token, app_js)

        styles_css = (PROJECT_ROOT / "shared" / "css" / "styles.css").read_text(encoding="utf-8")
        for selector in (
            ".var-row-with-diagram",
            ".var-mini-wrap",
            ".var-mini-board",
            ".vmb-light",
            ".vmb-dark",
            ".var-preview-line",
        ):
            self.assertIn(selector, styles_css)

    def test_v114_unified_variant_mini_diagrams_across_all_modules(self) -> None:
        app_js = (PROJECT_ROOT / "shared" / "js" / "app.js").read_text(encoding="utf-8")
        self.assertIn("function renderVariantRowHtml(", app_js)
        # Las 5 listas de variantes deben delegar en renderVariantRowHtml
        self.assertGreaterEqual(app_js.count("renderVariantRowHtml("), 6)

        sf_start = app_js.index("function renderStockfishList()")
        sf_end = app_js.index("function initStockfish()")
        sf_fn = app_js[sf_start:sf_end]
        self.assertIn("renderVariantRowHtml(", sf_fn)
        self.assertIn("showProgress: false", sf_fn)
        self.assertNotIn("getVariantMasteryPct", sf_fn)

        save_start = app_js.index("function saveSettings()")
        save_end = app_js.index("function doReset()")
        save_fn = app_js[save_start:save_end]
        for refresh_call in (
            "renderReplayVarList()",
            "renderVariationsList()",
            "renderReconstructionList()",
            "renderStockfishList()",
        ):
            self.assertIn(refresh_call, save_fn)

    def test_v114_rf_ui_08_suppresses_pgn_board_annotations_when_engine_active(self) -> None:
        viewer_js = (PROJECT_ROOT / "shared" / "js" / "game_viewer.js").read_text(encoding="utf-8")
        for token in (
            "suppressPgnBoardAnnotations",
            "setSuppressPgnBoardAnnotations(",
            "getSuppressPgnBoardAnnotations()",
            "_resolveCurrentDisplayAndExtras()",
        ):
            self.assertIn(token, viewer_js)

        jca_js = (PROJECT_ROOT / "shared" / "js" / "jca.js").read_text(encoding="utf-8")
        self.assertIn("this.onModeChange(this.mode, this.lastAnalysis);", jca_js)
        self.assertIn("this.onModeChange(this.mode, null);", jca_js)

        app_js = (PROJECT_ROOT / "shared" / "js" / "app.js").read_text(encoding="utf-8")
        self.assertIn("ovViewer.setSuppressPgnBoardAnnotations(mode !== JCA_MODES.NONE)", app_js)
        self.assertIn("viewer.setSuppressPgnBoardAnnotations(false);", app_js)

        styles_css = (PROJECT_ROOT / "shared" / "css" / "styles.css").read_text(encoding="utf-8")
        self.assertIn(':root[data-ui-theme="dark"] .help-tooltip-bubble', styles_css)
        self.assertIn(':root[data-ui-theme="dark"] .sidebar-logo-btn', styles_css)

        server_py = (PROJECT_ROOT / "iniciar_servidor_local.py").read_text(encoding="utf-8")
        self.assertIn("webbrowser.open(url, new=2)", server_py)
        self.assertNotIn("--window-size=", server_py)


if __name__ == "__main__":
    unittest.main()
