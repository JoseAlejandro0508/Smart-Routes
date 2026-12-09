# Reportes analíticos RI-05 y RI-06: comparación entre centros y correlación prioridad-rendimiento

## Resumen

Este documento describe el diseño, la fundamentación estadística y la validación
numérica de los reportes `center-comparison` (RI-05) y `priority-correlation`
(RI-06) del sistema Smart-Routes, expuestos por `GET /api/reports/{reportId}`.
El segundo reporte correlaciona la prioridad ordinal del pedido con el
rendimiento de entrega usando el coeficiente de rangos de Spearman (ρ) y,
como medida complementaria, la τb de Kendall. Ambos coeficientes se calculan
sobre rangos promedio para corregir los empates sistemáticos que provoca una
prioridad de solo tres niveles. El reporte además contextualiza el tamaño de
la muestra (n < 5 sin validez práctica, n < 30 inestable) y recuerda que la
correlación no implica causalidad.

## 1. Introducción

El enunciado del proyecto pide, dentro de las funcionalidades analíticas:

- **RI-05:** comparar las rutas generadas entre centros de distribución, con la
  distribución de pedidos por zona y prioridad y el cumplimiento de los
  criterios de equilibrio de cada ruta.
- **RI-06:** estudiar la relación entre la prioridad del pedido y el
  rendimiento de entrega, listar los pedidos con mayor incumplimiento e
  identificar a los repartidores que pidieron reprogramaciones frente al
  promedio de su flota.

La prioridad es una variable **ordinal** con tres niveles (`Baja`, `Media`,
`Urgente`). Por eso una correlación lineal de Pearson sobre los códigos
1, 2, 3 no es apropiada: supone intervalos iguales y una relación lineal, y es
sensible a los empates. Los coeficientes de rangos son la alternativa
correcta.

## 2. Datos y unidad de análisis

- **RI-05:** una fila por centro, zona y prioridad de los pedidos transportados
  por las rutas generadas. Cada fila repite el número de rutas del centro y los
  parámetros de equilibrio satisfechos y evaluados.
- **RI-06:**
  - *Top de incumplimientos:* los diez pedidos con mayor tasa `I/A` (intentos
    fallidos sobre intentos), desempatando por número de incumplimientos.
  - *Comparación con flota:* cada repartidor con al menos una reprogramación,
    frente a la tasa a tiempo promedio de su centro.
  - *Correlación:* pares `(prioridad, tasa a tiempo)` agrupados por repartidor
    y prioridad dentro de cada centro. La tasa a tiempo usa
    `DeliveryRules.IsOnTime`, es decir, la fecha de entrega frente a la fecha
    límite del pedido.

## 3. Métodos

### 3.1 Spearman ρ con empates

Se ordenan los valores de cada variable y se asigna a cada empate el rango
promedio de las posiciones que ocupa:

$$
\bar r = r + \frac{s-1}{2}
$$

donde `r` es la primera posición del grupo y `s` su tamaño. Con esos rangos,
el coeficiente se calcula como la correlación de Pearson de los rangos:

$$
\rho = \frac{\sum_i (x_i-\bar x)(y_i-\bar y)}
{\sqrt{\sum_i (x_i-\bar x)^2 \;\sum_i (y_i-\bar y)^2}}
$$

Esta formulación es equivalente a la fórmula de Spearman corregida por
empates. El atajo clásico

$$
1-\frac{6\sum d_i^2}{n(n^2-1)}
$$

solo es válido **sin empates**; aplicarlo después de promediar rangos produce
un valor incorrecto, que fue precisamente el defecto corregido en esta tarea.
El resultado se redondea a dos decimales solo para presentación.

### 3.2 Kendall τb

Para cada par de observaciones `(i, j)` se cuenta:

- `C`: pares concordantes, `(x_j - x_i)(y_j - y_i) > 0`.
- `D`: pares discordantes, `(x_j - x_i)(y_j - y_i) < 0`.

Con `n0 = n(n-1)/2`, `n1 = Σ t_k(t_k-1)/2` sobre los grupos de empate de `x` y
`n2` análogo para `y`:

$$
\tau_b = \frac{C-D}{\sqrt{(n_0-n_1)(n_0-n_2)}}
$$

La corrección `τb` (frente a `τa`) es la adecuada cuando una de las variables
solo toma tres valores y, por tanto, hay muchos empates. Si el denominador es
cero (alguna variable constante) el coeficiente no existe y el reporte lo deja
vacío. No se reporta p-valor: con muestras tan pequeñas la aproximación
asintótica no sería fiable, y ambos coeficientes se presentan como medidas
descriptivas.

