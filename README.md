# LIQUI: tu plata, mes a mes

(Antes "Liquidez". El repositorio, la dirección web y el proyecto de Vercel mantienen el nombre `liquidez`.)

App móvil (iOS y Android) para proyectar la liquidez personal mes a mes durante los próximos 12 meses: ingresos en ARS y USD, gastos fijos, cuotas de tarjeta, deudas, gastos variables estimados y saldos opcionales.

Stack: **Expo SDK 58 + React Native + TypeScript**, navegación con **Expo Router**, cuentas de usuario y base de datos con **Supabase** (copia local con **AsyncStorage**), gráficos con **react-native-svg** y pruebas con **Jest** (`jest-expo`).

## Cómo ejecutarla

Requisitos: Node 20 o superior, npm y un proyecto de Supabase (ver "Configurar Supabase" más abajo).

```bash
cd liquidez
npm install
```

```bash
cp .env.example .env   # y completá la URL y la clave anon de tu proyecto
```

```bash
npm start
```

- **En el teléfono:** instalá *Expo Go* (iOS o Android) y escaneá el código QR que aparece en la terminal. El teléfono y la computadora tienen que estar en la misma red.
- **Emuladores:** `npm run android` (Android Studio) o `npm run ios` (Xcode, solo macOS).
- **Navegador (útil para revisar rápido):** `npm run web`.

Otros comandos:

```bash
npm test          # pruebas del motor de cálculo
```

```bash
npm run typecheck # verificación de tipos
```

Para generar binarios de tienda se usa EAS (`npx eas-cli@latest build`). Eso no forma parte de este MVP.

## Cómo probarla

1. Al abrirla por primera vez elegí **"Probar con datos de demostración"**. Son datos ficticios, marcados con la etiqueta *Demo*, y se borran con "Borrar demo".
2. O elegí **"Empezar con mis datos"**:
   1. En **Parámetros**, revisá el dólar de referencia (las cotizaciones se actualizan solas desde DolarApi).
   2. Cargá tus ingresos, gastos, cuotas y deudas.
   3. Opcionalmente, cargá tus saldos actuales ("Actualizar saldos" en Inicio).
3. **Inicio** muestra la liquidez actual, el resumen del mes, el gráfico a 12 meses y las alertas de meses negativos. Tocá un mes para ver su detalle.
4. **Proyección** muestra la tabla de los 12 meses y los supuestos usados. El detalle de cada mes indica qué regla y qué cotización se aplicó a cada concepto.
5. En cualquier ingreso o gasto fijo ya guardado, la sección **"Importe mes a mes"** permite:
   - cambiar el importe **solo de un mes**;
   - cambiarlo **desde un mes en adelante**;
   - marcarlo como **"ya ocurrió"** (solo en el mes en curso).

## Identidad visual y diseño

- **Marca:** LIQUI. Concepto: el *nivel del agua* (cuánto te queda). Logo: cuadrado redondeado azul profundo con olas (`src/ui/Logo.tsx`); íconos de la app y favicon en `assets/`.
- **Paleta** (`src/ui/theme.ts`): Profundo #0B5D7A (marca y botones), Corriente #35B8C4 (acentos y gráficos), Bruma #E3F3F5, Tinta #0F1B24, Pizarra #5C6B75, Niebla #F3F6F7. Estados: ingreso (verde), en negativo (rojo), queda corto (ámbar), estimado y pagado; siempre con signo o palabra, nunca solo color.
- **Modo oscuro** automático según el dispositivo (se toma al abrir la app).
- **Tipografías:** Space Grotesk (títulos y cifras) e Inter (textos), cargadas con `expo-font` (`@expo-google-fonts/*`). `src/ui/Text.tsx` elige la variante según el peso, igual en web, iOS y Android.
- **Íconos:** Feather (`@expo/vector-icons`), de línea, dentro de un cuadrado suave del color de su categoría (`src/ui/icons.ts`).
- **Pantallas:** Inicio con tarjeta destacada ("Te quedan…" y anillo de pagos del mes), Gastos con el total del mes y su reparto, tarjetas de crédito como tarjetas visuales, listas con íconos y sin centavos, formularios con el botón Guardar fijo abajo y controles segmentados para 2–3 opciones, menú de perfil (Cuenta y datos, Salir), estados vacíos con ícono, gráfico con barras redondeadas y meses cortos en ámbar.
- **Microinteracciones:** secciones que se despliegan con animación, vibración suave al marcar pagos o guardar (en el celular) y aviso breve "Guardado".

## Cuentas de usuario y sincronización

