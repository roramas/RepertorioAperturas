#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
iniciar_servidor_local.py (v1.1.0)
==================================
Servidor web HTTP local ligero para ejecutar el entorno piloto del
Entrenador de Aperturas usando las constantes centralizadas de `CONST.py`.
"""

from __future__ import annotations

import argparse
import datetime as dt
import functools
import http.server
import logging
import shutil
import socketserver
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

import CONST


def configure_logger() -> logging.Logger:
    """Configura el registro dual (consola + archivo `servidor.log`)."""
    logger = logging.getLogger("EntrenadorAperturasServer")
    logger.setLevel(logging.INFO)
    logger.handlers.clear()

    formatter = logging.Formatter(
        fmt="%(asctime)s [%(levelname)s] %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )

    file_handler = logging.FileHandler(CONST.LOG_FILE, mode="a", encoding="utf-8")
    file_handler.setFormatter(formatter)
    logger.addHandler(file_handler)

    stream_handler = logging.StreamHandler(sys.stdout)
    stream_handler.setFormatter(formatter)
    logger.addHandler(stream_handler)

    return logger


LOGGER = configure_logger()


class PilotHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    """Manejador HTTP con soporte MIME completo, logging en archivo y cabeceras COOP/COEP."""

    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        **CONST.HTTP_EXTENSIONS_MAP,
    }

    def end_headers(self) -> None:
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self) -> None:
        clean_path = self.path.split("?", 1)[0]
        filename = Path(clean_path).name.lower()

        if filename.startswith(("favicon", "apple-touch-icon")):
            candidate = CONST.ROOT_DIR / clean_path.lstrip("/")
            if not candidate.is_file():
                for alt in (
                    CONST.ROOT_DIR / filename,
                    CONST.SHARED_IMG_DIR / filename,
                    CONST.ROOT_DIR / "favicon.ico",
                    CONST.SHARED_IMG_DIR / "favicon.ico",
                ):
                    if alt.is_file():
                        self.path = "/" + alt.relative_to(CONST.ROOT_DIR).as_posix()
                        super().do_GET()
                        return
                self.send_response(204)
                self.end_headers()
                return

        super().do_GET()

    def log_message(self, fmt: str, *args: object) -> None:
        LOGGER.info(f"{self.address_string()} - {fmt % args}")

    def log_error(self, fmt: str, *args: object) -> None:
        LOGGER.error(f"{self.address_string()} - {fmt % args}")


class ReusableThreadingTCPServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True


def launch_browser_window(
    url: str,
    width: int = CONST.WINDOW_WIDTH,
    height: int = CONST.WINDOW_HEIGHT,
) -> None:
    """Abre una ventana de navegador con las dimensiones configuradas; si no es posible, usa webbrowser."""
    for binary in CONST.CHROMIUM_BINARIES:
        exe = shutil.which(binary)
        if exe:
            try:
                subprocess.Popen(
                    [
                        exe,
                        f"--app={url}",
                        f"--window-size={width},{height}",
                    ],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    start_new_session=True,
                )
                LOGGER.info(f"Navegador lanzado en modo ventana ({width}x{height} px) usando: {binary}")
                return
            except OSError as exc:
                LOGGER.warning(f"No se pudo abrir {binary} con dimensiones fijas: {exc}")

    LOGGER.info("Abriendo navegador predeterminado del sistema...")
    webbrowser.open(url)


def main() -> int:
    parser = argparse.ArgumentParser(description=f"Servidor web piloto local (v{CONST.APP_VERSION}).")
    parser.add_argument("--port", type=int, default=CONST.DEFAULT_PORT, help=f"Puerto HTTP local (default: {CONST.DEFAULT_PORT})")
    parser.add_argument("--host", default=CONST.DEFAULT_HOST, help=f"Dirección de escucha (default: {CONST.DEFAULT_HOST})")
    parser.add_argument("--no-browser", action="store_true", help="No abrir navegador automáticamente")
    args = parser.parse_args()

    LOGGER.info("=" * 68)
    LOGGER.info(f"Inicio de sesión de servidor v{CONST.APP_VERSION} — {dt.datetime.now().isoformat(timespec='seconds')}")
    handler = functools.partial(PilotHTTPRequestHandler, directory=str(CONST.ROOT_DIR))
    url = f"http://{args.host}:{args.port}/index.html"

    try:
        with ReusableThreadingTCPServer((args.host, args.port), handler) as httpd:
            LOGGER.info(f"Servidor piloto v{CONST.APP_VERSION} iniciado en: {url}")
            LOGGER.info(f"Directorio raíz: {CONST.ROOT_DIR}")
            LOGGER.info(f"Registro de eventos guardado en: {CONST.LOG_FILE}")
            LOGGER.info("Presiona Ctrl+C para detener el servidor.")

            if not args.no_browser:
                threading.Timer(
                    0.6,
                    lambda: launch_browser_window(url, CONST.WINDOW_WIDTH, CONST.WINDOW_HEIGHT),
                ).start()

            try:
                httpd.serve_forever()
            except KeyboardInterrupt:
                LOGGER.info("Servidor detenido correctamente por el usuario (Ctrl+C).")
    except OSError as exc:
        LOGGER.error(f"Error crítico al iniciar el servidor en {args.host}:{args.port}: {exc}")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
