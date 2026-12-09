# REQUERIMIENTO FUNCIONAL: Refinamiento de Análisis Táctico JCA-Stockfish y Barra de Evaluación

**Proyecto:** Entrenador de Aperturas de Ajedrez  
**Identificador:** `RF-JCA-02`  
**Versión base:** `v1.1.1`  
**Versión objetivo:** `v1.1.2`  
**Módulo:** *Catálogo de Variantes* (`ov-board`)  
**Módulo desacoplado del núcleo:** `shared/js/jca.js`

---

## 1. Objetivo

Refinar la interfaz, la legibilidad visual y el motor táctico del análisis en **Catálogo de Variantes**, integrando de forma clara y no invasiva:

1. Un control simplificado **ON / OFF** (*«Analizar Posición»*) dentro de la sección **«Análisis Táctico JCA-Stockfish»**.
2. La evaluación numérica e interpretativa de **Stockfish** (con escala ajedrecística estándar y **barra de evaluación** a la izquierda del tablero).
3. La separación estricta de canales visuales: **flechas e indicadores azules** para Stockfish y **círculos de colores (rojo, amarillo, verde) sin flechas** para el análisis táctico JCA (debilidades, piezas sin defensores, fortalezas bajo tensión, clavadas absolutas/relativas y jaques disponibles).

En esta versión **no** se clasifican las jugadas como *«Buena jugada»*, *«Imprecisión»*, *«Error»* ni *«Error grave (blunder)»*.

---

## 2. Interfaz de usuario y alcance

La funcionalidad permanece exclusivamente en **Catálogo de Variantes** (`#ov-study-view`). No se incorpora en *Adivina el Movimiento*, *Memorizar Variante* ni *Entrenar contra Stockfish*, respetando la autonomía de práctica en esas vistas.

### 2.1. Sección «Análisis Táctico JCA-Stockfish»

1. Renombrar el título de la sección de *«Análisis táctico»* a **«Análisis Táctico JCA-Stockfish»**.
2. Retirar de la interfaz el grupo de 3 radio buttons (incluida la opción independiente *«Analizar idea del rival (JCA)»*). La lógica interna de análisis de perspectiva se conserva en `shared/js/jca.js` para posibles usos futuros.
3. Sustituir los radio buttons por un control único **ON / OFF** etiquetado **«Analizar Posición»**:
   - **OFF (estado inicial por defecto):** oculta todos los indicadores del tablero (círculos, flechas, insignia azul y barra de evaluación), detiene el Web Worker y mantiene el panel compacto.
   - **ON:** activa el análisis combinado JCA + Stockfish (Top 3), muestra la barra de evaluación y actualiza los indicadores al navegar por jugadas o subvariantes.
4. Al abrir una variante, regresar al listado o cambiar de pestaña, el control se restablece a **OFF** y libera limpiamente los recursos del motor.

### 2.2. Etiqueta de encabezado de sugerencias del motor

Sustituir la etiqueta anterior (*«Blancas · SF Top 3 (p.12)»*) por una leyenda directa y legible:

- En posición inicial (ply 0): **«3 mejores opciones iniciales (4–5 jugadas) · Turno: Blancas»**
- En el resto de posiciones: **«3 mejores opciones (4–5 jugadas) · Turno: [Blancas/Negras]»**

La profundidad alcanzada (`p.12`) puede mostrarse de forma discreta como dato auxiliar sin reemplazar el texto principal.

### 2.3. Barra de evaluación (solo en Catálogo de Variantes)

- Incorporar una **barra vertical de evaluación** a la izquierda del tablero (`#ov-board`), visible únicamente cuando **Analizar Posición** está en **ON**.
- La barra se adapta automáticamente a la orientación del tablero (`white` / `black`), muestra la proporción visual de ventaja (blanco/negro) con transición suave y el valor compacto (`+0.3`, `-1.1`, `M2`) dentro o junto a su extremo.
- Reutiliza la evaluación ya calculada y cacheada por FEN de Stockfish (cero búsquedas adicionales).
- En *Entrenar contra Stockfish*, la barra de evaluación queda fuera del alcance de `v1.1.2` para no delatar errores tácticos durante la partida ni forzar búsquedas paralelas con `Skill Level` distinto.

