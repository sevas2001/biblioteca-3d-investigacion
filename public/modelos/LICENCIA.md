# Modelos 3D

Modelos de [Poly Haven](https://polyhaven.com), publicados con licencia **CC0** (dominio público). Versión glTF con texturas de 1024 px; se quitaron los mapas de brillo y oclusión, que aquí no se usan (el del león, `lion_head_arm_1k.jpg`, vino con el modelo y tampoco se usa).

| Carpeta | Uso |
|---|---|
| `gothic_statue` | estatua grande del ábside (además, sus texturas de color y relieve a 2048 px, para que no se vean los píxeles de cerca) |
| `lion_head` | cabezas de león a los pies de la escalera |
| `marble_bust_01` | bustos sobre pedestal |
| `horse_head` | cabezas de caballo sobre pedestal |
| `antique_ceramic_vase_01` | vasija sobre una mesa |
| `brass_vase_01` | jarrón de latón sobre una mesa |
| `ceramic_pot` | vasijas en el suelo |

Descargados el 2026-12-10 con la API pública `https://api.polyhaven.com/files/<recurso>`.

Las ánforas y los pedestales no son modelos descargados: se generan por código.

## Carpeta `taller`

Los modelos de `taller/` (armario de rollos, esfera armilar, atril, escalera de mano y capitel de palma) no son de terceros: los genera el guion `scripts/blender/modelar.py` con Blender. Se pueden regenerar cuando se quiera.
