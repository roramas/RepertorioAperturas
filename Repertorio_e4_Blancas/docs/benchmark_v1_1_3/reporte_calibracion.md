# Reporte de Calibración — Lichess vs. Stockfish Local (`v1.1.3`)

- **Fuente PGN:** `partidas_lichess.pgn`
- **Perfil ejecutado:** Exacto del entrenador (MultiPV 3 · depth 12 · 550 ms)
- **Posiciones evaluadas:** 848
- **Tiempo medio por posición:** 181 ms

## 1. Resumen Global

| Métrica | Resultado |
| :--- | ---: |
| Concordancia de categoría exacta (`=`, `+/=`, `=/+`, `+/-`, `-/+`, `+-`, `-+`) | **85.5%** (725/848) |
| Concordancia dentro de ±1 escalón | **99.4%** (843/848) |
| Concordancia de bando favorecido (en posiciones no igualadas) | **100.0%** (560/560) |
| Error medio absoluto (MAE) en posiciones competitivas (`|Lichess| <= 3.0`) | **0.18 peones** (576 pos.) |

## 2. Desglose por Fase de Partida

| Fase | Posiciones | Exacta | ±1 escalón | Mismo bando | MAE (≤ 3.0) |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Apertura (jugadas 1–12) | 288 | 72.6% | 100.0% | 100.0% | 0.14 p |
| Medio juego (jugadas 13–30) | 396 | 90.2% | 99.2% | 100.0% | 0.25 p |
| Final (jugada 31+) | 164 | 97.0% | 98.8% | 100.0% | 0.13 p |

## 3. Matriz de Confusión (Filas: Lichess · Columnas: Stockfish Local)

| Lichess \ Local | -+ | -/+ | =/+ | = | +/= | +/- | +- | Total |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `-+` | 188 | 7 | 0 | 0 | 0 | 0 | 0 | 195 |
| `-/+` | 1 | 12 | 1 | 0 | 0 | 0 | 0 | 14 |
| `=/+` | 1 | 0 | 14 | 6 | 0 | 0 | 0 | 21 |
| `=` | 2 | 2 | 2 | 214 | 68 | 0 | 0 | 288 |
| `+/=` | 0 | 0 | 0 | 6 | 59 | 8 | 0 | 73 |
| `+/-` | 0 | 0 | 0 | 0 | 6 | 44 | 7 | 57 |
| `+-` | 0 | 0 | 0 | 0 | 0 | 6 | 194 | 200 |

## 4. Resultados por Partida

| Partida | ECO | Evaluadas | Exacta | ±1 escalón | Mismo bando | MAE (≤ 3.0) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| P1: Oramas Bustillos, Raul (1741) vs Vilchez Pella, Jorge Augusto (1641) [1/2-1/2] | B56 | 87 | 92.0% | 100.0% | 100.0% | 0.12 p |
| P2: Arzaluz Ugalde, Oscar Eduardo (1707) vs Oramas Bustillos, Raul (1741) [1/2-1/2] | C50 | 98 | 90.8% | 100.0% | 100.0% | 0.09 p |
| P3: Tontle Pena, Fernando De Jesus (1583) vs Oramas Bustillos, Raul (1741) [0-1] | C77 | 56 | 91.1% | 100.0% | 100.0% | 0.08 p |
| P4: Oramas Bustillos, Raul (1741) vs Sarabia Arguello Wendy (1700) [1-0] | C45 | 70 | 97.1% | 100.0% | 100.0% | 0.16 p |
| P5: Acevedo Trejo, Jose Antonio (1812) vs Oramas Bustillos, Raul (1741) [1-0] | C77 | 77 | 87.0% | 100.0% | 100.0% | 0.13 p |
| P6: Diaz Tello, Iker Johan (1713) vs Oramas Bustillos, Raul (1755) [1-0] | C22 | 71 | 81.7% | 100.0% | 100.0% | 0.23 p |
| P7: Oramas Bustillos, Raul (1755) vs Barrera Pina, Angel (1585) [1-0] | B22 | 51 | 84.3% | 100.0% | 100.0% | 0.17 p |
| P8: Mauricio Hernandez, Anacleto (1676) vs Oramas Bustillos, Raul (1755) [0-1] | C56 | 100 | 87.0% | 99.0% | 100.0% | 0.27 p |
| P9: Oramas Bustillos, Raul (1755) vs Cruz Mota, Christian Eduardo (1824) [0-1] | B22 | 64 | 68.8% | 100.0% | 100.0% | 0.27 p |
| P10: Vazquez Alvarez, Abram (1668) vs Oramas Bustillos, Raul (1748) [0-1] | C45 | 74 | 94.6% | 100.0% | 100.0% | 0.17 p |
| P11: Oramas Bustillos, Raul (1748) vs Garcia Espinoza, Yosef Emanuel (1808) [1/2-1/2] | C45 | 37 | 43.2% | 100.0% | 100.0% | 0.24 p |
| P12: Oramas Bustillos, Raul (1748) vs Castaneda Gamez, Raul Martin (1664) [1/2-1/2] | C10 | 63 | 82.5% | 93.7% | 100.0% | 0.25 p |

## 5. Top 20 Mayores Discrepancias

