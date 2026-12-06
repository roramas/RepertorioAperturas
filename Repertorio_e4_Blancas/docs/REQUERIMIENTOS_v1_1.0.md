# Documento de requerimientos — Entrenador de Aperturas (`v1.1.0`)

**Proyecto:** Entrenador de Aperturas de Ajedrez 
**Versión base:** `v1.0.0` 
**Versión objetivo:** `v1.1.0` 
**Autor y dirección del proyecto:** Raúl Oramas Bustillos (`roramas@gmail.com`) 
**Estado:** Parcialmente promovido a `v1.0.0` (`UI-04` y `UI-05`); `FEAT-01` (Análisis con Lichess) permanece como experimental / planificado para `v1.1.0`.

---

## 1. Objetivo del release `v1.1.0`

Incorporar herramientas de exploración libre mediante el **tablero de análisis de Lichess**, con acceso a su Explorador de Aperturas y a las evaluaciones disponibles. Además, optimizar la barra de controles de navegación del tablero mediante una iconografía compacta e incorporar los temas visuales **Claro** y **Oscuro** en toda la aplicación.

Los cambios deberán mantener la arquitectura modular establecida en `v1.0.0`, basada en `CONST.py` y `shared/js/config.js`.

---

## 2. Requerimientos funcionales y de interfaz

### FEAT-01. Integración del tablero de análisis de Lichess (ventana modal)

**Descripción:** Permitir que el estudiante abra la posición actual del tablero en el entorno de análisis de Lichess. Allí podrá explorar libremente jugadas alternativas, consultar el Explorador de Aperturas —con estadísticas de victorias, tablas y derrotas (WDL) de maestros y de la comunidad— y revisar las evaluaciones del motor, sin modificar el estado de la variante que está estudiando en el Entrenador de Aperturas.

**Requerimientos:**

- Incorporar un botón **«Análisis»** en la barra de controles del tablero de la vista **Catálogo de Variantes**. También se evaluará su disponibilidad después de responder en **Adivina el Movimiento** y al completar **Memorizar Variante**.
- Al accionar el botón **«Análisis»**, obtener la posición exacta del tablero en formato `FEN`, incluida la posición correspondiente a cualquier subvariante que el usuario esté recorriendo. Obtener también la orientación actual del tablero (`white` o `black`).
- Mostrar una ventana modal amplia (`#modal-lichess-analysis`) que cargue el tablero de análisis de Lichess con la posición obtenida. Evaluar las alternativas de integración mediante una URL de análisis, por ejemplo, `https://lichess.org/analysis/standard/<FEN_ENCODED>`, o mediante `https://lichess.org/embed/analysis/...`, según la compatibilidad con las políticas de seguridad y las cabeceras `COEP` y `CSP`.
- Incluir en la cabecera del modal un botón de respaldo **«Abrir en una pestaña externa de Lichess»**, para los casos en que el navegador o las políticas de seguridad impidan mostrar el contenido dentro de un elemento `<iframe>`.
- Al cerrar el modal, el tablero principal del **Entrenador de Aperturas** deberá conservar sin alteraciones la posición, los comentarios y el progreso del estudiante.

**Criterio de aceptación:** El usuario puede abrir el análisis desde cualquier jugada de una variante, explorar movimientos alternativos en el modal con el Explorador de Aperturas disponible y regresar al Entrenador de Aperturas sin perder la posición ni el estado de estudio originales.

### UI-04. Rediseño iconográfico y reubicación de los controles de navegación del tablero

**Descripción:** Simplificar la barra de controles situada debajo del tablero, eliminando las etiquetas textuales redundantes y estableciendo un orden uniforme para los botones. El objetivo es mejorar la ergonomía y conseguir una presentación visual más limpia y compacta.

**Requerimientos:**

- Eliminar las etiquetas de texto (`Inicio`, `Ant.`, `Sig.`, `Final` y `Girar`) de los botones de navegación del tablero.
- Reordenar y estandarizar los controles en la siguiente secuencia, de izquierda a derecha:
  1. **`|<-`**: ir al inicio de la variante o a la posición inicial.
  2. **`<`**: retroceder una media jugada.
  3. **`>`**: avanzar una media jugada.
  4. **`->|`**: ir al final de la variante.
  5. **Icono de giro del tablero** (`⇅` o un icono SVG equivalente).
  6. **Botón «Análisis»**: invocar la funcionalidad definida en `FEAT-01`.
