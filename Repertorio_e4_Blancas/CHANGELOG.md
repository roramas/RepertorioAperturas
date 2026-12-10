# Changelog — `Repertorio_e4_Blancas`

Todos los cambios relevantes del proyecto se documentan en este archivo.

## [1.1.4] — 2026-12-09 (Mejoras de Interfaz de Usuario, Mini-diagramas Unificados y Control PGN en Análisis)

### Ventana adaptable, identidad visual y legibilidad (`RF-UI-01`, `RF-UI-02`, `RF-UI-03`, `RF-UI-04`)
- **Ventana inicial adaptable (`iniciar_servidor_local.py`, `shared/css/styles.css`):**
  - Eliminado el lanzamiento forzado `--app` / `--window-size=1800,1600`; ahora `iniciar_servidor_local.py` abre una pestaña normal en el navegador predeterminado (`webbrowser.open(url, new=2)`).
  - Retiradas las notas obsoletas de resolución mínima `1800×1600 px` del sidebar y de la *Guía de Uso*, y refinado el ajuste adaptable del tablero (`--board-max`, `.board-workspace-grid`) para escritorio y tablet conservando proporción `1:1`.
- **Logotipo corporativo unificado (`shared/imgs/entrenador_aperturas_logo.png`):**
  - Incorporado en la esquina superior izquierda del sidebar (reemplazando el bloque de texto de aplicación/versión/apertura) y en el encabezado del Catálogo Principal (`generar_indice.py` -> `index.html`), con contenedor de contraste automático en modo oscuro.
  - El breadcrumb de la barra superior muestra el nombre de la apertura activa para conservar contexto en todos los módulos.
- **Contraste de tooltips en modo oscuro (`shared/css/styles.css`):**
  - Corregidos `.help-tooltip-bubble` y `.help-tooltip-btn:hover/:focus` bajo `:root[data-ui-theme="dark"]` para legibilidad óptima en ambos temas.
- **Acción de configuración en Stockfish:**
  - Renombrado el botón **⚙ Configurar sesión** a **⚙ Configurar entrenamiento**.

### Reorganización y simplificación de «Estadísticas de aprendizaje» (`RF-UI-06`, `RF-UI-07`)
- **Renombre y nueva ubicación:** *Resumen* pasa a llamarse **Estadísticas de aprendizaje** (`shared/js/config.js`, sidebar, topbar y *Guía de Uso*) y se ubica como acceso general inmediatamente debajo del logotipo (antes de `Dominio / Racha`, fuera de *Estudio*).
- **Encabezado limpio:** retirados `#ov-subtitle` (texto descriptivo en rojo) y `#ov-tags` (etiquetas) de `#view-overview`, manteniendo intacto `resumen_apertura.txt` para el Catálogo Principal y versiones futuras.

### Mini-diagramas unificados en todas las listas de variantes (`RF-UI-05`)
- Centralizado el renderizador `renderVariantRowHtml()` en `shared/js/app.js` para mostrar el mini-tablero representativo (`previewFen`) y la línea de apertura en **Estadísticas de aprendizaje**, **Catálogo de Variantes**, **Adivina el Movimiento**, **Memorizar Variante** y **Entrenar contra Stockfish** (este último sin barra de dominio, respetando su aislamiento estadístico), con actualización en vivo desde `saveSettings()`.

### Control dinámico de anotaciones PGN en el tablero con motor activo (`RF-UI-08`)
- Añadido `setSuppressPgnBoardAnnotations()` en `shared/js/game_viewer.js` y conectado con `JcaBoardController.onModeChange` (`shared/js/jca.js`, `shared/js/app.js`):
  - Con *Analizar Posición* en **ON**, se ocultan en el tablero las anotaciones gráficas del PGN (`[%csl]`, `[%cal]`, `[%cnl]`) y los badges/colores NAG de casilla, **manteniendo visibles los símbolos NAG y comentarios en la lista de jugadas PGN (`#ov-pgn`)**.
  - Con el motor en **OFF** (o al cambiar de variante), las marcas PGN reaparecen intactas sin modificar los archivos `.pgn` ni `opening_data.js`.

## [1.1.3] — 2026-12-09 (Calibración Stockfish vs. Lichess y Diagramas a Escala en Ambos Catálogos)

### Calibración empírica de la escala de evaluación (`RF-v1.1.3` — Etapas 1 y 2)
- **Laboratorio local de calibración (`docs/benchmark_v1_1_3/`):**
  - Añadidos `extraer_posiciones.py` y `comparar_lichess.html` para contrastar anotaciones `[%eval]` de Lichess frente al motor local (`stockfish-19-lite-single.wasm`, `MultiPV 3 · depth 12 · 550 ms`) y `classifyEngineScore` de `shared/js/jca.js`.
  - Evaluada la batería real de **12 partidas amateur de torneo (848 posiciones)** documentada en `docs/benchmark_v1_1_3/reporte_calibracion.md`: **`100.0%`** de acuerdo en bando favorecido, **`99.4%`** de concordancia dentro de `±1` escalón, **`85.5%`** exacto, **`0.18` peones de MAE acotado** (`|eval| <= 3.00`) y **`181 ms/pos`**.
