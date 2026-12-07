# Changelog — `Repertorio_e4_Blancas`

Todos los cambios relevantes del proyecto se documentan en este archivo.

## [1.1.0] — 2026-12-06 (Base Modular Desacoplada, Stockfish 19 Web, Reloj y Refinamiento UI)

### Arquitectura base desacoplada
- **Núcleo reutilizable en `shared/js/`** (sin dependencias de `OPENING_DATA`, `localStorage` ni `storage.js`), diseñado como base para proyectos futuros de ajedrez:
  - [`shared/js/chess_utils.js`](shared/js/chess_utils.js): utilidades puras de ajedrez, notación SAN y conversión UCI (`formatSan`, `normalizeSan`, `chessAt`, `getLegalDestsMap`, `findMoveDetailsForSan`, `moveMatchesExpected`, `parseUciMove`, `moveToUci`).
  - [`shared/js/board.js`](shared/js/board.js): `createVisualBoard` desacoplado con inyección de dependencias (`getPieceImageUrl`, `isDrawingEnabled`), métodos `setPosition()`/`getFen()` y **drag-and-drop interactivo** (resaltado instantáneo de casilla origen y destinos legales al presionar, pieza flotante siguiendo el cursor y resalte de destino al arrastrar).
  - [`shared/js/pgn.js`](shared/js/pgn.js): renderizador PGN, subvariantes, formas y pistas parametrizado por idioma de notación (`es`/`en`).
  - [`shared/js/game_viewer.js`](shared/js/game_viewer.js): clase base `ChessGameViewer` que encapsula la memoria interna de jugadas/subvariantes, el tablero visual, el visor PGN y la vinculación de controles (`bindControls`, `loadLine`, `step`, `goToMove`, `goToSubvariation`, `getState`).
  - [`shared/js/chess_clock.js`](shared/js/chess_clock.js): clase desacoplada `ChessClock` y `formatClockMs()` con conteo por delta real, incremento por jugada, décimas bajo 20 s y detección de caída de bandera.
  - [`shared/js/stockfish_engine.js`](shared/js/stockfish_engine.js) y [`shared/js/stockfish_session.js`](shared/js/stockfish_session.js): adaptador UCI en Web Worker (`StockfishEngine` con `Skill Level` dinámico y `depth`/`movetime`) y controlador de sesión (`StockfishTrainerSession`) respaldados por **Stockfish 19 WASM `lite-single`** local en `shared/libs/stockfish/` (GNU GPL v3.0).
  - [`shared/js/app.js`](shared/js/app.js): refactorizado para delegar *Catálogo de Variantes* a `ChessGameViewer` y *Entrenar contra Stockfish* a `StockfishTrainerSession`.

### Nuevas funcionalidades e interfaz
- **Entrenar contra Stockfish (`RF-XX`):** nueva opción en el menú *Práctica* (debajo de *Memorizar Variante*) que inicia de inmediato con valores predeterminados (*Posición aleatoria*, color predeterminado de la apertura, nivel *Intermedio* y *Sin reloj*) y permite configurar posición específica, color, **4 niveles de dificultad** (*Principiante*, *Intermedio*, *Avanzado*, *Maestro*) y **control de tiempo** (`3+2`, `5+3`, `10+5`, `15+10`) mediante la ventana modal `#modal-stockfish-config`. Incluye indicador visual de turno, tooltip de ayuda `?`, panel *Jugadas del entrenamiento* con botón de descarga manual en PGN (`buildSessionPgn()`) y total independencia de estadísticas.
- **Modo Claro / Modo Oscuro (`UI-05`):** tokens semánticos `:root[data-ui-theme="light"]` y `:root[data-ui-theme="dark"]` en `shared/css/styles.css`, selector inmediato en `#modal-settings` y preferencia persistente compartida (`settings.uiTheme` + `chess_sys_ui_theme`) con el catálogo raíz `index.html`.
- **Controles compactos del tablero (`UI-04`):** barra en una sola fila (`|<-`, `<`, `>`, `->|`, `⇅`) con atributos accesibles `title` y `aria-label`.
- **Refinamiento de UI:**
  - Eliminado el conjunto de piezas `alpha` (quedan 4 conjuntos verificados: *Merida Shadow*, *Merida Vector*, *Chessmonk* y *Leipzig*).
  - Reubicado el título de la variante activa (`.active-variant-header`) encima del tablero y debajo del título de sección en las 4 vistas con tablero.
  - Eliminado el indicador de número de plies en el listado de *Entrenar contra Stockfish*.
  - Renovados los íconos en barra lateral, barra superior, guía de uso y Plan Diario: `🏠` (*Catálogo Principal*), `📋` (*Resumen*), `📚` (*Catálogo de Variantes*), `🎯` (*Adivina el Movimiento*) y `📅` (*Plan Diario*).

### Correcciones y calidad
- **Renderizado SVG (`shared/js/board.js`):** corrección de las 3 regex con `$` escapado (`\$` → `$`) que impedían mostrar flechas `[%cal]`, círculos `[%csl]`, números `[%cnl]`, dibujos con clic derecho y pistas; control de `hintTimer`.
- **Estado, fechas y seguridad (`shared/js/app.js`, `shared/js/storage.js`):** corrección del guardado de racha en `markDayComplete()`, `sessionToken` para temporizadores en *Memorizar Variante*, fechas locales (`YYYY-MM-DD`), `escapeHtml()`, sincronización de orientación en `saveSettings()` y cierre de modales con `Escape`.
- **Pipeline Python, auditoría y pruebas (`CONST.py`, `build_opening_data.py`, `generar_indice.py`, `verificar_proyecto.py`, `tests/`):**
  - Corrección de `normalize_player_side()` (`"Black"` → `"Black"`), múltiples etiquetas visuales (`re.finditer`/`matchAll`), rutas `shared/imgs/`, `requirements.txt` (`python-chess>=1.10.0`) y licencia **GNU GPL v3.0**.
  - Migración completa de `verificar_proyecto.py` a `CONST.py` con auditoría automática de desacoplamiento del núcleo (`audit_core_decoupling()`).
  - Suite de **26 pruebas unitarias** en `tests/`, más `LICENSE`, `.gitignore` y `.gitattributes`.

## [1.0.0] — 2026-12-02 (Versión inicial publicada)
- Versión base inicial del Entrenador de Aperturas con catálogo automático, *Catálogo de Variantes*, *Adivina el Movimiento*, *Memorizar Variante*, *Plan Diario* y *Progreso*.
