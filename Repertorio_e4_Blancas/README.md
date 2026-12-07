# Entrenador de Aperturas de Ajedrez — Base Reutilizable (`v1.1.0`)

Aplicación web interactiva y **base arquitectónica modular** diseñada para el estudio, la memorización y la práctica estructurada de repertorios de aperturas de ajedrez a partir de archivos PGN comentados.

Su núcleo gráfico, de navegación, reloj y entrenamiento con motor (`shared/js/config.js`, `chess_utils.js`, `board.js`, `pgn.js`, `game_viewer.js`, `chess_clock.js`, `stockfish_engine.js` y `stockfish_session.js`) está **completamente desacoplado** del entrenador de aperturas (`storage.js` y `app.js`), de modo que puede reutilizarse directamente como base para nuevos proyectos relacionados (entrenadores de táctica, finales, visores de partidas magistrales o cursos interactivos).

Puede ejecutarse localmente mediante el servidor HTTP ligero incluido en Python o desplegarse como sitio web estático. Es **100 % offline** y no depende de CDNs externos.

---

## Características principales (`v1.1.0`)

- **Catálogo general automático (`index.html`):** Detecta los módulos de apertura instalados, muestra su rango de códigos ECO y descripción pedagógica, e incluye conmutador de tema Claro / Oscuro sincronizado.
- **Modo Estudio — Catálogo de variantes:** Recorre jugada a jugada la línea principal y sus subvariantes de un nivel mediante una **barra compacta de navegación** (`|<-`, `<`, `>`, `->|`, `⇅`) impulsada por la clase base `ChessGameViewer`. Soporta comentarios en español, símbolos de evaluación (`!`, `?`, `!!`, `??`, `!?`, `?!`, `±`, `∓`, `=`, `∞`) y anotaciones visuales sobre el tablero:
  - Flechas de colores (`[%cal]`).
  - Círculos sobre casillas (`[%csl]`).
  - Números circulados del `0` al `9` (`[%cnl]`).
  - Dibujo libre interactivo con el botón derecho del ratón.
- **Modo Práctica — Adivina el movimiento:** Evalúa 10 posiciones aleatorias dentro de una variante con retroalimentación inmediata y pistas progresivas en dos niveles.
- **Modo Práctica — Memorizar variante:** Permite reproducir una línea completa desde la primera jugada con respuesta automática del bando rival.
- **Modo Práctica — Entrenar contra Stockfish:** Permite jugar de inmediato contra el motor local **Stockfish 19 WebAssembly** (`lite-single` en Web Worker, 100 % offline) con valores por defecto (*Posición aleatoria*, color predeterminado de la apertura, nivel *Intermedio* y *Sin reloj*), y configurar posición específica, color, **4 niveles de dificultad** (*Principiante*, *Intermedio*, *Avanzado*, *Maestro*) y **control de tiempo** (`3+2`, `5+3`, `10+5`, `15+10`) mediante ventana modal. Incluye indicador de turno en vivo, panel *Jugadas del entrenamiento* con descarga manual de PGN y total independencia de estadísticas.
- **Sistema de aprendizaje — Plan diario y progreso:** Planificación secuencial de 30 días, seguimiento de rachas en horario local, dominio por variante, control manual de líneas dominadas y logros desbloqueables en `localStorage`.
- **Personalización visual:** Alternancia inmediata entre **Modo Claro y Modo Oscuro** (persistente y compartida con el catálogo raíz), selección de bando, notación algebraica en español (`C, A, T, D, R`) o internacional (`N, B, R, Q, K`), tres estilos de tablero (*Clásico*, *Gris estilo Lichess* y *Verde estilo Chess.com*) y cuatro conjuntos de piezas (*Merida Shadow*, *Merida Vector*, *Chessmonk* y *Leipzig*).

---

## Núcleo reutilizable desacoplado (`shared/js/`)

