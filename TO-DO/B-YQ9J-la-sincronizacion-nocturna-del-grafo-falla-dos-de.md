---
effort: small
id: B-YQ9J
origin: captura sin preguntar · propuesta de un vigilante del sistema (sesión del
  bridge, 2026-12-23)
priority: media
proposal: Dar más heap de Node al sync y evitar que coincida con lectores o con otro
  escritor; después comprobar varias noches seguidas
risk: low
scope: W:/bin/codegraph-sync.bat, tarea programada codegraph-sync y memoria/WAL del
  sync sobre W:\
type: bug
value: med
verification: Siete noches seguidas con exit=0 en W:/bin/.codegraph-sync.log
---
# La sincronización nocturna del grafo falla dos de cada tres noches y nadie se entera

Captura sin preguntar. Surgió al buscar fallos silenciosos reales para la propuesta de un vigilante del sistema.

## Evidencia

`W:/bin/.codegraph-sync.log`, noches del 24/11 al 23/12/2026: 20 de 30 terminan con error.

- 13 veces `exit=134`. En el log, las trazas de aborto que he mirado son `FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory`.
- 7 veces `exit=1`. Las dos últimas tienen causas distintas:
  - 22/12: `WAL checkpoint cannot progress while a reader pins frames (wal=4706MB …)`.
  - 23/12: `Sync could not acquire the file lock … locked by another process (PID 51888)`.

La tarea programada devuelve el código real, pero nada lo comunica.

## Consecuencia

La sincronización diaria es la red de seguridad del grafo, porque el watcher está apagado (ver `codegraph:T-J7AE`). Cuando falla, el grafo solo se refresca en el arranque del daemon.

## Sin comprobar

- Qué causa tuvieron los otros cinco `exit=1`.
- Si basta con subir `--max-old-space-size` o el consumo crece con el tamaño del grafo.

## Estado a 2026-12-26

- `codegraph-sync.bat` da 6 GB a Node y borra el cerrojo huérfano con PID reutilizado.
- Con el motor 1.6.7, una pasada real de la tarea con una unidad añadida: `exit=0`, 117 s, pico de 4,0 GB entre todos los procesos.
- Sin probar con muchos ficheros cambiados. Faltan las siete noches seguidas con `exit=0`.
