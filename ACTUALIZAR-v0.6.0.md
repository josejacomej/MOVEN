# MOVEN v6 · Actualización manual a 0.6.0

Este ZIP actualizado sustituye al ZIP v6 anterior y conserva **0.6.0**. Incluye todos los cambios desde 0.5.0, por lo que puedes copiarlo sobre tu proyecto 0.5.0 o sobre la primera entrega v6. La base de comparación es tu proyecto **0.5.0**, commit `413d4c1df5670a28a448d8d34c46405ead06c044`. El código se preparó en una copia; tu proyecto original no se modificó. Android usa `versionCode 7`, iOS conserva el mismo identificador y usa versión 0.6.0/build 7.

## 1. Antes de copiar

Exporta un respaldo completo JSON o Markdown desde la app y guárdalo fuera del repositorio. Conserva también tus cambios propios de código. Detén la vista previa con Ctrl+C.

Extrae el ZIP. Abre su carpeta **archivos**, selecciona todo y cópialo dentro de:

```text
C:\Users\jose2\OneDrive\Documentos\MOVEN
```

Combina carpetas y reemplaza archivos del mismo nombre. Incluye los archivos nuevos; no copies la carpeta `archivos` como otra subcarpeta. El paquete necesita tu proyecto existente: no es una instalación desde cero.

Se actualizan `package.json` y `package-lock.json`. Conserva `.git`, tus claves de firma y `android/local.properties`; no están en el paquete. No borres los datos de la app ni la desinstales para actualizar.

## 2. Probar en VS Code

Abre la terminal PowerShell y ejecuta una línea a la vez:

```powershell
cd "C:\Users\jose2\OneDrive\Documentos\MOVEN"
$env:Path = "C:\Program Files\nodejs;$env:Path"
npm.cmd test
.\iniciar.cmd Demo
```

No se añadieron dependencias. Si falta `node_modules`, ejecuta `npm.cmd install` antes de probar. Demo usa datos ficticios y un almacén separado de tus registros personales. Si 5173 está ocupado, abre la vista previa que ya está ejecutándose o usa:

```powershell
npm.cmd run dev -- --port 5176
```

Abre la dirección que indique la terminal; añade `/?demo=1` para la demostración. Detén ese servidor con Ctrl+C antes de compilar el APK.

## 3. Qué trae esta versión

- **Ponerme al día:** acceso en Hoy y en los ocho módulos de registros. Permite retomar fechas anteriores y abrir la captura adecuada sin inventar historia. Hoy, Vida Fit, estadísticas y widgets consultan esos mismos registros.
- **Dinero:** cuadrar saldo sigue siendo un ajuste distinto de recuperar movimientos. Los pagos de tarjeta siguen siendo transferencias y la deuda conserva su presentación separada.
- **Avisos de pago de tarjeta:** interruptor en Configuración → Notificaciones. A las 09:00, un día antes y el día de pago, solo si la tarjeta activa tiene día de pago válido y deuda. No necesitan día de corte; sin fecha de pago no hay avisos. No se calcula un pago mínimo ni se presenta la deuda total como monto exigible. Usan permisos y cupo compartidos con los demás avisos. Los pagos también aparecen en **Hoy → Dinero** (hasta tres fechas próximas en 30 días) y en **Calendario**, incluso con notificaciones desactivadas. Abren la misma cuenta, sin crear eventos ni recordatorios duplicados. Cambiar el día, archivar la cuenta o saldar su deuda actualiza las vistas.
- **Gym:** 32 ejercicios con esquemas visuales por patrón. En **Gym → Ejercicios** puedes combinar músculo, equipo y búsqueda, consultar el número de resultados y restablecer filtros. Los ejercicios propios admiten equipo opcional y participan en los filtros; si una variante no especifica equipo, figura como Sin especificar. Se conservan creación manual y rutinas editables. La sesión permite elegir una fecha hasta hoy; se guardan solo las series registradas.
- **Nutrición:** cuatro recetas caseras orientativas en Recetas → Sabores de aquí. Locro sencillo de papa, arroz con menestra de lentejas, arroz con pollo y caldo de pollo con papa. Sus cantidades se pueden ajustar y los nutrientes se estiman desde las referencias de ingredientes existentes; no representan todas las preparaciones de esos platos. Abrirlas no registra consumo.
- **Hábitos:** progreso de días anteriores con meta/unidad históricas. Si no hay instantánea, pide esa meta y unidad; un día vacío se muestra sin registro. Corregir hoy no altera otro día.
- **Medicación:** reutiliza el editor de tomas olvidadas y mantiene jornada, fecha real y aproximación. No cambia pautas ni genera dosis o avisos compensatorios.
- **Presentación y personalización:** los ocho módulos y Vida Fit tienen **Personalizar**, con vista cómoda/compacta y resumen visible/oculto independiente. Los resúmenes muestran datos reales del módulo y fecha elegida. Puedes cancelar sin cambiar nada o restablecer solo esa vista. Los ajustes persisten y se incluyen en respaldos. Los formularios tienen campos y acciones más legibles; se mejoraron etiquetas de gráficos y la distribución de macros sin cortar palabras. Se conservan todas las paletas, el logo, idioma y orden configurable de Hoy.
- **Voz quiteña:** mensajes cercanos con «De una», «Pilas» y «ñaño», sin alterar nombres escritos por ti ni las etiquetas precisas de guardar, cancelar, eliminar, dosis o importes. El inglés mantiene sus textos.

