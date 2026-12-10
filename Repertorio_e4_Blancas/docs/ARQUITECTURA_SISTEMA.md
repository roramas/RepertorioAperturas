# Documentación técnica del sistema — Entrenador de Aperturas (`v1.1.4` Base Modular + JCA-Stockfish + UI Unificada)

> **Nota:** `CONST.py` incluye `"docs"` y `"tests"` dentro de `EXCLUDED_ROOT_DIRS`. Por lo tanto, la documentación en `docs/` y las pruebas en `tests/` no interfieren con `build_opening_data.py`, `generar_indice.py` ni `verificar_proyecto.py`.

## 1. Visión general de la arquitectura

El sistema está diseñado como una **clase base reutilizable** para aplicaciones web educativas de ajedrez, organizada en tres capas estrictamente desacopladas:

1. **Capa de compilación y automatización (Python):** scripts de construcción, generación del catálogo raíz, auditoría y servidor local (`CONST.py`, `build_opening_data.py`, `generar_indice.py`, `verificar_proyecto.py`, `iniciar_servidor_local.py`).
2. **Núcleo reutilizable de ajedrez en frontend (`shared/js/` — Core):** módulos ES puros y autocontenidos (`config.js`, `chess_utils.js`, `board.js`, `jca.js`, `pgn.js`, `game_viewer.js`, `chess_clock.js`, `stockfish_engine.js`, `stockfish_session.js`) que encapsulan el tablero visual, el análisis táctico JCA/SEE y Top 3 de Stockfish, los controles de navegación, la memoria interna de jugadas/subvariantes, la notación PGN, el reloj con incremento y las sesiones de juego contra Stockfish en Web Worker. **No dependen de `OPENING_DATA`, `localStorage` ni `storage.js`**, por lo que pueden copiarse o reutilizarse como base en otros proyectos (táctica, finales, visores de partidas, cursos).
3. **Capa de aplicación de aperturas (`shared/js/storage.js` y `shared/js/app.js`):** consume `OPENING_DATA`, gestiona la persistencia en `localStorage`, las 7 vistas del entrenador (*Estadísticas de aprendizaje*, *Catálogo de Variantes*, *Adivina el Movimiento*, *Memorizar Variante*, *Entrenar contra Stockfish*, *Plan Diario* y *Progreso*), mini-diagramas unificados en todas las listas de variantes y el selector de preferencias (incluyendo Modo Claro / Oscuro).

```mermaid
flowchart TB
    subgraph CORE["Núcleo Reutilizable Desacoplado (sin OPENING_DATA ni localStorage)"]
        CFG["config.js"]
        UTL["chess_utils.js"]
        BRD["board.js (createVisualBoard)"]
        PGN["pgn.js (renderPgn, pistas, formas)"]
        GVW["game_viewer.js (class ChessGameViewer)"]
        CFG --> BRD
        CFG --> PGN
        UTL --> BRD
        UTL --> PGN
        UTL --> GVW
        BRD --> GVW
        PGN --> GVW
    end

    subgraph APP["Capa de Aplicación — Entrenador de Aperturas"]
        STO["storage.js (localStorage + OPENING_DATA)"]
        APPJS["app.js (6 vistas y modales)"]
        CFG --> STO
        UTL --> STO
        STO --> APPJS
        BRD --> APPJS
        PGN --> APPJS
        GVW --> APPJS
    end
```

## 2. Estructura de directorios