- Para usar la app hay que crear una cuenta (email y contraseña) o iniciar sesión. Incluye confirmación de email, recuperación de contraseña, cierre de sesión y eliminación de la cuenta.
- Los datos de cada usuario se guardan en Supabase en la tabla `user_data`: una fila por usuario con todo su documento en JSON. Las reglas de la base (Row Level Security) hacen que cada usuario solo pueda leer y escribir su propia fila.
- El dispositivo guarda una copia por usuario para abrir rápido y para no perder cambios sin conexión. Los cambios se suben automáticamente a los pocos segundos. Si no hay conexión, aparece un aviso y se reintenta solo.
- Al volver a la app (cambiar de pestaña o volver al celular) se traen los cambios hechos desde otro dispositivo.
- **Conflictos:** si se edita en dos dispositivos a la vez sin conexión, gana la modificación más reciente. No hay edición simultánea en tiempo real.
- Al cerrar sesión se borra la copia local del dispositivo.
- Si un navegador tenía datos cargados con la versión anterior (sin cuentas), se suben automáticamente a la cuenta en el primer inicio de sesión, siempre que la cuenta esté vacía.

### Configurar Supabase

1. Creá un proyecto gratuito en https://supabase.com.
2. En **SQL Editor**, ejecutá en orden el contenido de los archivos de `supabase/migrations/` (`0001_user_data.sql` y `0002_grants.sql`).
3. En **Authentication → URL Configuration**, poné como *Site URL* la dirección donde está publicada la app (por ejemplo `https://liquidez-nu.vercel.app`) y agregala también en *Redirect URLs*. Ahí llevan los links de confirmación de email y de recuperación de contraseña.
4. En **Project Settings → API**, copiá la *Project URL* y la clave *anon / publishable* a tu `.env`, y como variables de entorno del proyecto en Vercel. **Nunca uses la clave `service_role`** en la app.
5. Opcional: en **Authentication → Providers → Email**, subí la longitud mínima de contraseña a 8 (la app ya lo exige). Configurá un servidor SMTP propio si vas a tener muchos usuarios: el envío de emails incluido en Supabase tiene un límite bajo por hora.

## Protección de los datos (sincronización segura)

- **Guardado condicional:** un dispositivo solo sube sus datos si la nube sigue como en su última sincronización. Si otro dispositivo guardó antes, se **combinan los cambios concepto por concepto** (por cada ingreso, gasto, cuota, etc. gana el lado que lo cambió; pagos marcados y ajustes también se combinan) en vez de pisar todo. Una cuenta que ya tiene datos nunca se sobrescribe con una "primera vez" vacía. Lógica pura y testeada en `src/cloud/sync.ts` (`mergeData`).
- **Copias en el dispositivo:** antes de reemplazar o borrar los datos de un dispositivo (al traer los de la nube, al combinar, al restaurar o al "Borrar todos mis datos"), se guarda una copia local (las últimas 5). Se ven y restauran en **Cuenta y datos → Copias en este dispositivo**. Si la cuenta está vacía y el dispositivo tiene una copia con datos, Inicio ofrece restaurarla.
- **Historial en la nube (opcional, recomendado):** `supabase/migrations/0003_user_data_history.sql` guarda en `user_data_history` las últimas 30 versiones de cada usuario antes de cada cambio o borrado. Hay que ejecutarlo una vez en Supabase → SQL Editor.

## Estructura

```
src/
  domain/              Lógica financiera pura (sin React): testeable por separado
    types.ts           Modelo de datos
    money.ts           Importes en centavos enteros, formato y parseo es-AR
    period.ts          Períodos 'YYYY-MM'
    assumptions.ts     Cotización por mes, factores de convenio, % manual e inflación
    projection.ts      Motor de proyección a 12 meses
    factory.ts         Estado vacío, datos demo y borrado de demo
    __tests__/         Pruebas automatizadas del cálculo
  cloud/                 Supabase: cliente, lectura/escritura de datos y reglas de sincronización
  storage/repository.ts  Copia local por usuario en el dispositivo
  state/auth.tsx         Sesión: registro, login, recuperación de contraseña, cierre de sesión
  state/store.tsx        Estado global: carga, sincronización con la nube y proyección derivada
  ui/                    Componentes visuales reutilizables
  app/                   Pantallas (Expo Router)
    (tabs)/              Inicio, Ingresos, Gastos, Proyección, Parámetros
    ingreso/ gasto/ cuota/ deuda/ variable/ saldo/ cotizacion/ convenio/   Formularios
    mes/[period].tsx     Detalle de un mes
```

La interfaz, la persistencia y la lógica de cálculo están separadas. Las pantallas nunca calculan: leen la `Projection` que devuelve `projectLiquidity(data, mesInicial)`.

## Aguinaldo (SAC)