### 3.3 Tamaño de muestra y causalidad

- `n < 5`: el coeficiente no tiene validez práctica.
- `5 ≤ n < 30`: estimación inestable.
- `n ≥ 30`: sin advertencia muestral.

En todos los casos con coeficiente calculado se añade el recordatorio de que
**la correlación no implica causalidad**: que los pedidos urgentes se entreguen
peor no demuestra por sí solo que la prioridad cause el retraso (pueden influir
la zona, el tráfico, la carga del centro o la capacidad del repartidor).

### 3.4 Comparación entre centros

RI-05 evalúa cada parámetro del criterio de equilibrio de una ruta con el mismo
evaluador que usa el generador (`RouteBalanceParameterEvaluator`), de modo que
el reporte y la generación no pueden desincronizarse. El porcentaje de
cumplimiento es `parámetros satisfechos / parámetros evaluados`. La
distribución de pedidos por zona y prioridad reparte el 100 % de cada centro
con el método del mayor resto, que garantiza que los porcentajes sumen
exactamente 100 % aunque cada grupo se redondee a una décima.

### 3.5 Ordenamiento seguro

`GET /api/reports/{reportId}` acepta `sortBy` y `sortDescending`. El backend
valida la columna contra la lista exacta de columnas del reporte (allowlist
estricta, comparación ordinal ignorando mayúsculas) y rechaza cualquier otra
con un error de validación. La dirección solo puede ser ascendente o
descendente porque el parámetro es booleano.

## 4. Validación numérica

Ejemplo con cuatro pares `(x, y)` donde `x` es la prioridad y `y` la tasa a
tiempo:

| Par | x | y |
|-----|---|---|
| 1   | 1 | 0 |
| 2   | 1 | 50 |
| 3   | 2 | 50 |
| 4   | 3 | 100 |

**Spearman.** Rangos de `x`: `1.5, 1.5, 3, 4`. Rangos de `y`: `1, 2.5, 2.5, 4`.
Media de ambos: `2.5`. Covarianza: `3.75`. Varianza de cada variable: `4.5`.

$$
\rho = \frac{3.75}{\sqrt{4.5 \cdot 4.5}} = 0.8333\ldots \approx 0.83
$$

La fórmula sin corrección daría `0.85`, evidenciando el error que se corrige.

**Kendall τb.** Hay 4 pares concordantes y 0 discordantes; `n0 = 6`, `n1 = 1`
(dos valores repetidos de `x`) y `n2 = 1` (dos valores repetidos de `y`):

$$
\tau_b = \frac{4}{\sqrt{5 \cdot 5}} = 0.8
$$

Como `n = 4 < 5`, el reporte añade la nota
«Muestra insuficiente (n<5): sin validez práctica; La correlación no implica
causalidad».

Ambos valores están cubiertos por tests unitarios
(`SpearmanCorrelationTests`, `KendallCorrelationTests`) y por el test del
reporte completo (`PriorityCorrelationReportTests`).

## 5. Resultados

- Los reportes RI-05 y RI-06 quedan registrados como estrategias `IReport` y
  disponibles en el endpoint único de reportes.
- El coeficiente de Spearman ahora es correcto en presencia de empates.
- Se añade la τb de Kendall como columna complementaria.
- La columna `Nota` contextualiza el tamaño de muestra y la causalidad.
- El ordenamiento dinámico queda restringido a columnas reales del reporte.
- La suite completa de tests unitarios (167) pasa, incluidos los casos con
  empates calculados a mano.

## 6. Limitaciones

- La unidad de correlación es el par `(repartidor, prioridad)` dentro de un
  centro; con pocos repartidores el número de pares crece despacio y las
  advertencias muestrales aparecen con frecuencia.
- Solo hay tres niveles de prioridad, de modo que la varianza de `x` es
  limitada por diseño.
- No se reporta p-valor; con estas muestras sería más ruido que información.
- Los resultados son descriptivos: no identifican mecanismos causales.

## 7. Referencias

- Spearman, C. (1904). *The proof and measurement of association between two
  things*. American Journal of Psychology, 15, 72-101.
- Kendall, M. G. (1938). *A new measure of rank correlation*. Biometrika, 30,
  81-93.
- Kendall, M. G. (1945). *The treatment of ties in ranking problems*.
  Biometrika, 33, 239-251.