---

## 3. Evaluación de Stockfish

### 3.1. Escala de evaluación e interpretación (perspectiva de Blancas)

La clasificación se calcula sobre el valor exacto en centipawns (`cp`) devuelto por Stockfish (convertido a perspectiva de Blancas) y se muestra acompañada de su símbolo estándar:

| Rango exacto (`cp` o mate) | Evaluación visible | Interpretación | Etiqueta |
| :--- | :--- | :--- | :--- |
| `-26` a `+26 cp` | `-0.2` a `+0.2` (o `0.0`) | Posición igualada | `(=)` |
| `+27` a `+70 cp` | `+0.3` a `+0.7` | Ligera ventaja blanca | `(+/=)` |
| `+71` a `+140 cp` | `+0.7` a `+1.4` | Ventaja blanca | `(+/-)` |
| `>= +141 cp` o `+M#` | `>= +1.4` o `+M#` | Ventaja decisiva blanca / Mate forzado blancas | `(+-)` |
| `-70` a `-27 cp` | `-0.7` a `-0.3` | Ligera ventaja negra | `(=/+)` |
| `-140` a `-71 cp` | `-1.4` a `-0.7` | Ventaja negra | `(-/+)` |
| `<= -141 cp` o `-M#` | `<= -1.4` o `-M#` | Ventaja decisiva negra / Mate forzado negras | `(-+)` |

### 3.2. Alcance de la evaluación

- La evaluación numérica y su etiqueta interpretan el balance de la posición; **no califican** la calidad individual de la jugada.
- Que una jugada no aparezca entre las 3 opciones principales de Stockfish se informa en tono neutro/gris (*«no coincide con Stockfish»*) y nunca se etiqueta como error o imprecisión.

---

## 4. Representación visual separada