- Al cargar un ingreso mensual se pregunta **"¿Cobrás aguinaldo?"** (respuesta obligatoria). Los ingresos cargados antes quedan sin responder y la pestaña Ingresos avisa para indicarlo.
- Se suma como una **línea aparte** ("Aguinaldo · Sueldo") en **junio (día 30)** y **diciembre (día 18)**, las fechas límite de pago. Se puede marcar como cobrado por separado del sueldo.
- **Importe:** 50% de la mayor remuneración mensual del semestre (enero–junio o julio–diciembre, por mes trabajado). Con sueldo a mes vencido, el sueldo de cada mes trabajado es el que se cobra el mes siguiente. Incluye los aumentos proyectados (convenio o % manual), pero **no** los bonos ni sumas no remunerativas, ni importes cargados a mano para un mes.
- Si hay aumentos estimados en el semestre, el aguinaldo queda como *estimado*. Si el trabajo termina antes (fecha de fin), no se proyecta. Se asume el semestre completo trabajado (no se calcula el proporcional).
- Si el día de pago de este mes ya pasó, se toma como cobrado (como el sueldo).

## Tarjetas de crédito

En Gastos → **Tarjetas de crédito** se agrega cada tarjeta que se use (sin límite), con su **día de cierre**, **día de vencimiento** y cómo se paga la parte en dólares: **en pesos** (por defecto al dólar tarjeta venta; se puede elegir otro, por ejemplo MEP) o **con dólares**.

- A cada tarjeta se le cargan **compras en cuotas**, **suscripciones** (mensuales o anuales, en pesos o dólares, con día de cobro y fin opcional) y **consumos en un pago** (con fecha).
- Las **suscripciones en pesos** pueden tener una **evolución del precio**, igual que los gastos fijos: importe fijo, ajuste % manual (cada N meses desde un mes) o evolución estimada (inflación de Parámetros). El importe cargado es el del primer cobro; con evolución estimada, el resumen proyectado queda como estimado.
- **Un pago por resumen:** en la proyección, Inicio y "Este mes", cada tarjeta aparece como una sola línea por mes de vencimiento (o dos, pesos y dólares, si la parte en dólares se paga con dólares). Se marca como pagada de una vez.
- **A qué resumen va cada cosa:** un consumo o cobro hasta el día de cierre entra en el resumen de ese mes; después del cierre, en el del mes siguiente. Se paga al vencimiento (el mes siguiente al cierre si el vencimiento es anterior al cierre; si no, el mismo mes).
- **Resumen importado = única fuente de verdad:** al cierre se importa el resumen (PDF). Su **total a pagar** reemplaza, para ese mes, todo lo cargado a mano (cuotas, suscripciones y consumos). Las compras en cuotas del resumen reemplazan a las cargadas: desde ese momento los **nombres son los del resumen**, y cada resumen nuevo solo **avanza la cuota** de cada compra hasta terminarla o **agrega** las nuevas. Las que ya no figuran (o se terminaron de pagar) se quitan. Antes de importar se muestra qué cambia, y la importación se puede **deshacer** desde la tarjeta.
- Los meses sin resumen importado se estiman con las cuotas que quedan, las suscripciones y los consumos cargados.
- **Datos anteriores:** las cuotas que tenían un nombre de tarjeta escrito se agrupan automáticamente en tarjetas (una por nombre) marcadas para revisar cierre y vencimiento. Las cuotas sin tarjeta siguen como "Otras compras en cuotas".
- Lógica pura y testeada en `src/domain/cards.ts`.

## Importar el resumen de la tarjeta (PDF o Excel)

En la tarjeta (o en Gastos → Tarjetas de crédito) → **"Importar resumen (PDF)"**. Se elige a qué tarjeta corresponde (o se crea una nueva con la marca leída del resumen). La carga manual sigue disponible.