| Partida | Jugada | Fase | Lichess | Local | Escalones | Dif. (p) | FEN |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| P12 | 31...Qd7 | final | 0.0 (=) | -2.5 (-+) | 3 | 2.52 | `5rk1/p2q2pp/Pppb4/3p2n1/3P4/2PQ1PP1/2P1R1KP/5R2 w - - 13 32` |
| P12 | 30...Qf7 | medio_juego | 0.0 (=) | -2.3 (-+) | 3 | 2.32 | `5rk1/p4qpp/Pppb4/3p2n1/3P4/2PQ1PP1/2P1R2P/5RK1 w - - 11 31` |
| P8 | 40...Rb2+ | final | -0.6 (=/+) | -1.5 (-+) | 2 | 0.94 | `7k/p1p3p1/5p2/4q2p/2B4P/4BQ2/1r4K1/8 w - - 1 41` |
| P12 | 17. Ng5 | medio_juego | 0.0 (=) | -0.9 (-/+) | 2 | 0.88 | `3rk2r/ppq1bppp/2p1pn2/P5N1/3P4/2PB1Q2/2P2PPP/R3R1K1 b k - 4 17` |
| P12 | 17...Rd5 | medio_juego | -0.1 (=) | -0.7 (-/+) | 2 | 0.60 | `4k2r/ppq1bppp/2p1pn2/P2r2N1/3P4/2PB1Q2/2P2PPP/R3R1K1 w k - 5 18` |
| P1 | 20. Qb5 | medio_juego | +2.5 (+-) | +1.4 (+/-) | 1 | 1.09 | `6k1/pq5p/3pp1p1/1Q2b3/4P3/2N1P3/PPP3PP/6K1 b - - 2 20` |
| P10 | 21...g6 | medio_juego | -1.9 (-+) | -1.0 (-/+) | 1 | 0.95 | `4r1k1/ppp4p/3pr1p1/2b1Pp2/5P1q/2PQ1R2/PP1N3P/5R1K w - - 0 22` |
| P11 | 14. hxg3 | medio_juego | +1.9 (+-) | +1.1 (+/-) | 1 | 0.79 | `r2qk2r/ppp2p2/1bnp3p/6p1/4P3/1PN3P1/1PPQ1PP1/1K1R1B1R b kq - 0 14` |
| P11 | 13...Nxg3 | medio_juego | +2.0 (+-) | +1.2 (+/-) | 1 | 0.77 | `r2qk2r/ppp2p2/1bnp3p/6p1/4P3/1PN3n1/1PPQ1PPP/1K1R1B1R w kq - 0 14` |
| P8 | 34. Qf3 | final | -1.5 (-+) | -0.8 (-/+) | 1 | 0.74 | `5rk1/p1p3p1/5p2/7p/3B4/3B1Q1P/7K/4q3 b - - 1 34` |
| P6 | 15...Nf6 | medio_juego | +0.9 (+/-) | +1.6 (+-) | 1 | 0.73 | `r2qr1k1/ppp3p1/2npbn1p/2b5/4P1P1/2N5/PPPBB2P/2KRQ1NR w - - 1 16` |
| P6 | 16...Ne5 | medio_juego | +0.4 (+/=) | +1.2 (+/-) | 1 | 0.73 | `r2qr1k1/ppp3p1/3pbn1p/2b1n3/4P1P1/2N3Q1/PPPBB2P/2KR2NR w - - 3 17` |
| P8 | 12. Kxf2 | apertura | +2.1 (+-) | +1.4 (+/-) | 1 | 0.71 | `r2qk2r/p1pb1ppp/2p5/3pP3/8/3B4/PPP2KPP/RNBQ4 b kq - 0 12` |
| P6 | 15. fxg4 | medio_juego | +0.9 (+/-) | +1.6 (+-) | 1 | 0.66 | `r2qr1k1/ppp3p1/2npb2p/2b4n/4P1P1/2N5/PPPBB2P/2KRQ1NR b - - 0 15` |
| P11 | 11...Bxb3 | apertura | +1.1 (+/-) | +1.8 (+-) | 1 | 0.66 | `r2qk2r/ppp2p2/1bnp1n1p/6p1/4P3/1bN3B1/PPPQ1PPP/2KR1B1R w kq - 0 12` |
| P6 | 14...fxg4 | medio_juego | +1.0 (+/-) | +1.5 (+-) | 1 | 0.53 | `r2qr1k1/ppp3p1/2npb2p/2b4n/4P1p1/2N2P2/PPPBB2P/2KRQ1NR w - - 0 15` |
| P8 | 23. Kh2 | medio_juego | +1.0 (+/-) | +1.5 (+-) | 1 | 0.53 | `1r3rk1/p1p2pp1/2q1b3/2pp3p/N4B2/1P1B3P/P1P3PK/4RQ2 b - - 3 23` |
| P6 | 14. g4 | medio_juego | +0.9 (+/-) | +1.4 (+-) | 1 | 0.52 | `r2qr1k1/ppp3p1/2npb2p/2b2p1n/4P1P1/2N2P2/PPPBB2P/2KRQ1NR b - - 0 14` |
| P7 | 13. Nc3 | medio_juego | 0.0 (=) | +0.5 (+/=) | 1 | 0.51 | `r1b1kb1r/4pppp/p1P5/2p5/8/2N2N2/Pn2BPPP/R3K2R b KQkq - 1 13` |
| P7 | 11...a6 | apertura | +0.1 (=) | +0.6 (+/=) | 1 | 0.50 | `r1b1kb1r/4pppp/ppP5/1BP5/8/5N2/Pn3PPP/RN2K2R w KQkq - 0 12` |