Para reutilizar el tablero, la memoria interna de jugadas, los controles y el visor PGN en otro proyecto de ajedrez, basta con incluir `shared/libs/chess.js`, los estilos de `shared/css/` y los 5 módulos puros del núcleo (sin `storage.js`, sin `localStorage` y sin `OPENING_DATA`):

```html
<div id="mi-tablero"></div>
<div id="mi-pgn"></div>
<script src="../shared/libs/chess.js"></script>
<script type="module">
  import { ChessGameViewer } from '../shared/js/game_viewer.js';

  const viewer = new ChessGameViewer({
    boardContainerId: 'mi-tablero',
    pgnContainerId: 'mi-pgn',
    flipped: false,
    piecesBasePath: '../shared/pieces',
    pieceSet: 'merida-shadow',
    notationLang: 'es'
  });

  viewer.bindControls({
    startBtn: 'btn-start',
    prevBtn: 'btn-prev',
    nextBtn: 'btn-next',
    endBtn: 'btn-end',
    flipBtn: 'btn-flip'
  });

  viewer.loadLine({
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4'],
    nodes: [] // Opcional: comentarios, NAGs, shapes y subvariations
  });
</script>
```

La auditoría (`verificar_proyecto.py`) y la suite `tests/` verifican automáticamente que estos 5 módulos del núcleo nunca se acoplen a `storage.js`, `localStorage` ni `OPENING_DATA`. Consulta [`docs/ARQUITECTURA_SISTEMA.md`](docs/ARQUITECTURA_SISTEMA.md) para el detalle completo de la API.

---

## Requisitos del sistema

- **Python:** Versión `3.10` o superior.
- **Dependencia de Python:** `python-chess >= 1.10.0` (instalada vía `requirements.txt`).
- **Navegador web:** Versión moderna de Brave, Google Chrome, Chromium, Firefox o Microsoft Edge.
- **Resolución recomendada:** `1800 × 1600 px`, para visualizar simultáneamente el tablero, la notación PGN y los paneles laterales.

---

## Instalación y puesta en marcha

1. **Clonar el repositorio:**

   ```bash
   git clone <URL_DEL_REPOSITORIO>
   cd <NOMBRE_DE_LA_CARPETA>
   ```

2. **Crear y activar un entorno virtual (recomendado):**

   En Linux:

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   ```

   En Windows:

   ```powershell
   py -m venv .venv
   .venv\Scripts\activate
   ```

3. **Instalar las dependencias de Python:**

   ```bash
   python -m pip install -r requirements.txt
   ```

4. **Compilar los repertorios y generar el índice general:**

   ```bash
   python build_opening_data.py
   python generar_indice.py
   ```

5. **Verificar la integridad del proyecto y ejecutar las pruebas unitarias:**

   ```bash
   python verificar_proyecto.py
   python -m unittest discover -s tests -v
   ```

6. **Iniciar el servidor web local:**

   ```bash
   python iniciar_servidor_local.py
   ```

   Disponible en `http://127.0.0.1:8000/index.html` (abre ventana automática de `1800 × 1600 px`).

7. **Iniciar el servidor sin abrir navegador:**

   ```bash
   python iniciar_servidor_local.py --no-browser --port 8000
   ```

---

## Cómo agregar una nueva apertura

1. Crea una subcarpeta en la raíz (por ejemplo, `defensa_caro_kann/`) tomando como plantilla `index.html` y `pgn/variations/` de un módulo existente.
2. Añade `pgn/variations/resumen_apertura.txt` con las secciones `[NOMBRE_APERTURA]`, `[SUBTITULO]`, `[PERSPECTIVA]`, `[ETIQUETAS]` y `[DESCRIPCION]`.
3. Coloca un único archivo `.pgn` con las variantes del repertorio en `pgn/variations/`.
4. Reconstruye y valida:

   ```bash
   python build_opening_data.py
   python generar_indice.py
   python verificar_proyecto.py
   python -m unittest discover -s tests -v
   ```