- **Umbrales calibrados en `classifyEngineScore` (`shared/js/jca.js`):**
  - Ajustados los cortes de `±26 / ±70 / ±140 cp` a **`±35 / ±75 / ±145 cp`** (`=` hasta `±0.35`, `+/=` y `=/+` en `0.36–0.75`, `+/-` y `-/+` en `0.76–1.45`, `+-` y `-+` desde `1.46` o mate), reduciendo los falsos positivos de ligera ventaja blanca en apertura observados frente a Lichess.

### Diagramas de tablero a escala en ambos catálogos (`RF-v1.1.3` — Etapa 3)
- **Compilador de aperturas (`build_opening_data.py`):**
  - Soporte opcional para `[FEN_PORTADA]` y `[JUGADAS_PORTADA]` (SAN inglés o español) en `resumen_apertura.txt`.
  - Cálculo automático de **`coverFen`** (prefijo común más largo entre todas las variantes de la apertura cuando no se especifica portada manual), persistido en `opening_data.js` y `config/apertura.json`.
  - Cálculo automático de **`previewFen`** y **`previewPly`** por cada variante en `opening_data.js` según su punto de bifurcación respecto a las variantes hermanas.
- **Catálogo Principal (`generar_indice.py` -> `index.html`):**
  - Sustituido el icono genérico `♟` (`.card-mark`) por un **mini-diagrama estático 8×8** (`132×132 px` en escritorio, `120×120 px` en móvil) usando las piezas vectoriales locales `./shared/pieces/merida-new/`, orientado según `[PERSPECTIVA]` y adaptado a Modo Claro/Oscuro.
- **Catálogo de Variantes (`shared/js/app.js`, `shared/css/styles.css`):**
  - Añadido mini-diagrama estático ligero (`92×92 px` en escritorio, `76×76 px` en móvil) y línea de jugadas hasta el punto de bifurcación en cada fila de `#ov-var-list` (`.var-row-with-diagram`), respetando dinámicamente el tema de tablero (`--white-sq`/`--dark-sq`), conjunto de piezas (`getPieceImageUrl`), idioma de notación y orientación del usuario (`saveSettings()` actualiza el listado sin interrumpir el estudio activo).

### Pruebas y auditoría
- Ampliadas las pruebas unitarias en `tests/test_build_opening_data.py` y `tests/test_pipeline_and_audit.py` para `coverFen`, `previewFen`, `render_mini_board_html`, mini-diagramas en `app.js`/`styles.css` y umbrales calibrados de `jca.js`.

## [1.1.2] — 2026-12-08 (Refinamiento Análisis Táctico JCA-Stockfish, Barra de Evaluación y UX PGN)

### Nuevas funcionalidades y refinamiento (`RF-JCA-02`)
- **Interfaz simplificada ON/OFF en *Catálogo de Variantes* (`shared/js/jca.js`, `shared/css/styles.css`):**
  - Renombrada la sección a **«Análisis Táctico JCA-Stockfish»** y sustituido el grupo de radio buttons por un control único **ON / OFF** (*«Analizar Posición»*, estado inicial **OFF**; retirada de la UI la opción independiente *«Analizar idea del rival (JCA)»*, conservando la lógica interna).
  - Nueva etiqueta clara de sugerencias: **`3 mejores opciones [iniciales] (4–5 jugadas) — Turno: Blancas/Negras`**.
- **Barra vertical de evaluación (`shared/js/jca.js`, `shared/js/app.js`, `shared/css/styles.css`):**
  - Incorporada a la izquierda del tablero en **Catálogo de Variantes** únicamente cuando *Analizar Posición* está en **ON**, reutilizando la evaluación cacheada de Stockfish, adaptándose a la orientación del tablero (`⇅`) sin relanzar búsquedas y compatible con Modo Claro y Modo Oscuro.
- **Escala de evaluación estándar y leyendas de coincidencia (`classifyEngineScore`, `formatLastMoveLabel`, `buildMatchLegendInfo`):**
  - Interpretación estándar desde la perspectiva de Blancas: `(=)`, `(+/=)`, `(=/+)`, `(+/-)`, `(-/+)`, `(+-)`, `(-+)` (incluyendo mate forzado), sin clasificar jugadas como buenas, imprecisiones, errores o *blunders*.
  - Leyenda de jugada realizada diferenciada en **azul** (*«coincide con Stockfish»*) y **gris neutro** (*«no coincide con Stockfish»*).
