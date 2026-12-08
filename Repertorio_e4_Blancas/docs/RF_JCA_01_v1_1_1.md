# REQUERIMIENTO FUNCIONAL: Análisis JCA y Sugerencias de Motor en Catálogo de Variantes

**Proyecto:** Entrenador de Aperturas de Ajedrez  
**Módulo:** *Catálogo de Variantes* (`ov-board`)  
**Tipo:** Nueva funcionalidad  
**Identificador:** `RF-JCA-01`  
**Versión objetivo:** `v1.1.1`  
**Módulo desacoplado del núcleo:** `shared/js/jca.js`

---

## 1. Objetivo

Incorporar en la vista **Catálogo de Variantes** una herramienta visual y desacoplada de análisis que permita al estudiante:

1. Comprender las intenciones tácticas detrás de la última jugada del adversario mediante el principio **Jaques, Capturas y Amenazas (JCA)** (*«¿cuál es la idea de ese movimiento?»* / *«movió con idea de...»*).
2. Consultar opcionalmente las **3 mejores jugadas candidatas de Stockfish** (`MultiPV = 3`) desde cualquier posición de la variante, junto con su continuación principal de 4 a 5 jugadas y flechas azules sobre el tablero.

---

## 2. Alcance de vistas y opciones del selector

La herramienta se incorpora **exclusivamente en *Catálogo de Variantes*** (`#ov-study-view`). No se muestra en *Entrenar contra Stockfish*, *Adivina el Movimiento* ni *Memorizar Variante*, preservando la práctica autónoma en esas vistas.

### Ubicación visual

El panel de análisis se ubica en la **columna derecha**, inmediatamente **debajo del área que muestra las jugadas (panel PGN)**. En vista de escritorio (dos columnas), su borde inferior se alinea visualmente con el límite inferior de los botones de navegación del tablero (`|<-`, `<`, `>`, `->|`, `⇅`), ajustando la altura desplazable del PGN.

### Opciones del grupo de selección única (radio buttons)

Las opciones son mutuamente excluyentes y la primera es siempre la predeterminada al abrir una variante o cambiar de pestaña:

1. **No mostrar análisis** *(predeterminada)*: tablero limpio, sin flechas ni círculos adicionales y con el motor detenido.
2. **Analizar idea del rival (JCA)**: analiza los jaques, capturas y amenazas del último bando que movió (*«¿cuál es la idea de ese movimiento?»*). Se deshabilita o muestra aviso informativo en la posición inicial (ply 0) cuando no existe jugada previa.
3. **JCA + Respuestas de Stockfish (Top 3)**: mantiene activas las amenazas rojas de JCA (idea del último movimiento del rival) y superpone de forma asíncrona las **3 mejores respuestas** de Stockfish (`MultiPV = 3`) con flechas azules de grosor uniforme (y círculos numerados `1`, `2`, `3` en la casilla destino) y líneas de 4–5 jugadas (`1)`, `2)`, `3)`). En la posición inicial (ply 0) muestra directamente las 3 mejores opciones iniciales del motor.

> **Nota sobre «Analizar desde mi perspectiva»:** Tras la prueba de Etapa 1 se retira de la interfaz por resultar confusa al navegar jugadas alternadas en *Catálogo de Variantes*; la capacidad interna se conserva en `shared/js/jca.js` por si se reutiliza en un módulo táctico futuro.

---

## 3. Reglas de detección y representación visual