- **Privacidad:** el PDF se lee **en el dispositivo** con pdf.js (Mozilla), que se sirve como archivo estático de la propia app (`public/pdfjs/`). El archivo no se sube a ningún servidor ni se guarda. Si el PDF tiene contraseña (muchos bancos usan el DNI), se pide para abrirlo y tampoco se guarda.
- **Qué detecta:** líneas con marca de cuota ("C.05/12", "CUOTA 05/12", "CTA 5 DE 12", "9 de 12" en una columna "Cuota", o "05/12" suelto después de la descripción), con el importe de la cuota al final de la línea. Ignora fechas, saldos, pagos, impuestos y compras en un pago. Se probó con un resumen Visa real: detectó las 16 cuotas, y la proyección coincide con el cuadro "Próximas cuotas a vencer" del banco.
- **¿Resumen ya pagado?** Si el vencimiento ya pasó, la app asume que el resumen se pagó: la cuota que figura cuenta como pagada y la próxima va al mes siguiente. Se puede cambiar en la revisión. El vencimiento se lee también de tablas ("Vencimiento actual").
- **Moneda:** si el resumen tiene columnas de pesos y dólares ("PESOS / DÓLARES" o "Monto en pesos / Monto en dólares"), la moneda sale de la columna del importe, según el encabezado de tabla más cercano. Si no, se busca "USD" o "U$S" en la línea. Los dólares del resumen se pagan como diga la tarjeta.
- **Mes:** se lee el vencimiento del resumen; si no aparece, se propone el mes que viene y se puede cambiar. La cuota que figura en el resumen se toma como la que se paga ese mes; las anteriores, como ya pagadas.
- **Total a pagar:** se lee de la fila "Total a pagar" / "Saldo actual" (pesos y dólares). Si no se encuentra, se completa a mano.
- **Revisión obligatoria:** antes de guardar se muestra todo lo detectado, con la línea original del resumen, el total y qué cambia (cuotas que se actualizan, se agregan o se quitan, y lo estimado que se reemplaza). Se puede corregir, destildar o volver a elegir otro PDF. Importar dos veces el mismo resumen no duplica: actualiza.
- **Limitaciones:**
  - Cada banco arma el resumen distinto. Se probó con un resumen Visa real y con resúmenes ficticios en otros formatos; otros bancos pueden necesitar ajustes.
  - No lee PDFs escaneados (imágenes sin texto).
  - Por ahora está disponible solo en la **versión web**. En la app de celular se muestra un aviso y la opción de cargar a mano.
- La lógica de lectura es pura y testeable (`src/domain/statement.ts`). Para actualizar pdf.js: `npm run pdfjs:copy`.
- **Excel y CSV:** el mismo botón acepta `.xlsx`, `.xls` (los que exportan muchos bancos son tablas HTML) y `.csv` (separador `;`, `,` o tabulación). Se leen en el dispositivo (`src/domain/sheet.ts`, con `fflate` para descomprimir el .xlsx) y cada fila se convierte al formato del lector de PDF, así se reutiliza todo: cuotas ("10 de 12", "C.05/12" o en dos columnas "Cuota" / "Total cuotas"), columnas "Monto en pesos / Monto en dólares" (o "Importe $ / Importe U$S"), "Fecha de vencimiento" y "Total a pagar". Las fechas e importes numéricos de Excel se convierten solos. Una hoja puede tener varias tablas (una por tarjeta). Los Excel binarios antiguos (.xls de Excel 97) no se leen: se pide guardarlos como .xlsx o .csv. Probado con la estructura real del resumen en Excel de Visa.

## Escanear facturas (QR de AFIP/ARCA)

- Desde un gasto fijo ("Escanear factura" arriba del formulario), desde Gastos → Gastos fijos o desde el "+" de Inicio (pantalla `/factura`).
- **Cómo se lee:** el QR de la factura electrónica de AFIP/ARCA (formato oficial: una URL con un JSON en base64) trae **importe exacto, moneda, fecha de emisión y CUIT del emisor**. Se puede leer **desde el PDF** (se dibuja cada página y se busca el QR; además se lee del texto el **vencimiento**, el total y la razón social), **desde una foto** o **con la cámara** (versión web, también en el navegador del celular). Todo en el dispositivo, con `jsqr`; sin IA ni servidores.
- **Gasto existente:** el importe nuevo se guarda como **"vigente desde"** el mes de la factura (el del vencimiento o, si no hay, el de emisión): los meses anteriores no cambian y la regla de aumento sigue desde ahí. También se actualiza el día de vencimiento. **Gasto nuevo:** se crea con nombre, importe, día de vencimiento y categoría Servicios (con evolución estimada), y se abre el formulario para ajustar frecuencia, vigencia y regla.
- **Reconocimiento por CUIT:** el gasto guarda el CUIT de la empresa; la próxima factura de esa empresa se asocia sola al mismo gasto.
- **Total a pagar vs. importe de la factura:** si el PDF dice "Total a pagar" (o "Hasta [fecha] Importe"), se usa ese importe, porque puede descontar créditos u otros comprobantes (o sumar deudas). La pantalla muestra los dos y deja elegir. El "Vto. C.A.E." (vencimiento de la autorización de AFIP) no se toma como vencimiento del pago.
- El QR no trae el vencimiento: desde el PDF se lee del texto; con la cámara o una foto se usa el día que ya tenía el gasto (o se pide). El código de barras de pago no se usa (cada empresa lo arma distinto).
- Lógica pura y testeada en `src/domain/invoice.ts`.

## Convenios colectivos (paritarias)

En el ingreso, con la regla **"Convenio / sindicato"**, se elige el convenio de una lista. La app aplica sola sus aumentos y bonos en el mes que corresponde.

- **Catálogo:** `src/data/convenios.ts`, con 11 convenios: Comercio, UOM rama 17, Bancarios, Sanidad, Camioneros, UOCRA, Gastronómicos, Alimentación, Estatales nacionales (UPCN), Casas particulares y Concesionarias (SMATA).
  - Cada aumento tiene su mes, su porcentaje y su estado: *publicado*, o *estimado* si las fuentes no coinciden o el dato es de una sola fuente.
  - Cada convenio cita sus fuentes. No se carga ningún dato sin fuente.
