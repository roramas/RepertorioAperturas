# RF-XX. Entrenamiento de variantes de apertura contra Stockfish

**Tipo:** Nueva funcionalidad  
**Módulo:** Práctica  
**Prioridad:** Por definir

## 1. Objetivo

Incorporar al proyecto el motor de ajedrez **Stockfish Web** (`stockfish-web`) para permitir que el usuario practique una variante de apertura previamente seleccionada, jugando contra el motor desde una posición inicial determinada.

La funcionalidad ofrecerá dos modalidades de inicio:

- **Posición aleatoria:** iniciar desde una posición válida seleccionada aleatoriamente entre las posiciones disponibles de la variante.
- **Posición específica:** permitir al usuario elegir una posición de inicio a partir de la lista de jugadas que conforman la variante.

El propósito es que el usuario ponga en práctica sus conocimientos de la variante enfrentándose a un oponente controlado por Stockfish.

## 2. Ubicación en la interfaz

La nueva funcionalidad se incorporará dentro de la sección **Práctica** del menú principal, inmediatamente debajo de la opción **Memorizar Variante**.

**Nombre propuesto:** Entrenar contra Stockfish.

Al seleccionar esta opción, se mostrará la interfaz correspondiente al entrenamiento.

## 3. Requerimientos funcionales

### RF-01. Integración del motor Stockfish

Integrar el motor `stockfish-web` al proyecto para proporcionar un oponente de ajedrez.

El motor deberá:

- Analizar la posición actual y generar respuestas a las jugadas del usuario.
- Respetar la posición inicial seleccionada para el entrenamiento.
- Mantener la continuidad y legalidad de la partida.
- Permitir configurar el nivel de dificultad, si las capacidades de la integración lo permiten y sin complicar innecesariamente la primera implementación.

### RF-02. Selección de la posición inicial

Antes de comenzar el entrenamiento, el sistema permitirá elegir una de estas modalidades:

**A. Inicio aleatorio**

El sistema seleccionará aleatoriamente una posición válida de la variante de apertura que se está estudiando.

**B. Inicio desde una posición específica**

El sistema mostrará la lista de jugadas de la variante y permitirá seleccionar la posición a partir de la cual se desea comenzar a jugar contra Stockfish.

La posición seleccionada deberá corresponder exactamente a la posición del tablero resultante de las jugadas anteriores de la variante.

### RF-03. Selección del color del usuario

Al iniciar la configuración del entrenamiento, el sistema asignará inicialmente al usuario el color definido por la apertura o variante seleccionada.

No obstante, antes de comenzar la partida, el usuario podrá cambiar libremente el color y elegir jugar con blancas o con negras.

Requisitos:

- Mostrar claramente el color asignado inicialmente.
- Permitir seleccionar el color contrario antes de iniciar el entrenamiento.
- Ajustar los turnos y el comportamiento del motor de acuerdo con el color elegido.
- Mantener la posición inicial seleccionada y configurar correctamente quién realiza la primera jugada desde esa posición.
- Una vez iniciada la sesión, el color elegido permanecerá fijo durante esa partida.

La selección del color deberá ser compatible tanto con el inicio aleatorio como con el inicio desde una posición específica.

### RF-04. Desarrollo del entrenamiento

Una vez iniciado el entrenamiento:

- El usuario jugará contra Stockfish con el color seleccionado.
- El usuario realizará sus movimientos utilizando los mecanismos habituales de interacción con el tablero.
- Stockfish responderá automáticamente cuando corresponda, después de cada jugada válida del usuario.
- El tablero se actualizará correctamente después de cada movimiento.
- Se mantendrá la legalidad de las jugadas y la continuidad de la partida.
- Si, desde la posición inicial seleccionada, corresponde mover primero al motor, este deberá realizar su jugada antes de habilitar el turno del usuario.

### RF-05. Indicador del turno de juego

La interfaz mostrará un indicador visual, preferentemente mediante una etiqueta o mensaje de estado, que permita identificar quién tiene el turno.

| Estado | Indicador propuesto |
|---|---|
| Turno del usuario | Tu turno |
| Motor analizando | Stockfish está pensando... |
| Turno del motor | Turno de Stockfish |
| Entrenamiento finalizado | Entrenamiento terminado |