Los canales gráficos de Stockfish y de JCA permanecen estrictamente diferenciados sobre la capa independiente `analysisShapes` de [board.js](file:///home/oramas/proyectos/RepertorioAperturas/Repertorio_e4_Blancas/shared/js/board.js) (sin sobrescribir anotaciones PGN ni dibujos del usuario).

### 4.1. Stockfish (color Azul)

- **Continuaciones recomendadas:** hasta 3 **flechas azules** de grosor uniforme + círculos numerados `1`, `2`, `3` centrados en las casillas destino, sincronizados con el listado `1)`, `2)`, `3)` del panel.
- **Coincidencia de la jugada realizada con Stockfish:** cuando la última jugada coincide con alguna de las 3 mejores opciones calculadas para la posición anterior (`prevFen`), se representa mediante **resaltado azul de la casilla destino + insignia compacta azul en la esquina superior derecha** (`✓` / `#1`–`#3`), evitando cualquier superposición física con los círculos perimetrales JCA (rojo, amarillo o verde).
- **Leyenda de jugada en el panel:**
  - Si coincide *(azul)*: `«[Jugada] ([eval], [etiqueta]), coincide con Stockfish»`.
  - Si no coincide *(gris/neutro)*: `«[Jugada] ([eval], [etiqueta]), no coincide con Stockfish»`.

### 4.2. Análisis JCA (solo círculos Rojo, Amarillo y Verde — sin flechas)

- En `v1.1.2` **no se dibujan flechas** para el análisis JCA (el soporte de flechas JCA se conserva desactivado por opción interna `showJcaArrows: false`), promoviendo que el estudiante identifique visualmente qué pieza ataca o defiende cada objetivo señalado.
- Toda condición táctica JCA se indica mediante **círculos perimetrales** de color alrededor de las piezas relevantes.

---

## 5. Reglas del análisis táctico JCA

El análisis JCA evalúa la tensión táctica de la **posición completa (ambos bandos)** aplicando un filtro de relevancia para evitar saturar el tablero con piezas pasivas, y destaca de forma prioritaria las consecuencias de la última jugada comparando `prevFen` con la posición actual.

### 5.1. Clasificación de círculos JCA (con filtro de relevancia)

| Condición táctica | Interpretación | Círculo |
| :--- | :--- | :--- |
| Pieza atacada con `atacantes >= defensores` **o** pérdida material (`SEE > 0`) | **Debilidad o presión táctica:** objetivo bajo presión numérica o material que merece análisis. | **Rojo** |
| Pieza sometida a **clavada** (absoluta contra el Rey o relativa contra una pieza de mayor valor, p. ej. `Ag4` clavando `Cf3` sobre `Dd1`) | **Clavada táctica:** pieza restringida o vulnerable por alineación. | **Rojo** |
| Rey en jaque activo **o** rey expuesto a un jaque disponible habilitado por la última jugada (ej. `Ab5+` sobre `e8`) | **Objetivo de jaque:** distingue en leyenda si el jaque está activo o disponible. | **Rojo** |
| Pieza **activa/desarrollada** (fuera de su casilla inicial) o **peón avanzado** (fuera de filas 2/7) con `defensores = 0` y `atacantes = 0` (excluyendo reyes) | **Pieza sin defensores (latente):** no está bajo ataque inmediato, pero carece de apoyo y puede convertirse en objetivo táctico. | **Amarillo** |
| Pieza **bajo tensión (`atacantes >= 1`)** con superioridad defensiva (`atacantes < defensores` y `SEE <= 0`) | **Fortaleza / defensa efectiva:** pieza atacada que cuenta con más defensores que atacantes sin desventaja SEE (ej. `e5` tras `4. Cf3`: `1 < 2`). | **Verde** |

> **Prioridad visual sobre una misma casilla:** `Rojo` (amenaza concreta / clavada / jaque) > `Amarillo` (sin defensores sin ataque) > `Verde` (fortaleza bajo tensión). La coincidencia con Stockfish (**azul**) vive en un canal independiente (insignia en esquina + resaltado azul) y **nunca anula ni borra** el círculo JCA de la casilla.

### 5.2. Relación entre la última jugada y el panel de leyendas

Al comparar `prevFen` y la posición actual, el panel muestra una leyenda táctica breve y específica:

| Situación detectada | Leyenda táctica en el panel | Estilo |
| :--- | :--- | :--- |
| La última jugada da jaque activo | `«Jaque al Rey ([casilla])»` | Rojo |
| La última jugada produce una clavada (absoluta o relativa) | `«Clavada sobre [casilla]»` | Rojo |
| La última jugada ataca una debilidad (indefensa, `SEE > 0` o `att > def`) | `«[Jugada] ataca una debilidad ([casilla])»` | Rojo |
| La última jugada habilita un jaque disponible nuevo | `«Jaque disponible sobre [casilla] ([san])»` | Rojo |
| La última jugada refuerza la defensa de una pieza vulnerable | `«Fortaleza ([casilla])»` | Verde |
| No se detecta amenaza táctica ni refuerzo defensivo inmediato | `«Sin amenaza táctica inmediata»` | Neutro |

---

## 6. Ejemplos de comportamiento esperado (corregidos y consistentes)

Secuencia de referencia en Defensa Alekhine (notación en español):

1. **`1. e4`**:
   - Evaluación ejemplo: `+0.3 (+/=)`. Coincide con Stockfish.
   - Panel superior *(azul)*: `«1. e4 (+0.3, +/=), coincide con Stockfish»`.
   - Tablero: insignia/resaltado **azul** en `e4` (coincidencia) + círculo **amarillo** en `e4` (peón avanzado sin defensores; `a1, h1, a8, h8` no se marcan por estar en su casilla inicial). Flechas azules Top 3 para Negras.
   - Leyenda táctica *(neutro)*: `«Sin amenaza táctica inmediata»`.
2. **`1...Cf6`**:
   - Evaluación ejemplo: `+0.5 (+/=)`. No coincide con Top 3.
   - Panel superior *(gris/neutro)*: `«1...Cf6 (+0.5, +/=), no coincide con Stockfish»`.
   - Tablero: círculo **rojo** en `e4` (ahora atacado sin defensa).
   - Leyenda táctica *(rojo)*: `«Cf6 ataca una debilidad (e4)»`.
3. **`2. e5`**:
   - Evaluación ejemplo: `+0.5 (+/=)`. Coincide con Stockfish *(azul)*.
   - Tablero: insignia **azul** en `e5`; círculo **rojo** en `f6` (peón ataca caballo, `SEE > 0`).
   - Leyenda táctica *(rojo)*: `«e5 ataca una debilidad (f6)»`.
4. **`2...Cd5`**:
   - Evaluación ejemplo: `+0.8 (+/=)`. Coincide con Stockfish *(azul)*.
   - Tablero: insignia **azul** en `d5` + círculo **amarillo** en `d5` (caballo desarrollado sin defensores).
   - Leyenda táctica *(neutro)*: `«Sin amenaza táctica inmediata»`.
5. **`3. d4`**:
   - Evaluación ejemplo: `+0.6 (+/=)`. Coincide con Stockfish *(azul, corregido respecto al borrador)*.
   - Tablero: insignia **azul** en `d4`; círculo **amarillo** conservado en `d5` (`d4` está defendido por `Dd1` y sin ataque, no satura).
   - Leyenda táctica *(neutro)*: `«Sin amenaza táctica inmediata»`.
6. **`3...d6`**:
   - Evaluación ejemplo: `+0.7 (+/=)`. Coincide con Stockfish *(azul)*.
   - Tablero: insignia **azul** en `d6`; círculo **rojo** en `e5` (`1` atacante `d6` >= `1` defensor `d4`); círculo **verde** en `d6` (`1` atacante `e5` < `3` defensores `c7`/`Dd8`/`Af8`); círculo **amarillo** en `d5`; círculo **rojo** en `e8` (jaque disponible `Ab5+`).
   - Leyenda táctica *(rojo)*: `«d6 ataca una debilidad (e5)»`.
7. **`4. Cf3`**:
   - Evaluación ejemplo: `+0.5 (+/=)`. Coincide con Stockfish *(azul, corregido respecto al borrador)*.
   - Tablero: insignia **azul** en `f3`; círculos **verdes** en `e5` (fortalecido: `1` atacante < `2` defensores `d4`/`Cf3`) y `d6` (`1 < 3`); círculo **amarillo** en `d5`; círculo **rojo** en `e8` (jaque disponible `Ab5+`).
   - Leyenda táctica *(verde)*: `«Fortaleza (e5)»`.
8. **`4...Ag4`**:
   - No coincide con Top 3 *(gris/neutro)*.
   - Tablero: círculo **rojo** en `f3` (clavada relativa de `Ag4` sobre `Cf3` frente a `Dd1`); se conservan círculo **verde** en `e5` y círculo **amarillo** en `d5`.
   - Leyenda táctica *(rojo)*: `«Clavada sobre f3»`.

---

## 7. Criterios de aceptación (`v1.1.2`)

### Interfaz y barra de evaluación
1. El título de la sección es **«Análisis Táctico JCA-Stockfish»** y se muestra únicamente en *Catálogo de Variantes*.
2. Existe un único control **ON / OFF** etiquetado **«Analizar Posición»**, con estado inicial **OFF**.
3. La opción *«Analizar idea del rival (JCA)»* ya no aparece en la interfaz.
4. En estado **OFF** no se muestran círculos, flechas, insignia azul ni barra de evaluación, y el motor permanece detenido.
5. La etiqueta de sugerencias muestra el número de opciones, el alcance (`4–5 jugadas`) y el bando al turno.
6. La barra de evaluación aparece a la izquierda del tablero en *Catálogo de Variantes* cuando el análisis está en **ON**, respeta la orientación del tablero y el Modo Claro/Oscuro.

### Stockfish y evaluación
7. Se muestran hasta 3 **flechas azules** de grosor uniforme y discos `1`, `2`, `3` para las recomendaciones de Stockfish.
8. Cuando la jugada realizada coincide con el Top 3 previo, se indica en **azul** (insignia/resaltado en la casilla + leyenda azul) sin borrar el círculo JCA de esa misma casilla.
9. La evaluación numérica se acompaña de su interpretación estándar `(=)`, `(+/=)`, `(=/+)`, `(+/-)`, `(-/+)`, `(+-)`, `(-+)`.
10. Se distingue en el panel entre coincidencia *(azul)* y no coincidencia *(gris/neutro)*, sin clasificar jugadas como buenas, imprecisiones, errores o *blunders*.

### Análisis JCA
11. El análisis JCA utiliza **únicamente círculos de colores** (rojo, amarillo, verde) y **no dibuja flechas**.
12. Los círculos amarillos y verdes aplican el filtro de relevancia táctica (sin saturar piezas pasivas en su casilla inicial).
13. Se detectan correctamente debilidades (atacadas sin defensa / `SEE > 0` / `att > def`), piezas activas sin defensores, fortalezas bajo tensión / recién reforzadas, **clavadas absolutas y relativas**, y jaques activos o disponibles.
14. El panel muestra las leyendas tácticas breves en su color correspondiente (rojo, verde, neutro) y todo se sincroniza al navegar o cambiar de variante.
15. El proyecto supera `verificar_proyecto.py` (desacoplamiento estricto del núcleo en `CONST.py`), la suite `unittest` de Python y las pruebas funcionales JS en SpiderMonkey.

---

## 8. Plan de trabajo por etapas (`v1.1.2`)

| Etapa | Alcance | Estado |
| :--- | :--- | :--- |
| **Etapa 1 — Motor táctico JCA v2 y escala de evaluación (`jca.js` + `board.js`)** | Escala de evaluación (`classifyEngineScore`), detección de **clavadas absolutas y relativas** (`detectPins`), análisis JCA de posición completa con filtro de relevancia (rojo/amarillo/verde sin flechas JCA), detección de `Fortaleza (casilla)` comparando `prevFen`, y soporte en `board.js` para insignia azul independiente en esquina (`analysisBadges`) sin colisionar con círculos JCA. | Completada |
| **Etapa 2 — Interfaz ON/OFF, leyendas, barra de evaluación y scroll PGN (`jca.js` + `app.js` + `pgn.js` + `styles.css`)** | Sección **«Análisis Táctico JCA-Stockfish»** con interruptor **ON / OFF** (*«Analizar Posición»*), encabezado directo (*«3 mejores opciones...»*), leyendas de coincidencia *(azul/gris neutro)* y leyendas tácticas *(rojo/verde/neutro)*, **barra vertical de evaluación** a la izquierda de `#ov-board` y retorno automático del scroll PGN a la jugada 1 al pulsar `|<-`. | Completada |
| **Etapa 3 — Cierre oficial `v1.1.2`, pruebas y auditoría** | Sincronización de versión **`v1.1.2`** (`version.txt`, `CONST.py`, `config.js`, HTMLs de aperturas, `index.html` raíz vía `generar_indice.py`, `CHANGELOG.md` y `ARQUITECTURA_SISTEMA.md`), ampliación de pruebas y auditoría integral. | Completada |

---

## 9. Mejoras reservadas para versiones posteriores

- Recuperar opcionalmente la vista independiente *«Analizar idea del rival (JCA)»*.
- Ampliar el número de *plies* o permitir elegir entre 1 y 5 líneas de Stockfish.
- Validación de amenaza oculta mediante *null-move threat* de Stockfish (`MultiPV = 1`).
- Barra de evaluación opcional (desactivada por defecto) en *Entrenar contra Stockfish*.
- Evaluación profunda de jugadas fuera del Top 3 y detección de combinaciones multi-jugada.