- **Mes trabajado y mes de cobro:** las paritarias informan los aumentos por mes trabajado. La app los aplica al mes en que se cobra: por defecto a mes vencido. Por ejemplo, con un 1,6% "de noviembre", $ 100.000 cobrados en noviembre pasan a $ 101.600 en diciembre. Lo mismo vale para los bonos ("con el sueldo de octubre" se cobra en noviembre). Si se cobra en el mismo mes que se trabaja, se elige en el ingreso.
- **Bonos y sumas no remunerativas:** se suman aparte del sueldo, en su mes. El usuario carga el sueldo **sin** esas sumas. Se pueden desactivar por convenio, por ejemplo si la categoría o la jornada cobra otro monto.
- **Aumentos no acumulativos** (por ejemplo "1,9% sobre la escala de septiembre"): se guarda el equivalente acumulativo exacto.
- **Convenios atados a la inflación** (Bancarios): desde `inflationIndexedFrom`, cada mes sube según la inflación; para el futuro se usa la inflación estimada.
- **Aumentos propios:** el usuario puede sumar una estimación para después del último aumento publicado. Si su convenio no está en la lista, lo carga a mano como antes.
- **Encargados de edificio (SUTERH)** no está en la lista: el acuerdo vigente se expresa en montos por categoría, sin porcentajes.
- **Revisión mensual:** una tarea programada corre a fin de cada mes. Busca acuerdos nuevos en las fuentes, actualiza `src/data/convenios.ts` en una rama, corre las pruebas y avisa. Los cambios se publican cuando el dueño los aprueba.
- **Publicar:** el proyecto de Vercel está conectado al repositorio de GitHub: **cada cambio en `main` se publica solo** en producción (y cada rama, como versión de prueba). La configuración está en `vercel.json` (compila con `npx expo export -p web`, publica `dist/` y verifica con `scripts/check-web-build.js` que la compilación incluya Supabase; si no, falla y no se publica). Las variables `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` están cargadas en el proyecto de Vercel. Publicación manual (opcional): `npm run deploy:web`.

## Inicio y "Este mes"

- **Avisos** (arriba de todo), cada uno con su acción de un toque:
  - Gastos que **vencen hoy, mañana o en los próximos 3 días** y los que **ya vencieron sin marcar** → "Ya lo pagué".
  - **Cobro de hoy** → "Ya lo cobré".
  - **Resumen de tarjeta cerrado sin importar** (desde el día de cierre hasta el vencimiento) → "Importar".
  - Lógica pura y testeada en `src/domain/alerts.ts`. Por ahora son avisos dentro de la app (no notificaciones ni emails).
- **Actualizar saldos** en un solo paso (pantalla `/saldos`): todos los saldos juntos y, de paso, los gastos ya vencidos sin marcar para indicar si se pagaron (así no se descuentan dos veces). Cada saldo guarda cuándo se actualizó; si pasaron **15 días o más** (o nunca se registró la fecha), Inicio avisa.
- **Carga rápida:** botón "+" flotante en Inicio para cargar un consumo con tarjeta, cuota, suscripción, gasto fijo o variable, ingreso, o actualizar saldos.

- **Hasta tu próximo cobro:** "Te quedan $ X" = saldo de hoy − gastos de este mes que todavía no marcaste como pagados − los del mes siguiente que vencen antes del cobro (si el cobro es el mes que viene y tienen día cargado). Sin saldos cargados, muestra solo lo que falta pagar.
- **Próximos pagos:** los 5 pagos pendientes más grandes de este mes y el siguiente, ordenados por fecha. Los que ya vencieron y no están marcados se muestran como "Venció el N".
- **Aviso** si algún mes proyectado queda con resultado o saldo negativo.
- **Este mes:** pantalla para marcar gastos como pagados e ingresos como cobrados (`paidItems`). Lo marcado se toma como *real*: se supone que ya está reflejado en el saldo de hoy, así que no se vuelve a descontar.
- **Liquidez proyectada:** por defecto la del próximo mes (ingresos, gastos y resultado), o el total del período elegido.
- **Saldo acumulado: vista opcional.** La app se enfoca en el mes a mes. El saldo acumulado proyectado (en Inicio, el gráfico, la tabla de Proyección y el detalle del mes) solo se muestra si se activa "Mostrar saldo acumulado". La preferencia se guarda en la cuenta.
- Cuotas de tarjeta y préstamos tienen un **día de vencimiento** opcional. Al importar el resumen de la tarjeta se completa con el vencimiento leído del PDF.

## Período que se muestra