- **Separación estricta de canales visuales (`shared/js/board.js`, `shared/js/jca.js`):**
  - **Stockfish (azul):** 3 flechas azules de grosor uniforme + discos `1`, `2`, `3`, e **insignia independiente en esquina (`analysisBadges`)** con resaltado azul para la coincidencia con el motor (desplazándose automáticamente si hay un NAG PGN, sin tapar nunca los círculos JCA).
  - **Análisis táctico JCA v2 (`analyzeTacticalPosition`, `buildTacticalJcaShapes`, `detectPins`, `isPieceActiveForUndefended`):** solo **círculos** (sin flechas JCA), con filtro de relevancia para piezas activas sin defensores (**amarillo**), debilidades `atacantes >= defensores` / `SEE > 0` / **clavadas absolutas y relativas** / jaques disponibles seguros (**rojo**) y fortalezas bajo tensión `atacantes < defensores` (**verde**, con leyenda `Fortaleza (casilla)`).

### Correcciones y UX
- **Scroll automático al inicio del PGN (`shared/js/pgn.js`):** al regresar a la posición inicial mediante `|<-` (o retrocediendo a ply 0), el área de jugadas vuelve automáticamente a `top: 0` mostrando de inmediato la jugada `1.`.
- **Metadatos de visor (`shared/js/game_viewer.js`):** `getState()` expone `lastMoveSan` para construir leyendas tácticas exactas.

## [1.1.1] — 2026-12-07 (Análisis JCA y Respuestas Top 3 de Stockfish en Catálogo de Variantes)

### Nuevas funcionalidades (`RF-JCA-01`)
- **Módulo desacoplado [`shared/js/jca.js`](shared/js/jca.js):** registrado en `CONST.py` como parte del núcleo reutilizable (sin dependencias de `OPENING_DATA`, `localStorage` ni `storage.js`):
  - **Análisis de la idea del rival (JCA):** identifica jaques activos, jaques legales disponibles (directos, por captura, descubiertos y dobles) y capturas legales (incluyendo *en passant*, promociones deduplicadas y respeto de clavadas).
  - **Defensores reales, rayos X y evaluación SEE (`evaluateSquareExchange`, `detectHangingPieces`):** distingue piezas atacadas suficientemente defendidas (círculo rojo) de piezas sin defensa o con defensa insuficiente / baterías rayos X / defensores clavados (círculo **amarillo** prioritario).
  - **Detección de amenazas nuevas (`detectNewThreatsFromPrevPosition`):** compara la posición anterior (`prevFen`) con la actual para resaltar las amenazas creadas específicamente por la última jugada (*«movió con idea de...»*), atenuando las preexistentes y generando un resumen didáctico en español.
  - **JCA + Respuestas de Stockfish (Top 3):** superpone a las amenazas rojas del rival las **3 mejores respuestas de Stockfish** (`MultiPV = 3`, `depth 12` / `movetime 550 ms`) mediante **flechas azules de grosor uniforme**, círculos numerados `1`, `2`, `3` en la casilla destino (configurables vía `showRankBadges`) y listado de líneas `1)`, `2)`, `3)` de 4–5 jugadas en el idioma de notación activo (`es`/`en`). Incluye inicio perezoso del Web Worker, *debounce* (`250 ms`), caché LRU en memoria por FEN y cancelación limpia.
  - **Indicador de coincidencia con el motor (`findMatchingStockfishMove`):** cuando la jugada realizada coincide con alguna de las 3 sugerencias de Stockfish de la posición anterior, la resalta con un **círculo verde** en su casilla destino y una insignia verde en el panel.
- **Capa SVG independiente en [`shared/js/board.js`](shared/js/board.js):** añadido `analysisShapes` (`setAnalysisShapes` / `clearAnalysisShapes`) con soporte opcional de flechas punteadas, `opacity`, `radius` y `fontSize` sin sobrescribir anotaciones PGN ni dibujos del usuario.
- **Soporte MultiPV en [`shared/js/stockfish_engine.js`](shared/js/stockfish_engine.js):** añadido `requestMultiPvAnalysis()` y `parseUciInfoLine()` con filtrado de `lowerbound`/`upperbound` y cancelación segura por `requestId`.
- **Ubicación y diseño visual (`shared/js/app.js`, `shared/css/styles.css`):** integrado exclusivamente en *Catálogo de Variantes*, debajo del panel PGN y alineado al borde inferior de los botones de navegación en escritorio, con soporte completo para Modo Claro y Modo Oscuro.

### Pruebas y auditoría
- Ampliada la suite de pruebas en `tests/test_pipeline_and_audit.py` (**27 pruebas unitarias**) y auditoría automática del desacoplamiento de `shared/js/jca.js` mediante `verificar_proyecto.py`.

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