Los indicadores se dibujan en una **capa SVG independiente** de [board.js](file:///home/oramas/proyectos/RepertorioAperturas/Repertorio_e4_Blancas/shared/js/board.js) (`analysisShapes`), sin sobrescribir anotaciones PGN (`[%cal]`, `[%csl]`, `[%cnl]`) ni dibujos con clic derecho (`userShapes`).

### 3.1. Modo «Analizar idea del rival (JCA)»

- **Jaques activos:** cuando la última jugada del rival dejó al rey en jaque, flecha roja directa `atacante → rey` y círculo rojo sobre el rey.
- **Capturas y amenazas legales:** flechas rojas desde las piezas atacantes hasta sus objetivos y círculo rojo en la pieza atacada (respetando clavadas del propio rival y limpiando *en passant* al invertir turno).
- **Jaques disponibles en 1 tiempo:** flecha roja `origen → casilla destino del jaque` (consolidando descubiertos puros con ≥ 3 destinos para evitar saturación) y círculo rojo en el rey objetivo.
- **Piezas colgando / insuficientemente defendidas *(Etapa 2)*:** círculo **amarillo** (con prioridad sobre el círculo rojo) calculado mediante mapa de atacantes/defensores (rayos X y clavadas) + **SEE** ligero, además de comparación `prevFen` vs. `currentFen` para resaltar amenazas nuevas introducidas por la última jugada.

### 3.2. Modo «JCA + Respuestas de Stockfish (Top 3)»

- Mantiene visibles de inmediato (0 ms) las flechas y círculos rojos del análisis JCA del rival para visualizar qué amenazas están activas.
- Ejecuta Stockfish local (`stockfish-19-lite-single.wasm`) en Web Worker con `MultiPV = 3`, `Skill Level = 20` y presupuesto acotado (`depth 12` / `movetime 550 ms`).
- Muestra las 3 mejores respuestas (`1)`, `2)`, `3)`) del bando al turno con evaluación estándar (`+0.3`, `-1.2`, `+M3`) y hasta **4–5 jugadas** (8–9 medias jugadas) en el idioma de notación configurado (`es` / `en`).
- Superpone las 3 mejores respuestas sobre el tablero mediante **flechas azules de grosor uniforme** (alto contraste en los tres temas de tablero y ambos temas Claro/Oscuro) con círculos numerados `1`, `2`, `3` centrados en la casilla destino (configurables mediante `showRankBadges`).
- Si la jugada realizada coincide con alguna de las 3 sugerencias del motor para la posición anterior (`prevFen`), se resalta con un **círculo verde** en su casilla destino y un indicador textual verde en el panel (p. ej., *«✓ Jugada realizada coincide con la opción #1 de Stockfish»*).

### 3.3. Control de rendimiento y estabilidad (Stockfish)

Para evitar sobrecarga o inestabilidad durante la navegación:

1. **Inicio perezoso (*lazy init*):** el Web Worker no se crea mientras el usuario no seleccione el modo Stockfish.
2. **Debounce (`250 ms`):** al navegar rápido con `<` / `>`, solo se consulta al motor al estabilizarse la posición.
3. **Cancelación por `requestId` + `stop` + `isready/readyok`:** descarta resultados de posiciones anteriores.
4. **Caché en memoria por FEN** (últimas 50 posiciones): retroceder y volver a avanzar sobre posiciones ya calculadas responde de forma instantánea (`0 ms`).
5. **Liberación limpia:** al desactivar, cambiar de variante o salir de *Catálogo de Variantes*, se detiene/termina el worker.
6. **Carácter desacoplado y reversible:** puede desactivarse mediante configuración (`enableStockfish: false`) si se detecta cualquier problema en equipos limitados.

---

## 4. Plan de implementación por etapas (`v1.1.1`)

| Etapa | Alcance | Estado |
| :--- | :--- | :--- |
| **Etapa 1** | Capa `analysisShapes` en `board.js`; módulo desacoplado `shared/js/jca.js`; detección legal de jaques y capturas; controles radio button y pruebas iniciales. | Completada |
| **Etapa 1.5 (Cierre Etapa 1)** | Alcance exclusivo en *Catálogo de Variantes*; retiro de JCA en *Entrenar contra Stockfish*; retiro de «mi perspectiva» en UI; reubicación del panel debajo del PGN alineado al borde inferior de los botones de navegación; incorporación de **JCA + Respuestas de Stockfish (Top 3)** (`MultiPV = 3`) con flechas azules de grosor uniforme, círculos `1/2/3`, círculo verde de coincidencia, caché por FEN y *debounce*. | Completada |
| **Etapa 2** | Mapa de atacantes/defensores con rayos X y clavadas; cálculo **SEE** para piezas colgando/insuficientemente defendidas (círculo amarillo con prioridad); comparación `prevFen` vs. `currentFen` para distinguir amenazas **nuevas** de la última jugada (*«Idea de la jugada»*); cierre oficial **`v1.1.1`** y `CHANGELOG.md`. | Completada |

---

## 5. Criterios de aceptación (`RF-JCA-01`)

1. El panel de análisis aparece únicamente en *Catálogo de Variantes*, debajo del panel PGN y alineado visualmente con el borde inferior de los botones de navegación del tablero en escritorio.
2. El grupo de radio buttons es mutuamente excluyente y ofrece: *«No mostrar análisis»*, *«Analizar idea del rival (JCA)»* y *«JCA + Respuestas de Stockfish (Top 3)»*.
3. *«No mostrar análisis»* está seleccionada por defecto al abrir una variante o cambiar de pestaña y limpia todos los indicadores sin afectar anotaciones PGN ni dibujos del usuario.
4. *«Analizar idea del rival (JCA)»* identifica jaques activos, jaques disponibles y capturas legales del último bando que movió, y se deshabilita en ply 0 sin dejar indicadores obsoletos.
5. *«JCA + Respuestas de Stockfish (Top 3)»* mantiene visibles las amenazas rojas del rival y superpone hasta 3 respuestas candidatas (`1)`, `2)`, `3)`) de 4–5 jugadas con flechas azules de grosor uniforme y círculos `1`, `2`, `3` (incluyendo la posición inicial), usando inicio perezoso, *debounce*, caché por FEN y cancelación limpia.
6. *(Etapa 2)* Se identifican piezas colgando o insuficientemente defendidas (círculo amarillo prioritario) y amenazas nuevas introducidas por la última jugada.
7. La herramienta no modifica la variante, el historial PGN ni las estadísticas, y supera `verificar_proyecto.py` (desacoplamiento estricto del núcleo) y la suite de pruebas.

---

## 6. Pendiente para evaluación en futuras versiones (Etapa 3 opcional)

- **Validación de amenaza real mediante *null-move threat* con Stockfish (`MultiPV = 1`):** ejecutar una consulta secuencial ligera (`depth 8–10` / `movetime ~180 ms`, cacheada por FEN) sobre `flipFenTurn(fen)` cuando el rey no está en jaque, con umbral de ganancia mínima (ej. `>= +1.2` peones o mate), para:
  1. Validar si una amenaza reportada por JCA es realmente favorable para el rival (descartando peones envenenados o trampas).
  2. Detectar amenazas ocultas de 2 jugadas (tenedores, mates o encierros de pieza) que no son capturas directas inmediatas.