- La proyección arranca **el mes que viene** (12 meses por defecto). El mes en curso se maneja en "Este mes". Inicio y Proyección comparten una **barra de período compacta** ("Dic 26 → Nov 27 · 12 meses") con la moneda al lado. Al tocarla se despliegan atajos (6, 12 o 24 meses, este año, el año que viene), Desde / Hasta (hasta 36 meses, permite ver meses pasados) y la opción de saldo acumulado. El rango elegido no se guarda.
- **Meses pasados:** muestran ingresos, gastos y resultado, pero **no saldo acumulado**, porque los saldos cargados son los de hoy. Las cuotas ya pagadas aparecen en sus meses como *reales*. Los montos en USD usan la cotización de hoy.
- El saldo acumulado se calcula siempre desde el mes en curso, aunque el rango elegido empiece más adelante.

## Pantalla de Proyección

- Arriba, la barra de período y moneda; debajo, el **resumen del período**: resultado total, ingresos, gastos, promedio mensual, cuántos meses quedan en negativo y la cotización de referencia (una sola vez).
- **Mes a mes:** los meses con resultado negativo se resaltan en rojo suave; cada resultado lleva una barra fina proporcional; un punto ámbar indica que el mes incluye estimados. Al final, **Total** y **Promedio**. Tocar un mes abre su detalle.
- **Simular suba del dólar** y **¿Cómo se calcula?** (supuestos y estados) son secciones plegables.
- **¿Por qué cambia?** Debajo de cada mes se ve el motivo principal del cambio contra el mes anterior ("Cobrás aguinaldo", "Terminás de pagar Televisor", "Alquiler sube 10%", "Visa: termina Heladera y se cobra Antivirus"). Al tocar el mes se despliegan todos los motivos con su impacto en el resultado, los cambios menores sumados y el acceso al detalle. El mes en curso no se compara (está a medias). Lógica en `src/domain/changes.ts`.
- **¿Me lo puedo permitir?** (botón en Proyección y en el "+" de Inicio): se carga una compra en cuotas (con o sin tarjeta), un pago único o un gasto mensual nuevo y se ve, sin guardar nada, cómo queda cada mes con y sin la compra: veredicto (te alcanza / ya tenías meses en negativo / así no te alcanza), el mes más justo y, si está activado, el saldo acumulado más bajo. El rango se extiende hasta la última cuota. Con "Lo compro" se agrega de verdad. Lógica en `src/domain/simulate.ts`.
- **Margen de seguridad** (`settings.safetyMargin`): lo mínimo que se quiere que quede libre cada mes para imprevistos. Por defecto, **10% de los ingresos del mes**; se puede cambiar a otro porcentaje o a un monto fijo en pesos en **Parámetros → Margen de seguridad** (el simulador y "¿Cómo se calcula?" lo muestran con un acceso para cambiarlo). Veredicto del simulador: **"Sí, te lo podés permitir"** si todos los meses conservan el margen; **"Te alcanza, pero queda corto"** si algún mes queda positivo pero por debajo del margen; **"Así no te alcanza"** si algún mes queda en negativo. En Proyección los meses cortos se resaltan en ámbar ("N meses quedan cortos") e Inicio avisa si alguno de los próximos meses queda corto. Lógica en `src/domain/margin.ts`.

## Parámetros

- La pestaña **Parámetros** (antes "Supuestos"; la dirección `/supuestos` redirige) reúne lo que la app asume para proyectar, en una lista: **dólar de referencia**, **cotizaciones del dólar**, **inflación estimada**, **convenios** y **margen de seguridad**.
- Cada fila muestra el **valor actual** y **qué afecta** (p. ej. "Se aplica a 3 gastos fijos y 1 suscripción", "Sueldo usa Comercio", "2 meses quedan cortos"); al tocarla se despliega para cambiarlo. Las explicaciones largas quedan plegadas ("¿De dónde sale?").
- **Cotizaciones** en tabla compacta (compra / venta), con la de referencia marcada y cuándo se actualizaron.
- Los **saldos** se cargan y editan en "Actualizar saldos" (con total y acceso a renombrar o eliminar cada cuenta). **Cuenta y datos** (demo, borrar todo, cuenta) es una pantalla aparte, en el encabezado ("Cuenta"). Lógica de "qué afecta" en `src/domain/params.ts`.

## Formularios

- **Importes con separador de miles** mientras se escribe ("1.500.000,50"). Un punto tipeado al final se toma como coma decimal (teclados que muestran "."). Saldos y cotizaciones usan el mismo campo; los saldos admiten negativos.
- **Elegir mes:** además de las flechas, tocando el mes se abre una grilla de 12 meses con cambio de año.

## Reglas de cálculo implementadas

