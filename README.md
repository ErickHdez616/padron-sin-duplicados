# Padrón de contactos

Dos fichas tenían el mismo correo y permisos de contacto opuestos. Si al unirlas me hubiera quedado con un solo permiso, habría perdido el dato que más importaba a quien tenía que usar el directorio.

[Comparar contactos](https://erickhdez616.github.io/padron-sin-duplicados/) · [Resultados del segundo lote](https://erickhdez616.github.io/padron-sin-duplicados/?set=independent#resultados) · [English summary](#english-summary)

![Fichas de tienda y formulario con los teléfonos y los permisos marcados en ámbar](preview.jpg)

Vinculé los identificadores y conservé cada ficha de origen. Mostré juntas las coincidencias de nombre, teléfono, correo, zona y permiso. El subrayado continuo marca los valores que coinciden al normalizar. La línea discontinua indica diferencias. La decisión sobre identidad se puede deshacer y queda registrada.

## Tres decisiones de revisión

- **P004 y P005.** El correo y el nombre coinciden al normalizar. El teléfono y el permiso difieren. La asociación conserva ambos permisos.
- **P001, P002 y P003.** Dos enlaces dejan el grupo detenido. El tercero lo libera solo si las tres decisiones son coherentes. Al deshacer una, vuelve a quedar pendiente.
- **P043 y P044.** Los datos visibles coinciden después de normalizarlos. La clave de referencia corresponde a dos personas. Hace falta otra fuente para distinguirlas.

Generé dos directorios con registros de mostrador, formularios y eventos. Usé asistencia de IA para programar y comparar métodos de priorización. La página no envía mensajes ni requiere acceso a una agenda.

## Lo que medí

La unidad de análisis es el **par de fichas**. Un grupo de tres aporta tres pares verdaderos. Precisión = aciertos / sugerencias. Cobertura = aciertos / pares verdaderos. Un falso positivo consume tiempo de revisión y solo provocaría un enlace incorrecto si alguien lo aprobara.

|Lote y criterio|Sugerencias|Aciertos|Falsos positivos|Omitidos|Precisión|Cobertura|
|---|---:|---:|---:|---:|---:|---:|
|44 registros · correo o teléfono|16|11|5|4|68.8 %|73.3 %|
|44 · más señales|8|7|1|8|87.5 %|46.7 %|
|44 · lista completa|20|14|6|1|70.0 %|93.3 %|
|53 registros · correo o teléfono|34|26|8|3|76.5 %|89.7 %|
|53 · más señales|3|3|0|26|100 %|10.3 %|
|53 · lista completa|42|28|14|1|66.7 %|96.6 %|

Trabajé con un [lote inicial](docs/sample.json) y su [clave](docs/sample-labels.json). Un agente separado preparó el [segundo lote](docs/independent.json) con su [clave propia](docs/independent-labels.json). Incluí casos difíciles de manera deliberada. La frecuencia de duplicados de estos conjuntos no se puede extrapolar a otras bases.

El primer filtro comparó 23 de los 946 pares posibles y 46 de los 1,378 del segundo lote. Una búsqueda exhaustiva con los mismos criterios produjo las mismas sugerencias en ambos. Quedaron fuera P018 con P019 y X036 con X048. En el segundo caso un nombre se abrevió, falta una zona y cambió el teléfono. X035 conecta con ambos. La revisión detiene esa cadena porque falta el tercer par.

### Si solo hay tiempo para doce

De los 42 pares del segundo lote, pedí a un modelo una selección para revisión. Recibió [señales de coincidencia](triage.js) sin nombres, correos, teléfonos, permisos ni clave de evaluación. Guardé [la lista devuelta](test/priority.json) para volver a calificarla. La comparación se limita a una respuesta guardada.

- Por orden de identificador aparecieron 8 pares correctos entre los primeros 12.
- Al poner primero los que tienen más señales, luego los de pocos datos y después las alertas, aparecieron 9.
- La regla de puntos encontró 12. Sumo 4 por nombre igual o 2 por parecido, 3 por teléfono igual, 3 por correo igual sin **alias de buzón genérico** y 1 por zona igual. Desempato por identificador.
- La selección de IA obtuvo 12. Nueve también estaban en la selección por puntos.

### ¿Qué pasa si varias personas usan el mismo correo?

Separé dos señales que cumplen funciones distintas.

- **Alias de buzón genérico.** En la selección guardada, `sharedBox` indica que algún registro del par tiene un alias de la lista del comparador, como `ventas` o `soporte`, o empieza por `oficina@`. Esta última variante es exclusiva del orden de prioridad. Basta con leer el alias. La alerta `generic` del comparador exige que el correo coincida y usa su lista original.
- **Reutilización observada.** El comparador marca `shared` si ambos registros comparten un correo o teléfono asociado en el lote a dos o más nombres normalizados distintos y no vacíos, o a más de tres registros. Incluso dos filas con el mismo nombre pueden recibir la alerta por una tercera fila. Una alerta solo pide revisión.

Medí el efecto de retirar los tres puntos por correo reutilizado. El cálculo mira el correo por separado porque un teléfono también puede activar `shared`. Cinco pares perdieron el bono. En los primeros doce salió T01 y entró T37. Los dos criterios acertaron 12 de 12 en este lote, pero la coincidencia con la selección de IA bajó de nueve a ocho. Esta variante usa información adicional del lote. La salida de IA se conservó tal cual.

**El orden de revisión importa incluso con doce aciertos.** En cada lista por puntos hubo diez pares con alertas. En nueve, los permisos de contacto diferían entre fuentes. Mantendría la revisión de esos permisos por separado y comprobaría una muestra del final de la cola y de los pares que nunca llegaron.

## Reproducción

Se requiere Node.js 22 o superior. No hay dependencias de terceros. Ejecuta desde la carpeta raíz.

```sh
node --test test/match.test.js
node cli.js score
node triage.js questions
node triage.js score
node triage.js contrast
node scale.js
node matrix.js
```

El comando `questions` reproduce las señales originales. `score` verifica las cuatro selecciones históricas. `contrast` devuelve los códigos afectados y compara los dos criterios de correo sin exponer los datos de contacto.

Para abrir la interfaz localmente con Python 3, usa `python -m http.server 8040 --bind 127.0.0.1 --directory docs` y visita `http://127.0.0.1:8040/`. Los cambios viven en memoria. Al recargar se borran. **Descargar revisión** guarda únicamente la secuencia de decisiones. Si copias el archivo del lote inicial al directorio de trabajo, puedes reproducirla.

```sh
node cli.js inspect docs/sample.json revision-mostrador.json
```

La salida contiene `batch` con candidatos y avisos, y `state` con las decisiones, los conflictos y la tabla `crosswalk`. Una asociación recibe el menor identificador del grupo como referencia temporal. No se genera una ficha maestra ni se importa nada a un sistema externo.

## Correcciones del comparador

- **Códigos parecidos.** En [el recuento de volumen](scale.js) generé 3,000 registros con 600 pares verdaderos. La primera versión trató códigos de nombre parecidos como erratas y generó 36,792 falsos positivos. Ahora exijo que los dígitos coincidan para usar distancia de edición. Con ese directorio de estructura regular comparé 61,500 de 4,498,500 pares, recuperé los 600 y obtuve cero sugerencias falsas. Los lotes de la tabla muestran por qué ese resultado no se puede extrapolar.
- **Un teléfono para toda una oficina.** Al asignarlo a los 3,000 registros aparece un bloque grande que requiere un flujo aparte. El programa omite la expansión de cada clave con más de 80 registros y expone sus identificadores en `large`. Otras claves aún pueden sugerir esos pares. No afirmo cobertura completa si hay bloques omitidos.
- **Grupos incompletos.** Verifiqué la [bitácora](docs/ledger.js) contra un [segundo cálculo matricial](matrix.js) para las 729 combinaciones de pendiente, misma persona y personas distintas en seis pares de cuatro registros. En 392 combinaciones hubo algún grupo detenido. También comprobé 1,458 operaciones de deshacer y rehacer el último movimiento.

## Criterios y límites

[El comparador](docs/match.js) conserva la ñ, normaliza tildes y ordena palabras en el nombre. Admite teléfonos de diez dígitos con el código +52 opcional. Preserva mayúsculas, puntos y signos + antes de la arroba. Admite un subconjunto de direcciones ASCII. La identidad del titular y la validez de la cuenta requieren verificación aparte.

Bloqueo por canal exacto, por nombre completo normalizado o por una palabra de al menos cuatro caracteres en la misma zona. Propongo un par si coincide correo, teléfono, nombre, o si el nombre es suficientemente parecido dentro de la zona. Para similitud exijo al menos siete caracteres por nombre y como máximo el menor entre dos ediciones y el 15 % de la longitud mayor, redondeado hacia abajo. Si cambian todas las palabras, el primer filtro puede omitir casos que un recorrido exhaustivo sí detectaría.

Reservo “más señales” para un nombre normalizado idéntico de al menos dos palabras con correo igual o con teléfono y zona iguales, sin alertas. Los alias genéricos, los canales reutilizados y las discrepancias reciben avisos distintos. El CLI limita cada lote a 20,000 entradas, la expansión a 250,000 pares y el modo exhaustivo a 500 registros. Estos son límites de protección, no una capacidad garantizada.

La bitácora conserva las decisiones en memoria. Usa los registros que generé y no autentica a quien revisa. Una migración de datos personales requiere control de acceso, trazabilidad de origen y versión, reglas de conservación, un plan de reversión y una validación de identidad independiente. Un enlace nunca equivale a consentimiento.

## English summary

I built a local, reversible review queue for contact migration. Every original record keeps its own identifier and permission status. A three-way link needs three direct approvals. On a set of contact records generated independently for this analysis, the broad queue surfaced 28 of 29 true pairs with 14 false suggestions. An exact phone-or-email rule found 26 with eight false suggestions. A simple points rule and a saved AI ranking both surfaced 12 true pairs in their first 12, with nine in common. Withholding the email bonus for observed reuse as well as generic aliases changed one pair and reduced overlap to eight. Both points lists contained nine pairs with conflicting permissions. Prioritization always leaves those permissions separate. No customer data, automatic merges or outgoing messages are involved.