## 4. CSV y Markdown: primero revisar, luego guardar

Entra en **Ponerme al día → módulo → Importar registros**. Puedes descargar la plantilla CSV/Markdown, seleccionar un archivo de hasta 10 MB o pegar contenido. También hay plantillas vacías en `plantillas`, dentro del paquete.

Los encabezados del archivo son estables y no cambian al elegir inglés. Puedes vincular columnas de otro CSV, indicar separador decimal y formato de fecha. No se admiten separadores de miles. La coma y el punto y coma como separadores de columnas se reconocen; un decimal con coma dentro de CSV separado por comas necesita comillas.

Usa cuentas, categorías, rutinas, hábitos y medicaciones que ya existan. La ayuda muestra sus nombres e ID. Crea las definiciones que falten en sus módulos antes de importar; no se crean por una coincidencia de nombre. Pon referencias únicas por registro y conserva un nombre de origen estable, por ejemplo `Pichincha-personal`.

Un CSV bancario puede necesitar preparación: si tiene débito y crédito en columnas separadas, prepara `tipo` e `importe` usando la plantilla. MOVEN no adivina una transferencia o un pago de tarjeta a partir del signo ni promete reconocer todos los formatos de bancos.

### Coincidencias y registros existentes

Las coincidencias quedan **por verificar**. Revisa cada fila y elige:

- **Ya existe: no importar:** conserva el registro actual y omite la fila.
- **Es otro registro: añadir:** conserva el actual y añade otro. Úsalo si son dos operaciones reales aunque coincidan fecha e importe.

Pulsa **Actualizar revisión** para aplicar tus decisiones. Si hay más de 50 registros, revisa las páginas con Anteriores/Siguientes. No se permite confirmar mientras queden coincidencias pendientes. Si una fila tiene datos inválidos, corrige el archivo o elige omitirla; no se descarta silenciosamente.

Ejemplo: llegan 10 transacciones y verificas que las primeras 5 ya existen. Se omiten esas 5 y se añaden las otras 5. No se reescriben los movimientos actuales. Las referencias ya importadas también se muestran para verificar; no se presume que quieras descartarlas ni repetirlas.

Las importaciones son para añadir. Si un hábito ya tiene un total ese día o una toma ya está registrada, se conserva y se muestra el conflicto; una corrección se hace desde el editor correspondiente. Una referencia reutilizada con contenido diferente exige revisar/corregir la referencia o el registro, no sobrescribirlo.

### Saldo y guardado

Revisa el saldo resultante. Si tu saldo inicial o un ajuste ya incluía esos movimientos, volver a importarlos podría contarlos dos veces. La app no borra ni corrige ajustes en silencio. No confirmes el aviso de revisión del saldo hasta resolver esa situación en la cuenta.

Antes de confirmar se guarda una copia completa. Si falla esa copia o el guardado, no se anuncia éxito ni se publica el lote. Si tus registros cambiaron desde la revisión, vuelve a pedirla. **Respaldo y datos → Recuperar copia anterior** restaura la copia completa, incluidos ajustes; también puede retirar cambios realizados después de esa copia.

### Particularidades por módulo