```text
├── CONST.py                     # Constantes globales, rutas, núcleo desacoplado y reglas de auditoría
├── version.txt                  # Versión oficial del sistema (1.1.3)
├── requirements.txt             # Dependencias de Python (python-chess>=1.10.0)
├── README.md                    # Guía de instalación, uso del núcleo reutilizable y Git/GitHub
├── CHANGELOG.md                 # Registro de cambios por versión
├── LICENSE                      # Licencia GNU GPL v3.0
├── .gitignore                   # Exclusiones de entorno virtual, cachés y logs
├── .gitattributes               # Normalización UTF-8 LF y reglas de archivos binarios
├── index.html                   # Catálogo general generado por generar_indice.py
├── build_opening_data.py        # Compilador principal: PGN -> opening_data.js (con coverFen/previewFen) y apertura.json
├── generar_indice.py            # Generador del catálogo raíz index.html (con mini-diagramas y Claro/Oscuro)
├── iniciar_servidor_local.py    # Servidor HTTP local con cabeceras COOP/COEP y logging
├── verificar_proyecto.py        # Auditoría integral y verificación de desacoplamiento del núcleo
├── docs/
│   ├── ARQUITECTURA_SISTEMA.md  # Documentación técnica del sistema
│   ├── RF_v1_1_3.md             # Requerimiento funcional y cierre v1.1.3
│   ├── benchmark_v1_1_3/        # Laboratorio local de calibración Lichess vs. Stockfish
│   └── REQUERIMIENTOS_v1_1.0.md # Hoja de ruta posterior a v1.0.0
├── tests/
│   ├── test_build_opening_data.py    # Pruebas unitarias de compilación PGN, ECO y formas
│   └── test_pipeline_and_audit.py    # Pruebas de índice, auditoría, UI y desacoplamiento
├── shared/
│   ├── css/
│   │   ├── blast.css            # Estilos base y utilidades tipográficas
│   │   └── styles.css           # Sistema de diseño, Modo Claro/Oscuro, tableros y controles
│   ├── eco/
│   │   └── eco.json             # Catálogo maestro de códigos ECO y nombres oficiales
│   ├── imgs/                    # Logo, favicons e iconos compartidos
│   ├── js/
│   │   ├── config.js            # [CORE] Constantes de interfaz, temas, piezas, NAG y colores SVG
│   │   ├── chess_utils.js       # [CORE] Utilidades puras de ajedrez (SAN, chessAt, legales)
│   │   ├── board.js             # [CORE] Renderizador del tablero, piezas, clic/arrastre y capa SVG
│   │   ├── jca.js               # [CORE] Análisis táctico JCA (jaques, capturas, SEE/colgando, diff) y Stockfish Top 3
│   │   ├── pgn.js               # [CORE] Renderizado PGN, subvariantes, formas y pistas
│   │   ├── game_viewer.js       # [CORE] Clase base ChessGameViewer (memoria + tablero + PGN + controles)
│   │   ├── chess_clock.js       # [CORE] Reloj ChessClock con delta real, incremento y detección de bandera
│   │   ├── stockfish_engine.js  # [CORE] Adaptador UCI StockfishEngine sobre Web Worker (inicio perezoso)
│   │   ├── stockfish_session.js # [CORE] Controlador StockfishTrainerSession (dificultad, reloj, sin PGN/stats)
│   │   ├── storage.js           # [APP] Persistencia localStorage por apertura y preferencias
│   │   └── app.js               # [APP] Controlador principal de las 7 vistas y modales
│   ├── libs/
│   │   ├── chess.js             # Biblioteca local para las reglas del ajedrez
│   │   └── stockfish/           # Motor Stockfish 19 WASM lite-single (JS + WASM + LICENSE GPL-3.0)
│   └── pieces/                  # 4 conjuntos gráficos de piezas (48 archivos en total)
│       ├── chessmonk/           # SVG vectorial
│       ├── leipzig/             # SVG vectorial
│       ├── merida-new/          # SVG vectorial (+ license.txt)
│       └── merida-shadow/       # PNG con sombra
└── <carpeta_apertura>/          # Ejemplos: defensa_alekhine/, defensa_siciliana/
    ├── index.html               # Interfaz principal del módulo de apertura
    ├── opening_data.js          # Datos compilados de variantes y nodos (autogenerado)
    ├── config/
    │   └── apertura.json        # Metadatos consumidos por generar_indice.py (autogenerado)
    └── pgn/
        └── variations/
            ├── resumen_apertura.txt  # Metadatos editoriales en español
            └── variantes.pgn         # Archivo PGN multiparida del repertorio
```

## 3. Flujo de datos (pipeline de construcción)

```text
[resumen_apertura.txt] + [variantes.pgn] + [shared/eco/eco.json]
                                |
                                v
                    build_opening_data.py (CONST.py)
                                |
                +---------------+---------------+
                |                               |
                v                               v
     <apertura>/opening_data.js      <apertura>/config/apertura.json
                |                               |
                +---------------+---------------+
                                |
                                v
                       generar_indice.py
                                |
                                v
                        index.html (raíz)
```

### 3.1. Formato de `resumen_apertura.txt`

Ubicado en `<apertura>/pgn/variations/resumen_apertura.txt`, admite las secciones:
- **`[NOMBRE_APERTURA]`:** título de la apertura.
- **`[SUBTITULO]`:** descripción breve mostrada en tarjetas y encabezados.
- **`[PERSPECTIVA]`:** `Blancas` / `Negras` (o `White` / `Black`); define orientación inicial y bando evaluado.
- **`[ETIQUETAS]`:** palabras clave separadas por comas.
- **`[DESCRIPCION]`:** texto pedagógico de la apertura.

### 3.2. Convenciones de anotación PGN soportadas