El indicador se actualizará automáticamente conforme avance la partida. En particular, mientras Stockfish calcule su siguiente movimiento, deberá indicarse claramente que el motor está pensando.

### RF-06. Finalizar y reiniciar el entrenamiento

La interfaz incorporará controles para finalizar o reiniciar el entrenamiento.

- **Finalizar:** detener la partida actual y regresar al estado inicial de la funcionalidad.
- **Reiniciar:** comenzar una nueva sesión de entrenamiento, permitiendo seleccionar nuevamente la modalidad de posición inicial y el color.

La implementación deberá garantizar que no queden procesos de análisis pendientes del motor correspondientes a una sesión previamente finalizada o reiniciada.

### RF-07. Independencia de las estadísticas y registros PGN

La nueva funcionalidad operará de manera independiente del sistema de estadísticas y del registro histórico de partidas del proyecto.

Por lo tanto:

- Las partidas realizadas contra Stockfish no se contabilizarán en las estadísticas del usuario.
- No modificarán los indicadores de progreso ni los registros de rendimiento existentes.
- No se generará ni guardará ningún archivo PGN de las partidas de entrenamiento.
- La información de la sesión tendrá carácter temporal y desaparecerá al finalizar o reiniciar el entrenamiento.

## 4. Restricciones y consideraciones técnicas

1. La integración de Stockfish Web no deberá afectar el funcionamiento de las funcionalidades existentes.
2. Se conservará la arquitectura actual de la aplicación, evitando introducir dependencias o frameworks adicionales que no sean necesarios.
3. Se reutilizarán, en la medida de lo posible, los componentes existentes del tablero, la representación de posiciones y la navegación de jugadas.
4. El motor deberá inicializarse al acceder a la funcionalidad o cuando resulte necesario, evitando procesos innecesarios mientras el usuario no esté entrenando.
5. Al finalizar una sesión, deberán detenerse correctamente los procesos y liberarse los recursos utilizados por el motor.
6. La posición inicial deberá conservar toda la información necesaria para continuar una partida legal, incluidos el turno de juego y los derechos especiales que correspondan (por ejemplo, enroque y captura al paso), cuando estén presentes en la representación de la posición.

## 5. Criterios de aceptación

La funcionalidad se considerará implementada satisfactoriamente cuando se cumplan las siguientes condiciones:

- [ ] La opción **Entrenar contra Stockfish** aparece debajo de **Memorizar Variante** en el menú Práctica.
- [ ] El usuario puede iniciar una sesión desde una posición aleatoria.
- [ ] El usuario puede seleccionar una posición específica desde la lista de jugadas de la variante.
- [ ] El tablero representa correctamente la posición seleccionada.
- [ ] El sistema asigna inicialmente al usuario el color definido por la apertura.
- [ ] El usuario puede cambiar a blancas o negras antes de iniciar el entrenamiento.
- [ ] El motor y el usuario juegan con los colores y turnos correctos.
- [ ] El usuario puede jugar legalmente contra Stockfish.
- [ ] Stockfish responde automáticamente cuando le corresponde jugar.
- [ ] Se muestra correctamente cuándo es el turno del usuario.
- [ ] Se muestra claramente cuándo Stockfish está pensando.
- [ ] Es posible finalizar una sesión en cualquier momento.
- [ ] Es posible iniciar una nueva sesión y volver a seleccionar posición y color.
- [ ] Los procesos del motor de una sesión finalizada o reiniciada no interfieren con la siguiente sesión.
- [ ] Las partidas de entrenamiento no afectan las estadísticas.
- [ ] Las partidas de entrenamiento no generan ni guardan archivos PGN.
- [ ] Las funcionalidades existentes continúan operando sin regresiones.

## 6. Propuesta de ubicación en el menú

**PRÁCTICA**

1. Memorizar Variante
2. **Entrenar contra Stockfish**

Descripción sugerida de la nueva opción: *Practica la variante seleccionada enfrentándote al motor de ajedrez.*

## 7. Alcance recomendado para la primera versión

La primera implementación se concentrará en permitir el entrenamiento desde posiciones de la variante, con selección de color y respuesta automática de Stockfish.

Se recomienda dejar para una versión posterior las funciones adicionales de evaluación de errores, comparación de jugadas contra la teoría, calificación del desempeño o estadísticas específicas de entrenamiento. Estas características no forman parte del alcance de este requerimiento.