| Módulo | Cómo preparar los registros |
|---|---|
| Dinero | Una fila por ingreso, gasto, transferencia o ajuste. Importes positivos salvo diferencia de ajuste. Moneda compatible con la cuenta. Pago de tarjeta: transferencia a la tarjeta. |
| Gym | Una fila por serie; las series de una sesión comparten referencia, fecha y rutina. Ejercicio existente, kg y repeticiones reales; no hay importación de sesiones sin series ni conversión automática de libras. |
| Nutrición | Una fila por alimento; los de una comida comparten referencia, fecha, hora, título y estado. `consumida` o `planificada`. Macros opcionales como totales de la comida, repetidos igual si se usan en varias filas. No reconoce recetas automáticamente por su nombre. |
| Hábitos | Hábito, fecha, valor total, objetivo y unidad de ese día. Un total existente se conserva. |
| Medicación | Pauta existente, jornada, hora programada y estado explícito. Hora real opcional con zona horaria; si es aproximada, indicarlo. Una toma registrada no se reemplaza. |
| Recordatorios | Título, fecha/hora y completado. Una tarea nueva pendiente debe estar en el futuro; una tarea histórica importada solo se acepta si confirmas que está completada. No se inventa fecha de finalización. |
| Calendario | Eventos propios con fecha, hora opcional, importancia y notas. Se importan sin avisos; puedes configurarlos después. No importes como evento copias de recordatorios ya vinculados. |
| Notas | Título, contenido, etiquetas y fecha original opcional. Un Markdown sin plantilla se trata como una nota; no se interpreta su prosa como transacciones o tomas. |

**Restaurar respaldo MOVEN** es otra operación. El Markdown completo anterior conserva su bloque JSON y sigue admitiendo Combinar/Reemplazar con sus confirmaciones. Combinar conserva ID actuales; Reemplazar restaura toda la copia. Un CSV o Markdown parcial no usa ese reemplazo global.

## 5. Generar e instalar tu APK

```powershell
npm.cmd run android:apk
```

El comando compila la web, sincroniza Android y genera `builds\MOVEN-debug.apk`. También puedes usar `.\iniciar.cmd Android`. Instala el APK encima del actual con la misma firma. Si Android indica firma incompatible, conserva la app y genera el APK con las mismas claves que usaste antes; no la desinstales sin respaldo.

La entrega incluye un APK de desarrollo compilado para revisión, pero debes comprobar en tu teléfono los permisos, recepción de avisos, batería y widgets. Compilar no acredita la entrega de notificaciones en cada fabricante. iOS no se compiló ni probó en esta entrega.

## 6. Comprobación rápida antes de compartir

1. En Demo, importa cinco transacciones; luego importa diez que incluyan las anteriores. Verifica cada coincidencia, omite esas cinco y confirma que se agreguen solo las otras cinco. Prueba también el Markdown estructurado.
2. Reimporta el archivo: la app debe pedir revisar las coincidencias y mantener los datos. Cambia el contenido de una referencia existente: debe mostrar conflicto sin reemplazarlo.
3. Registra una sesión de ayer y ábrela en el historial. Corrige un hábito de ayer y comprueba que hoy siga igual.
4. Abre una receta ecuatoriana, ajusta cantidades y decide si planificas o registras consumo. Importa una nota Markdown y búscala después de recargar.
5. Prueba claro/oscuro e inglés. Exporta un respaldo completo de v6 y comprueba su restauración en Demo antes de usarlo para recuperar datos reales.
6. Crea una tarjeta con deuda y fecha de pago cercana: revisa su entrada en Hoy y Calendario. Abre la cuenta desde ambas; registra el pago como transferencia y comprueba que se retire al saldar la deuda. Los avisos desactivados no ocultan las fechas en las vistas.
7. En Gym → Ejercicios, combina Pecho/Mancuernas, prueba una búsqueda sin coincidencias y restablece. Crea un ejercicio con equipo propio y filtra por ese equipo.
8. Personaliza dos módulos de forma distinta. Cancela un cambio, restablece solo una vista y recarga: las preferencias del otro módulo deben conservarse. Guardar la vista del catálogo también conserva sus filtros al regresar.
9. En el teléfono, comprueba avisos de tarjeta junto con recordatorios, medicación y calendario. Sin día de pago o sin deuda no deben programarse avisos de tarjeta; después de pagar, sincroniza y revisa el diagnóstico.

## 7. Commit, push y release cuando lo hayas revisado

No se hizo push ni se publicó una release. Desde tu proyecto puedes ejecutar:

```powershell
git status
git add README.md ACTUALIZAR-v0.6.0.md package.json package-lock.json src tests android/app/build.gradle android/app/src/main/java/ec/moven/app/MovenTodayWidget.java ios/App/App.xcodeproj/project.pbxproj
git commit -m "feat: MOVEN v0.6.0, puesta al dia e importaciones revisadas"
git push origin main
```

Revisa `git status` antes: no incluyas respaldos personales ni extractos bancarios. En GitHub crea la release con tag **v0.6.0** y adjunta tu `MOVEN-debug.apk`. El archivo `RELEASE-v0.6.0.md` del paquete contiene título y descripción sugeridos.