- **Resultado mensual** = ingresos del mes − egresos del mes. Los egresos son gastos fijos, cuotas de tarjeta, cuotas de deudas y gastos variables.
- **Saldo acumulado** = saldo del mes anterior + resultado mensual, partiendo de la suma de los saldos cargados. Si no hay saldos, el saldo es `null` y no se muestra.
- **Importes:**
  - Se guardan como enteros en centavos junto con su moneda original, y nunca se modifican al cambiar una cotización.
  - Cada concepto se redondea a centavos una sola vez por mes, así que los totales son sumas exactas de enteros.
- **Monedas:**
  - Cada concepto se expresa en ARS y en USD.
  - En su propia moneda se usa el importe original. En la otra moneda se convierte con una cotización visible, sin pasos intermedios, para evitar la doble conversión.
  - Los ingresos en USD se convierten con la cotización elegida en cada ingreso. El resto usa la cotización "para consolidar" elegida en Parámetros.
- **Cotización de cada mes:**
  - Si el mes tiene un valor cargado a mano, se usa ese valor.
  - Si no, se parte del último valor manual anterior (o del valor actual) y se aplica la variación mensual estimada.
  - Por eso, al cambiar un mes se recalculan solo ese mes y los siguientes.
- **Estados:**
  - *Real*: un importe marcado "ya ocurrió".
  - *Confirmado*: cuotas, deudas, importes fijos, aumentos publicados y conversiones con la cotización actual.
  - *Estimado*: aumentos estimados, inflación, % manual, cotizaciones futuras, ingresos variables y gastos variables.
  - El estado se calcula según la moneda de visualización. Por ejemplo, un ingreso de USD 800 es *confirmado* en USD y *estimado* en ARS cuando la cotización futura es estimada.
- **Aumentos por convenio:**
  - Se aplican los aumentos cargados con mes posterior al mes "vigente desde" del sueldo y hasta el mes proyectado.
  - Después del último aumento cargado se puede aplicar una estimación periódica (por ejemplo, 2% cada 3 meses), siempre marcada como estimada.
- **Cambio "desde este mes":**
  - Pasa a ser el nuevo importe base y la regla de actualización sigue desde ahí.
  - Un ajuste de un solo mes no altera la regla.
- **Tarjetas:** un pago por tarjeta y mes de vencimiento: el total del resumen importado o, si no hay, la suma de cuotas pendientes, suscripciones y consumos que caen en ese resumen.
- **Otras compras en cuotas:** se proyectan las `total − pagadas` cuotas desde el mes de la próxima cuota y dejan de contarse cuando terminan.
- **Deudas:** se proyectan las cuotas pendientes con el importe informado, sin calcular intereses ni amortización. Si se indica un mes de finalización, no se proyectan cuotas después de ese mes.

## Supuestos tomados (decisiones ante definiciones faltantes)

1. **El horizonte empieza en el mes en curso** y abarca 12 meses.
2. **"Vigente desde"**: el importe de un ingreso o gasto corresponde a ese mes y ya incluye los aumentos vigentes en ese mes.
3. **Los saldos cargados son de hoy.**
   - Los movimientos del mes marcados "ya ocurrió" cuentan en el resultado del mes, pero no se vuelven a sumar al saldo. Así se evita la doble contabilización.
   - Los saldos en USD se valúan con la cotización actual y no se revalúan mes a mes.
4. **Frecuencias:**
   - Ingresos: mensual o única vez.
   - Gastos fijos: mensual, bimestral, trimestral o anual.
   - No hay frecuencias quincenales ni aguinaldo como concepto especial (se puede cargar como ingreso de única vez).
5. **"Sigue al dólar"** (ingreso en ARS indexado): el importe en pesos acompaña la variación de la cotización elegida desde el mes de inicio.
6. **Inflación estimada:** un único % mensual, usado por los gastos con regla "Evolución estimada". Por defecto es **automático**: el promedio de la inflación interanual del INDEC de los últimos 12 meses publicados, pasado a su equivalente mensual compuesto. Por ejemplo, de nov-2025 a oct-2026 el promedio es 32,83% anual, o sea 2,39% mensual. Se obtiene de ArgentinaDatos (`/v1/finanzas/indices/inflacionInteranual`), se consulta una vez por día y, si falla, se usa el último valor. En Parámetros se puede pasar a "A mano".
7. **Cotización inicial vacía:**
   - En un arranque sin demo, la cotización empieza en 0 y la app pide configurarla.
   - Mientras tanto, la vista en pesos funciona y las conversiones a USD quedan en 0, con un aviso.
8. **Los datos se guardan en la cuenta del usuario** (Supabase), con una copia local en el dispositivo. Ver "Cuentas de usuario y sincronización".

## Fuentes externas: estado actual