- Conservar atributos `title` y `aria-label` descriptivos en cada botón, para proporcionar información accesible y mostrar ayudas contextuales al pasar el cursor.
- Aplicar el mismo estándar visual compacto (`|<-`, `<`, `>`, `->|`, `⇅` y `Análisis`) en las vistas que incluyan un tablero, cuando corresponda.

**Criterio de aceptación:** Todos los controles se muestran en una sola fila, con alineación uniforme y diseño responsivo. Cada botón conserva sus ayudas contextuales y su funcionalidad.

### UI-05. Selector de tema visual de la aplicación (modo Claro / modo Oscuro)

**Descripción:** Incorporar dos opciones de apariencia global para permitir al usuario alternar entre el **Modo Claro**, basado en el diseño actual con tonos marfil y pizarra, y un **Modo Oscuro**, pensado para ofrecer una alternativa visual cómoda durante sesiones prolongadas de estudio.

**Requerimientos:**

- Definir variables CSS semánticas en `shared/css/styles.css` mediante los selectores `:root[data-ui-theme="light"]` —tema predeterminado— y `:root[data-ui-theme="dark"]`. El tema oscuro utilizará fondos neutros, por ejemplo, `#0f172a` y `#1e293b`, bordes sutiles y texto de alto contraste. También deberá adaptar los paneles PGN, las tarjetas y los modales.
- Añadir el selector **«Tema de la interfaz (Claro / Oscuro)»** dentro del modal de **Configuración** (`#modal-settings`), junto a las opciones existentes de bando, estilo de tablero y estilo de piezas.
- Guardar la selección del usuario en `localStorage`, mediante la propiedad `settings.uiTheme` gestionada por `shared/js/storage.js`. Aplicar la preferencia al cargar la página y, si corresponde, también en el índice general (`index.html`), compartiendo la misma preferencia.
- Garantizar que los tres estilos de tablero (`Clásico`, `Gris` y `Verde`) y los cinco conjuntos de piezas mantengan un contraste adecuado y sean legibles en ambos temas.

**Criterio de aceptación:** El usuario puede alternar entre el Modo Claro y el Modo Oscuro desde **Configuración**. El cambio se refleja inmediatamente en toda la interfaz, sin necesidad de recargar la página, y la preferencia se conserva entre sesiones.

---

## 3. Hoja de ruta futura (posterior a `v1.1.0`)

### ROADMAP-v1.2.0. Integración experimental de motores locales (`stockfish.js` / red neuronal Maia)

- **Enfoque:** Desarrollar y probar esta funcionalidad de forma aislada, en un entorno de consola o en un módulo independiente, antes de integrarla en la interfaz principal.
- **Alcance preliminar:** Evaluar posiciones en formato `FEN` mediante un Web Worker que ejecute `stockfish.js` compilado a WebAssembly (WASM), aprovechando las cabeceras `COOP` y `COEP` ya habilitadas en `iniciar_servidor_local.py`. Como alternativa o complemento, evaluar la predicción de jugadas humanas mediante el modelo **Maia**, utilizando ONNX Runtime Web. Comparar los resultados antes de integrar estas capacidades en el modal o en un panel de análisis.

---

## 4. Historial de versiones del proyecto

| Versión | Descripción del hito |
|:---|:---|
| **`v1.0.0`** | Versión base oficial y plantilla modular reutilizable: núcleo desacoplado (`ChessGameViewer`, `board.js`, `pgn.js`, `chess_utils.js`, `config.js`); catálogo general automático; catálogo de variantes (anotaciones `[%cal]`, `[%csl]`, `[%cnl]` y subvariantes); barra compacta de controles (`|<-`, `<`, `>`, `->|`, `⇅`); Modo Claro y Modo Oscuro persistentes; modos Adivina el Movimiento y Memorizar Variante; Plan Diario de 30 días; tres estilos de tablero; cinco conjuntos de piezas; auditoría (`verificar_proyecto.py`), suite de pruebas (`tests/`) y documentación para Git/GitHub. |
| **`v1.1.0`** | *(Planificado / experimental).* Integración del modal de análisis con Lichess (`FEAT-01`) y acceso al Explorador de Aperturas desde el entrenador. |
| **`v1.2.0`** | *(Planificado).* Pruebas en consola e integración experimental de motores locales (`stockfish.js` / Maia). |

---

**Documento de requerimientos — Culiacán, Sinaloa, México. Diciembre de 2026.**