- **Comentarios textuales:** `{Texto explicativo}`.
- **Subvariantes:** ramificaciones de un nivel `(6... Bf5 ...)` navegables por clic.
- **Símbolos NAG:** `$1`–`$8`, `$10`, `$11`, `$13`, `$14`–`$19`, `$22`, `$32`, `$36`, `$40`, `$132`.
- **Anotaciones gráficas (múltiples bloques soportados por comentario):**
  - Flechas: `[%cal Ge4e5,Rf6d5]` (`G`, `R`, `Y`, `B`).
  - Círculos: `[%csl Gf6,Ye4]`.
  - Números circulados (0–9): `[%cnl Ge4:1,Rd5:2]`.

## 4. Arquitectura del frontend y API de `ChessGameViewer`

### 4.1. Responsabilidades de los módulos JS

| Módulo | Capa | Responsabilidad |
| :--- | :--- | :--- |
| `shared/js/config.js` | **CORE** | Centraliza `APP_VERSION`, `TAB_LABELS`, `BOARD_THEMES`, `UI_THEMES`, `UI_THEME_STORAGE_KEY`, `PIECE_SETS`, `PGN_NAG_SYMBOLS`, colores SVG y parámetros de práctica. |
| `shared/js/chess_utils.js` | **CORE** | Utilidades puras sin DOM ni estado global: `formatSan`, `normalizeSan`, `chessAt`, `getLegalDestsMap`, `findMoveDetailsForSan` y `moveMatchesExpected`. |
| `shared/js/board.js` | **CORE** | `createVisualBoard(containerOrId, chess, opts)`: renderiza tablero de 64 casillas, clic y drag-and-drop interactivo (resaltado inmediato de origen y destinos legales, pieza flotante y resalte de destino al arrastrar), dibujo con clic derecho, capas SVG independientes (`customShapes`, `analysisShapes`, `userShapes`) e insignias de análisis (`analysisBadges`). Recibe `getPieceImageUrl` e `isDrawingEnabled` por inyección de dependencias. |
| `shared/js/jca.js` | **CORE** | Análisis táctico JCA-Stockfish (`analyzeTacticalPosition`, `detectPins`, `evaluateSquareExchange` SEE con rayos X y clavadas, `classifyEngineScore`, `buildMatchLegendInfo`), sugerencias Top 3 de Stockfish con caché LRU y *debounce*, barra vertical de evaluación y controlador ON/OFF `JcaBoardController`. |
| `shared/js/pgn.js` | **CORE** | Renderiza notación PGN, subvariantes, NAGs, comentarios, extracción múltiple de formas y pistas en dos pasos, recibiendo el idioma de notación por parámetro (`'es'`/`'en'`). |
| `shared/js/game_viewer.js` | **CORE** | Clase base **`ChessGameViewer`**: encapsula la memoria interna de jugadas (`moves`, `nodes`, `moveIdx`, `subvar`, `mainChess`, `displayChess`), el controlador de tablero, la sincronización del visor PGN y la vinculación de controles de navegación. |
| `shared/js/chess_clock.js` | **CORE** | Clase **`ChessClock`** y `formatClockMs`: reloj de ajedrez desacoplado basado en delta de tiempo real, soporte de incremento por jugada, aviso de apuro (`< 20 s`) y evento de caída de bandera (`onFlag`). |
| `shared/js/stockfish_engine.js` | **CORE** | Clase **`StockfishEngine`**: adaptador UCI sobre Web Worker con inicio perezoso (`init`), `Skill Level` dinámico, límite combinado `depth`/`movetime`, sincronización `uciok`/`readyok`, aislamiento por `requestId` y liberación limpia (`stop`, `terminate`). |
| `shared/js/stockfish_session.js` | **CORE** | Clase **`StockfishTrainerSession`**: gestiona la selección aleatoria o específica de posición (FEN completo), color del usuario, 4 niveles de dificultad, control de tiempo integrado con `ChessClock`, primer movimiento automático del motor, indicador de turno y limpieza temporal sin estadísticas ni PGN. |
| `shared/js/storage.js` | **APP** | Persistencia en `localStorage` bajo `chess_sys_es_<shortCode>` y `chess_sys_ui_theme`; cálculo de dominio, racha en horario local y preferencias de usuario. |
| `shared/js/app.js` | **APP** | Coordina las siete vistas del entrenador, instancia `ChessGameViewer` y `StockfishTrainerSession`, y gestiona los modales de configuración, guía, créditos y reinicio. |

### 4.2. Interfaz pública de `ChessGameViewer`

