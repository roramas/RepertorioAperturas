#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
extraer_posiciones.py — Pre-procesador de PGN de Lichess para benchmark v1.1.3
===============================================================================
Lee `partidas_lichess.pgn` usando `python-chess`, extrae cada posición de la línea
principal junto con su etiqueta `[%eval ...]` de Lichess y genera `dataset_lichess.json`
para ser consumido por `comparar_lichess.html`.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import chess.pgn

BENCH_DIR = Path(__file__).resolve().parent
PGN_PATH = BENCH_DIR / "partidas_lichess.pgn"
OUT_JSON_PATH = BENCH_DIR / "dataset_lichess.json"

EVAL_RE = re.compile(r"\[%eval\s+([^\]]+)\]")


def parse_lichess_eval(comment: str) -> dict[str, Any] | None:
    """Extrae `[%eval ...]` desde la perspectiva de las Blancas (convención estándar de Lichess)."""
    if not comment:
        return None
    m = EVAL_RE.search(comment)
    if not m:
        return None
    raw = m.group(1).strip()
    if raw.startswith("#"):
        mate_num = int(raw[1:])
        return {
            "raw": raw,
            "scoreType": "mate",
            "scoreValueWhite": mate_num,
        }
    pawns = float(raw)
    return {
        "raw": raw,
        "scoreType": "cp",
        "scoreValueWhite": int(round(pawns * 100)),
    }


def phase_for_move_number(move_number: int) -> str:
    if move_number <= 12:
        return "apertura"
    if move_number <= 30:
        return "medio_juego"
    return "final"


def build_dataset(pgn_path: Path = PGN_PATH) -> dict[str, Any]:
    games_meta: list[dict[str, Any]] = []
    positions: list[dict[str, Any]] = []

    with pgn_path.open("r", encoding="utf-8-sig") as handle:
        game_idx = 0
        while True:
            game = chess.pgn.read_game(handle)
            if game is None:
                break
            game_idx += 1
            headers = game.headers
            white = headers.get("White", "?")
            black = headers.get("Black", "?")
            white_elo = headers.get("WhiteElo", "?")
            black_elo = headers.get("BlackElo", "?")
            result = headers.get("Result", "*")
            eco = headers.get("ECO", "")
            opening = headers.get("Opening", "")
            date_str = headers.get("Date", "")
            title = f"P{game_idx}: {white} ({white_elo}) vs {black} ({black_elo}) [{result}]"

            board = game.board()
            node = game
            ply = 0
            eval_count = 0

            while node.variations:
                next_node = node.variations[0]
                move = next_node.move
                san = board.san(move)
                move_number = board.fullmove_number
                side_moved = "w" if board.turn == chess.WHITE else "b"
                board.push(move)
                ply += 1

                ev = parse_lichess_eval(next_node.comment or "")
                if ev is not None:
                    eval_count += 1
                    positions.append({
                        "id": len(positions) + 1,
                        "gameIndex": game_idx,
                        "ply": ply,
                        "moveNumber": move_number,
                        "sideMoved": side_moved,
                        "san": san,
                        "phase": phase_for_move_number(move_number),
                        "fen": board.fen(),
                        "lichessRaw": ev["raw"],
                        "lichessScoreType": ev["scoreType"],
                        "lichessScoreValueWhite": ev["scoreValueWhite"],
                    })
                node = next_node

            games_meta.append({
                "gameIndex": game_idx,
                "title": title,
                "white": white,
                "black": black,
                "whiteElo": white_elo,
                "blackElo": black_elo,
                "result": result,
                "eco": eco,
                "opening": opening,
                "date": date_str,
                "totalPlies": ply,
                "evalPositions": eval_count,
            })

    return {
        "sourcePgn": pgn_path.name,
        "gamesCount": len(games_meta),
        "positionsCount": len(positions),
        "games": games_meta,
        "positions": positions,
    }


def main() -> int:
    if not PGN_PATH.is_file():
        print(f"[ERROR] No se encontró {PGN_PATH}")
        return 1
    data = build_dataset(PGN_PATH)
    OUT_JSON_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[OK] Dataset generado: {OUT_JSON_PATH}")
    print(f"     Partidas: {data['gamesCount']} | Posiciones con [%eval]: {data['positionsCount']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
