# Changelog — `Repertorio_e4_Blancas`

Todos los cambios relevantes del proyecto se documentan en este archivo.

## [1.0.0] — 2026-12-05 (Versión Base Oficial y Arquitectura Modular Reutilizable)

### Arquitectura base desacoplada
- **Núcleo reutilizable en `shared/js/`** (sin dependencias de `OPENING_DATA`, `localStorage` ni `storage.js`), diseñado para servir como clase base en proyectos futuros de ajedrez:
  - [`shared/js/chess_utils.js`](shared/js/chess_utils.js): utilidades puras de ajedrez y notación SAN (`formatSan`, `normalizeSan`, `chessAt`, `getLegalDestsMap`, `findMoveDetailsForSan`, `moveMatchesExpected`).
  - [`shared/js/board.js`](shared/js/board.js): `createVisualBoard` desacoplado con inyección de dependencias (`getPieceImageUrl`, `isDrawingEnabled`) y métodos `setPosition()` / `getFen()`.
  - [`shared/js/pgn.js`](shared/js/pgn.js): renderizador PGN, subvariantes, formas y pistas parametrizado por idioma de notación (`es`/`en`).
  - [`shared/js/game_viewer.js`](shared/js/game_viewer.js): clase base `ChessGameViewer` que encapsula la memoria interna de jugadas/subvariantes, el tablero visual, el visor PGN y la vinculación de controles (`bindControls`, `loadLine`, `step`, `goToMove`, `goToSubvariation`, `getState`).
  - [`shared/js/app.js`](shared/js/app.js): refactorizado para delegar el *Catálogo de Variantes* a `ChessGameViewer`.

### Interfaz y experiencia de usuario
- **Modo Claro / Modo Oscuro (`UI-05`):** tokens semánticos `:root[data-ui-theme="light"]` y `:root[data-ui-theme="dark"]` en `shared/css/styles.css`, selector inmediato en `#modal-settings` y preferencia persistente compartida (`settings.uiTheme` + `chess_sys_ui_theme`) con el catálogo raíz `index.html`.
- **Controles compactos del tablero (`UI-04`):** barra en una sola fila con secuencia estandarizada (`|<-`, `<`, `>`, `->|`, `⇅`) y atributos accesibles `title` y `aria-label` en *Catálogo de Variantes*, y controles compactos consistentes en *Adivina el Movimiento* y *Memorizar Variante*.

### Correcciones y estabilización
- **Renderizado SVG (`shared/js/board.js`):** corrección de las 3 regex con `$` escapado (`\$` → `$`) que impedían mostrar flechas `[%cal]`, círculos `[%csl]`, números `[%cnl]`, dibujos con clic derecho y pistas; control de `hintTimer`.
- **Estado, fechas y seguridad (`shared/js/app.js`, `shared/js/storage.js`):** corrección del guardado de racha en `markDayComplete()`, `sessionToken` para temporizadores en *Memorizar Variante*, fechas locales consistentes (`YYYY-MM-DD`), `escapeHtml()`, sincronización de orientación en `saveSettings()` y cierre de modales con `Escape`.
- **Pipeline Python y auditoría (`CONST.py`, `build_opening_data.py`, `generar_indice.py`, `verificar_proyecto.py`):**
  - Corrección de `normalize_player_side()` (`"Black"` → `"Black"`) y soporte de múltiples etiquetas visuales (`re.finditer` / `matchAll`).
  - Unificación de rutas de favicons a `shared/imgs/`, versión `1.0.0`, resolución recomendada `1800×1600 px`, `requirements.txt` (`python-chess>=1.10.0`) y licencia **GNU GPL v3.0**.
  - Migración completa de `verificar_proyecto.py` a `CONST.py` con verificación de los 60 gráficos de piezas, subvariantes PGN, sincronización `apertura.json` ↔ `opening_data.js` y validación automática de desacoplamiento del núcleo (`audit_core_decoupling()`).

### Pruebas y preparación para Git / GitHub
- Suite de **23 pruebas unitarias** en `tests/` (`test_build_opening_data.py` y `test_pipeline_and_audit.py`) ejecutables con `python -m unittest discover -s tests -v`.
- Añadidos `LICENSE` (GNU GPL v3.0), `.gitignore`, `.gitattributes`, y documentación actualizada en `README.md` y `docs/ARQUITECTURA_SISTEMA.md`.

## [Sin publicar / v1.1.0]
- **`FEAT-01` (Experimental / diferido):** integración del tablero de análisis externo con Lichess (suprimido de `v1.0.0` para mantener la base 100 % offline y limpia).