| Método | Descripción |
| :--- | :--- |
| `new ChessGameViewer(options)` | Inicializa el visor desacoplado con contenedores (`boardContainerId`, `pgnContainerId`), callbacks opcionales (`getNotationLang`, `getPieceImageUrl`, `isDrawingEnabled`, `onStateChange`) y constructor `ChessCtor`. |
| `loadLine({ moves, nodes, flipped })` | Carga una nueva partida o variante en memoria interna y renderiza la posición inicial. |
| `step(dir)` | Avanza (`+1`) o retrocede (`-1`) una media jugada, saliendo limpiamente de cualquier subvariante. |
| `goToMove(ply)` / `goToStart()` / `goToEnd()` | Posiciona la memoria interna y el tablero en cualquier media jugada de la línea principal. |
| `goToSubvariation(branchAt, subIdx, subMoveIdx)` | Reconstruye y despliega una posición dentro de una subvariante junto con sus formas SVG y NAGs. |
| `flip()` / `setOrientation(side)` / `getOrientation()` | Controla la orientación del tablero (`'white'` o `'black'`). |
| `bindControls({ startBtn, prevBtn, nextBtn, endBtn, flipBtn })` | Conecta botones DOM estándar (`|<-`, `<`, `>`, `->|`, `⇅`) al visor en una sola llamada. |
| `getState()` | Devuelve una instantánea de solo lectura `{ moveIdx, totalMoves, subvar, fen, orientation, lastMove }`. |
| `refresh()` / `syncBoard()` / `clearUserShapes()` / `destroy()` | Sincronización de interfaz y liberación de recursos. |

## 5. Persistencia de datos (`localStorage`)

Cada apertura persiste su estado bajo `chess_sys_es_<shortCode>`:
- **`varStats` / `posStats`:** intentos, aciertos y dominio por variante/posición.
- **`recallResults` / `rcResults`:** mejores marcas en *Adivina el Movimiento* y *Memorizar Variante*.
- **`daysDone` / `tasksDone` / `dailyPerf`:** seguimiento de 30 días y racha en fecha local (`YYYY-MM-DD`).
- **`checklist`:** variantes marcadas manualmente como dominadas.
- **`settings`:** `side`, `sideCustomized`, `notationLang`, `drawingEnabled`, `boardTheme`, `pieceSet` y `uiTheme`.
- **`chess_sys_ui_theme` (clave global compartida):** sincroniza el tema visual (`light` / `dark`) entre el catálogo raíz `index.html` y todos los módulos de apertura.

## 6. Servidor local, auditoría y pruebas

- **`iniciar_servidor_local.py`:** servidor HTTP multihilo (`ThreadingTCPServer`) con cabeceras `Cross-Origin-Opener-Policy: same-origin` y `Cross-Origin-Embedder-Policy: require-corp` (preparado para futuras integraciones locales WebAssembly como `stockfish.js`), gestión de favicons y registro en `servidor.log`.
- **`verificar_proyecto.py`:** utiliza `CONST.py` para validar archivos compartidos (incluidos `chess_utils.js`, `game_viewer.js`, `chess_clock.js`, `stockfish_engine.js` y `stockfish_session.js`), 48 archivos de piezas (4 conjuntos × 12), favicons en `shared/imgs/`, ausencia de CDNs, balance HTML, sincronización `apertura.json` ↔ `opening_data.js`, legalidad/FEN de líneas principales y subvariantes, y **desacoplamiento estricto del núcleo** (`audit_core_decoupling()`).
- **`tests/`:** suite `unittest` (`python -m unittest discover -s tests -v`) con 26 pruebas cubriendo compilación PGN, extracción múltiple de formas, catálogo ECO, índice raíz, auditoría, controles compactos, Modo Claro/Oscuro, entrenamiento contra Stockfish y aislamiento del núcleo reutilizable.

## 7. Lista de verificación para el release `v1.1.0` en Git / GitHub

1. **Verificar versión `1.1.0`** en `version.txt`, `CONST.py`, `shared/js/config.js`, `index.html` raíz y cada `<apertura>/index.html`.
2. **Confirmar archivos de repositorio:** `requirements.txt`, `.gitignore`, `.gitattributes`, `LICENSE`, `README.md`, `CHANGELOG.md` y `docs/ARQUITECTURA_SISTEMA.md`.
3. **Ejecutar compilación, auditoría y pruebas:**

   ```bash
   python build_opening_data.py
   python generar_indice.py
   python verificar_proyecto.py
   python -m unittest discover -s tests -v
   ```

4. **Confirmar cambios, etiquetar `v1.1.0` y publicar en GitHub:**

   ```bash
   git add .
   git commit -m "Release v1.1.0: Núcleo desacoplado, Stockfish 19 Web, reloj, temas y mejoras UI"
   git tag -a v1.1.0 -m "Versión oficial 1.1.0"
   git push origin main --tags
   ```

---

**Documento técnico — Culiacán, Sinaloa, México. Diciembre de 2026.**