- **Cotizaciones del dólar:** se obtienen de **DolarApi** (https://dolarapi.com/v1/dolares), un servicio público y gratuito, sin garantía de disponibilidad.
  - La app ofrece cinco cotizaciones: **Oficial, Blue, MEP, Cripto y Tarjeta**. El usuario no las crea. El dólar tarjeta (oficial con impuestos y percepciones) es el que se sugiere por defecto para las compras en dólares con tarjeta, cargadas a mano o importadas del resumen.
  - Cada ingreso y cada gasto en USD elige su cotización y su medida: **compra, promedio entre compra y venta, o venta**. Lo que no tiene una elección propia (saldos en USD y la vista en USD) usa la cotización general elegida en Parámetros.
  - Se consultan al abrir la app y al volver a ella, como mucho cada 15 minutos, además del botón "Actualizar".
  - **Próximo sueldo:** en Inicio, cada ingreso en USD muestra su próximo cobro pasado a pesos con la cotización **de hoy** del dólar elegido. Se recalcula cada vez que se actualiza la cotización.
  - **Sueldo ya cobrado:** el día de cobro es obligatorio en los ingresos mensuales. Si el día de cobro de este mes ya pasó, ese cobro se toma como cobrado: no se proyecta, porque ya está en los saldos, y en el detalle del mes figura como "Ya cobrado". La cotización de hoy se aplica al **próximo** cobro. Ejemplo: hoy 29/11, con cobro el día 10, diciembre usa la cotización de hoy.
  - **El dólar no se proyecta:** todos los montos en USD se pasan a pesos con la **cotización actualizada de hoy** del tipo y la medida elegidos, también en los meses futuros. Esos meses se marcan como *estimados*, porque la cotización de ese momento todavía no se conoce. Cuando la cotización cambia, se recalcula todo.
  - **Simulación:** en la pantalla Proyección hay un único campo, "Simular suba del dólar (% por mes)". Aplica esa suba desde el mes siguiente a cada próximo cobro o pago, solo en esa pantalla. No se guarda ni cambia el resto de la app.
  - Si DolarApi no responde, se usa el último valor guardado. Si nunca se pudo obtener, se puede cargar a mano el valor de hoy.
  - Los datos guardados con la versión anterior (cotizaciones creadas por el usuario) se migran solos: cada una se asigna a Oficial, Blue, MEP o Cripto según su nombre, con valor "venta".
- **Aumentos salariales por convenio o sindicato:** el usuario carga los aumentos publicados (con su fuente, opcional) y los estimados. No hay conexión con sindicatos ni con fuentes oficiales.

La proyección funciona completa sin conexión con los últimos valores guardados. Para incorporar una fuente automática de aumentos salariales, el punto de integración natural es escribir en `agreements[].increases` con estado *publicado*.

## Pruebas

`src/domain/__tests__/projection.test.ts` cubre todos los casos pedidos:

- ingreso y gasto fijo;
- USD con cotizaciones distintas por mes;
- aumento de convenio desde un mes;
- gasto que cambia desde un mes;
- cuotas que terminan antes de los 12 meses;
- deuda con cuotas pendientes;
- variables distintos por mes;
- con y sin saldo inicial;
- conversión ARS/USD;
- mes negativo;
- modificación manual y recálculo solo de los meses afectados.

También cubre casos adicionales:

- frecuencia bimestral;
- estimación futura del convenio;
- inflación;
- ingreso indexado al dólar;
- "ya ocurrió" sin doble conteo;
- borrado de la demo;
- parseo de importes;
- ausencia de errores de punto flotante.

Además se verificó el flujo completo en la versión web con un navegador automatizado:

- cargar una cotización, ingresos (ARS y USD), un gasto fijo, una compra en cuotas y un saldo;
- cambiar un gasto "desde este mes" y fijar la cotización de un mes;
- alternar entre ARS y USD;
- recargar la página (persistencia) y eliminar un ingreso.

No se probó en dispositivos físicos. Los bundles de iOS y Android compilan (`expo export`).

## Fuera de alcance (no implementado a propósito)

- Conexión con bancos o billeteras e importación de movimientos o resúmenes.
- Pagos, transferencias, compraventa de moneda.
- Inversiones y patrimonio.
- Chatbot.
- Objetivos de ahorro.
- Módulos de viajes o proyectos.
- Amortización de préstamos.

## Pendientes / próximos pasos sugeridos

- Integración opcional con una fuente de cotizaciones y con publicaciones de convenios (ver la sección "Fuentes externas").
- Paso de mes automático: hoy, al cambiar de mes, el horizonte se corre solo. Los ajustes marcados "ya ocurrió" de meses pasados quedan guardados pero fuera de la proyección.
- Exportar o importar los datos (copia de seguridad).
- Frecuencias adicionales (quincenal, aguinaldo).
- Pruebas de interfaz automatizadas dentro del repositorio. Las pruebas de navegador se hicieron por fuera del repositorio.
