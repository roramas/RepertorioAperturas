#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Pruebas unitarias para build_opening_data.py y CONST.py."""

from __future__ import annotations

import io
import sys
import tempfile
import unittest
from pathlib import Path

import chess.pgn

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import CONST  # noqa: E402
import build_opening_data as bod  # noqa: E402


class TestConstAndHelpers(unittest.TestCase):
    def test_const_version_and_shared_imgs_dir(self) -> None:
        self.assertEqual(CONST.APP_VERSION, "1.1.2")
        self.assertTrue(CONST.SHARED_IMG_DIR.is_dir())
        self.assertEqual(CONST.SHARED_IMG_DIR.name, "imgs")
        self.assertIn("tests", CONST.EXCLUDED_ROOT_DIRS)
        self.assertIn("shared/js/game_viewer.js", CONST.DECOUPLED_CORE_JS_FILES)
        self.assertIn("shared/js/chess_utils.js", CONST.DECOUPLED_CORE_JS_FILES)
        self.assertIn("shared/js/chess_clock.js", CONST.DECOUPLED_CORE_JS_FILES)
        self.assertIn("shared/js/stockfish_engine.js", CONST.DECOUPLED_CORE_JS_FILES)
        self.assertIn("shared/js/stockfish_session.js", CONST.DECOUPLED_CORE_JS_FILES)

    def test_slugify(self) -> None:
        self.assertEqual(bod.slugify("Defensa Siciliana: Najdorf"), "defensa_siciliana_najdorf")
        self.assertEqual(bod.slugify("Áéíóú Ñ"), "aeiou_n")
        self.assertEqual(bod.slugify("   "), "opening")

    def test_normalize_player_side_spanish_and_english(self) -> None:
        self.assertEqual(bod.normalize_player_side("Blancas"), "White")
        self.assertEqual(bod.normalize_player_side("blanca"), "White")
        self.assertEqual(bod.normalize_player_side("White"), "White")
        self.assertEqual(bod.normalize_player_side("W"), "White")
        self.assertEqual(bod.normalize_player_side("Negras"), "Black")
        self.assertEqual(bod.normalize_player_side("Black"), "Black")
        self.assertEqual(bod.normalize_player_side("b"), "Black")
        self.assertEqual(bod.normalize_player_side(""), "Black")

    def test_normalize_fen_and_moves_keys(self) -> None:
        self.assertEqual(
            bod.normalize_fen_key("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1"),
            "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3",
        )
        self.assertEqual(bod.normalize_moves_key("1. e4 c5 2. Nf3 d6"), "e4 c5 Nf3 d6")

    def test_clean_pgn_comment(self) -> None:
        raw = "Texto @@StartFEN@@rnbqkbnr/8/8/8/8/8/8/RNBQKBNR@@EndFEN@@ @@StartBracket@@nota@@EndBracket@@"
        self.assertEqual(bod.clean_pgn_comment(raw), "Texto (nota)")


class TestVisualShapesAndParsing(unittest.TestCase):
    def test_extract_visual_shapes_multiple_blocks(self) -> None:
        comment = (
            "Plan central [%cal Ge4e5,Rf6d5] texto intermedio [%cal Bd2d4] "
            "[%csl Yf6] [%csl Re5] [%cnl Ge4:1] [%cnl d5:2]"
        )
        shapes = bod.extract_visual_shapes(comment)
        self.assertEqual(
            shapes,
            [
                {"orig": "e4", "dest": "e5", "brush": "green"},
                {"orig": "f6", "dest": "d5", "brush": "red"},
                {"orig": "d2", "dest": "d4", "brush": "blue"},
                {"orig": "f6", "brush": "yellow"},
                {"orig": "e5", "brush": "red"},
                {"orig": "e4", "brush": "green", "label": "1"},
                {"orig": "d5", "brush": "green", "label": "2"},
            ],
        )

    def test_parse_summary_txt_standard_and_legacy(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            summary_path = Path(tmp) / "resumen_apertura.txt"
            summary_path.write_text(
                "[NOMBRE_APERTURA]\nSicilian Defense\n\n"
                "[SUBTITULO]\nLínea dinámica\n\n"
                "[PERSPECTIVA]\nBlack\n\n"
                "[ETIQUETAS]\n1. e4 c5, Asimétrica\n\n"
                "[DESCRIPCION]\nDescripción principal.\n",
                encoding="utf-8",
            )
            parsed = bod.parse_summary_txt(summary_path, "defensa_siciliana")
            self.assertEqual(parsed["opening_name"], "Sicilian Defense")
            self.assertEqual(parsed["player_side"], "Black")
            self.assertEqual(parsed["tags"], ["1. e4 c5", "Asimétrica"])
            self.assertEqual(parsed["summary"]["subtitulo"], "Línea dinámica")
            self.assertEqual(parsed["summary"]["descripcion"], "Descripción principal.")

    def test_parse_single_game_with_subvariations_and_eco(self) -> None:
        pgn_text = (
            '[Event "?"]\n'
            '[Black "Alekhine Test"]\n'
            '[Result "*"]\n\n'
            '1. e4! { [%cal Ge4e5] [%csl Re5] } 1... Nf6 (1... c5 { Siciliana }) 2. e5 Nd5 *\n'
        )
        game = chess.pgn.read_game(io.StringIO(pgn_text))
        self.assertIsNotNone(game)
        eco_catalog = bod.EcoCatalog([
            {
                "eco": "B02",
                "name": "Alekhine Defense",
                "fen": "rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2",
                "moves": "1. e4 Nf6",
            }
        ])
        parsed = bod.parse_single_game(game, "test.pgn", 1, eco_catalog, {})
        self.assertEqual(parsed["name"], "Alekhine Test")
        self.assertEqual(parsed["eco"], "B02")
        self.assertEqual(parsed["moves"], ["e4", "Nf6", "e5", "Nd5"])
        self.assertEqual(len(parsed["nodes"][0]["shapes"]), 2)
        self.assertEqual(parsed["nodes"][0]["nags"], [1])
        self.assertEqual(len(parsed["nodes"][1]["subvariations"]), 1)
        self.assertEqual(parsed["nodes"][1]["subvariations"][0]["moves"], ["c5"])

    def test_parse_single_game_without_moves_raises(self) -> None:
        game = chess.pgn.read_game(io.StringIO('[Event "Empty"]\n[Result "*"]\n\n*\n'))
        self.assertIsNotNone(game)
        with self.assertRaises(ValueError):
            bod.parse_single_game(game, "empty.pgn", 1, bod.EcoCatalog([]), {})


if __name__ == "__main__":
    unittest.main()
