# Entrenador de Aperturas de Ajedrez — Base Reutilizable (`v1.0.0`)

Aplicación web interactiva y **base arquitectónica modular** diseñada para el estudio, la memorización y la práctica estructurada de repertorios de aperturas de ajedrez a partir de archivos PGN comentados.

Su núcleo gráfico y de navegación (`shared/js/config.js`, `chess_utils.js`, `board.js`, `pgn.js` y la clase base `ChessGameViewer` en `game_viewer.js`) está **completamente desacoplado** del entrenador de aperturas (`storage.js` y `app.js`), de modo que puede reutilizarse directamente como base para nuevos proyectos relacionados (entrenadores de táctica, finales, visores de partidas magistrales o cursos interactivos).

Puede ejecutarse localmente mediante el servidor HTTP ligero incluido en Python o desplegarse como sitio web estático. Es **100 % offline** y no depende de CDNs externos.