---

## Flujo recomendado con Git y GitHub (Release `v1.1.0`)

El repositorio incluye `.gitignore`, `.gitattributes`, `LICENSE`, `CHANGELOG.md` y pruebas automatizadas para publicar **`v1.1.0`** sobre tu repositorio base `v1.0.0` en GitHub:

```bash
git status
git add .
git commit -m "Release v1.1.0: Núcleo desacoplado, Stockfish 19 Web, reloj, temas y mejoras UI"
git tag -a v1.1.0 -m "Versión oficial 1.1.0"
git push origin main --tags
```

Para desarrollar futuras versiones o proyectos derivados, trabaja en ramas dedicadas (`git checkout -b feat/nombre-cambio`) y verifica siempre `python verificar_proyecto.py` y `python -m unittest discover -s tests -v` antes de fusionar en `main`. Consulta [`CHANGELOG.md`](CHANGELOG.md) para el historial de cambios.

---

## Créditos y reconocimientos

- **Idea original:** Concepto tomado y adaptado del Entrenador de Aperturas incluido al adquirir el paquete *Entrenador de Aperturas*.
- **Conceptualización, rediseño pedagógico, redacción de requerimientos, auditoría independiente y contribuciones de código:** Raúl Oramas Bustillos (`roramas@gmail.com`).
- **Generación automática de código:** Gemini (IA de Google), siguiendo las especificaciones, revisión y directrices del autor del proyecto.
- **Auditoría independiente y apoyo en la redacción de requerimientos:** ChatGPT (OpenAI).
- **Bibliotecas y recursos de terceros:**
  - **`python-chess` (`chess` y `chess.pgn`):** biblioteca de Python creada por Niklas Fiekas (licencia GNU GPL v3.0+), utilizada para el procesamiento y la validación de partidas PGN.
  - **Stockfish Web (`stockfish-19-lite-single`):** motor de ajedrez Stockfish compilado a WebAssembly (`nmrugg/stockfish.js` / Stockfish Team, licencia GNU GPL v3.0, ver `shared/libs/stockfish/LICENSE`), ejecutado localmente en un Web Worker para el modo *Entrenar contra Stockfish*.
  - **Tablero y reglas en navegador:** el renderizador del tablero y su capa SVG (`shared/js/board.js`) no utilizan bibliotecas externas; la validación de jugadas en el navegador se apoya en el módulo local `shared/libs/chess.js` (compatible con la API de `chess.js`).
  - **Recursos gráficos y datos teóricos:** los conjuntos de piezas en `shared/pieces/` (como `merida-new/license.txt`) y el catálogo ECO (`shared/eco/eco.json`) mantienen las licencias y derechos de sus respectivos autores.
  
  
---

## Licencia

**Este proyecto se distribuye bajo los términos de la GNU General Public License, versión 3.0 (GNU GPL v3.0).** Permite utilizar, estudiar, modificar y redistribuir el programa, incluso con fines comerciales, siempre que se respeten las condiciones copyleft de la licencia.

El texto íntegro se encuentra en [`LICENSE`](LICENSE) y en <https://www.gnu.org/licenses/gpl-3.0.html>.

- **Aviso de copyright:** Copyright (C) 2026 Raúl Oramas Bustillos.
- **Identificador SPDX:** `GPL-3.0-only`.

La licencia de este proyecto se aplica al código propio del repositorio y no sustituye las licencias, derechos de autor ni condiciones propias de bibliotecas externas (`python-chess`, `stockfish.js` / Stockfish), tipografías, imágenes, datos ECO o conjuntos de piezas de terceros. Antes de redistribuir el repositorio, deben conservarse los avisos y licencias correspondientes a cada componente.

---

*Proyecto académico desarrollado para explorar las capacidades de la inteligencia artificial aplicada al desarrollo de software educativo.*

**Lugar y fecha:** Culiacán, Sinaloa, México. Diciembre de 2026.
