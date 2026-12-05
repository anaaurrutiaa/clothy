# Clothy: carrito y pedidos — aportación de Lide

## Alcance implementado

Persistencia del carrito por usuario; alta, cambio de cantidad, eliminación y vaciado; selección real de talla y color; validación de existencias; cálculo de precios en el servidor; envío de $99 MXN y gratuito desde $1,500 MXN; confirmación con pago simulado; historial paginado y detalle del pedido propio. Se añadieron las páginas de envío, confirmación e historial, conectadas a la API y a la cookie de autenticación de Ana.

La confirmación usa transacciones de MongoDB: se comprueba cada variante, se descuenta el inventario, se guarda el pedido y se vacía el carrito. Si falla una operación, se revierte el conjunto. Cada modificación del carrito toma un bloqueo de escritura en el documento del usuario. La cabecera `Idempotency-Key` permite reintentar una compra sin crear otro pedido; el navegador conserva esa clave mientras la respuesta sea incierta.

Los precios, el propietario y el estado inicial se toman del servidor. No se aceptan desde el navegador. El pedido conserva el nombre y precio de cada producto al comprar, incluso si cambia el catálogo después. Un cliente no puede consultar pedidos ajenos. Solo un administrador puede avanzar el estado de confirmado a enviado y de enviado a entregado.

## Reparto y coordinación

- **Lide:** rutas y reglas de carrito y pedidos; transacciones e idempotencia; adaptación de los modelos Cart y Order; interfaz de carrito, envío, confirmación, historial y detalle; pruebas y documentación de estos endpoints.
- **Ana (trabajo previo observado en main):** servidor Express, conexión MongoDB, autenticación JWT, cookies, roles, API de usuarios e interfaz de cuenta. Se reutiliza su middleware; no se sustituye.
- **Emilio (rama feature/catalog-admin, commit 36a2a22):** API de productos y categorías, catálogo y detalle conectados, carga inicial de 16 productos y administración. Esta aportación parte de esa rama y conserva sus archivos y contratos.

La interfaz de producto de Emilio ya envía `productId`, `size`, `color` y `quantity` a `POST /api/cart/items`. Se reutiliza ese contrato directamente. El catálogo, sus filtros y el detalle se conservan: no se añaden rutas duplicadas de productos o categorías. El servidor integra ambas familias de rutas junto con las de autenticación de Ana.

No se atribuyen porcentajes de participación sin acuerdo del equipo. Añadir al informe el porcentaje real acordado y las tareas efectivamente integradas.

## Endpoints de esta aportación

| Método | Ruta | Autenticación | Función |
|---|---|---|---|
| GET | /api/cart | Cookie JWT o Bearer | Carrito del usuario, precios, stock y totales |
| POST | /api/cart/items | Cookie JWT o Bearer | Añadir o acumular una variante; body: productId, size, color, quantity |
| PATCH | /api/cart/items/:id | Cookie JWT o Bearer | Cambiar quantity (entero entre 1 y 99) |
| DELETE | /api/cart/items/:id | Cookie JWT o Bearer | Eliminar un artículo del carrito propio |
| DELETE | /api/cart | Cookie JWT o Bearer | Vaciar el carrito propio |
| POST | /api/orders | Cookie JWT o Bearer | Crear pedido: shippingAddress y paymentMethod=simulado; Idempotency-Key obligatoria |
| GET | /api/orders?page=1&limit=20 | Cookie JWT o Bearer | Historial propio, límite máximo 50 |
| GET | /api/orders/:id | Propietario o administrador | Detalle del pedido; 404 si es ajeno |
| PATCH | /api/orders/:id/status | Administrador | Avanzar estado: confirmado → enviado → entregado |

Las respuestas usan `{ data: ... }`; los errores usan `{ message: ... }`. La creación devuelve 201 y un reintento de la misma compra, 200. Errores esperados: 400 datos inválidos; 401 sin sesión; 403 sin rol; 404 recurso ajeno/inexistente; 409 stock/estado en conflicto; 415 formato incorrecto; 503 MongoDB sin soporte para transacciones. La autenticación por cookie conserva la comprobación de Origin de Ana.

## Ejecución y validación

Desde `backend`: `npm ci`, configurar `.env` a partir de `.env.template` y ejecutar `npm start`. Configurar `CLIENT_ORIGIN` con el origen exacto desde el que se abre la aplicación. En producción debe coincidir con la URL HTTPS de Render. Frontend y API se sirven juntos desde Express.

**MongoDB Atlas o replica set es obligatorio.** La URI de MongoDB standalone de la plantilla sirve de ejemplo de conexión, pero no permite finalizar compras: el servidor rechazará explícitamente esas operaciones en lugar de escribir datos parciales. No se han añadido credenciales reales ni cambiado la configuración de producción.

`npm test` ejecuta las reglas y, solo cuando existe `TEST_MONGODB_URI`, la integración HTTP/MongoDB. Para integración, usar una base desechable cuyo nombre termine en `_test` y que admita transacciones. Las pruebas crean sus propios usuarios, categoría y producto, y solo eliminan esos registros al finalizar. No se usa implícitamente `MONGODB_URI` para las pruebas.

Verificación local: **7 pruebas de reglas superadas**, ninguna fallida; comprobación sintáctica con `node --check` de todos los JavaScript. La prueba HTTP/MongoDB se omite únicamente en el equipo local cuando no existe `TEST_MONGODB_URI`.

**Integración completa superada en GitHub Actions**, con Node 22, dependencias instaladas desde el lockfile y MongoDB 8 en un replica set desechable. Pasaron los pasos de revisión sintáctica y de pruebas de reglas e integración HTTP/MongoDB. Evidencia: [ejecución 47480619864](https://github.com/anaaurrutiaa/clothy/actions/runs/47480619864), commit `df81cac`. El flujo se guarda en `.github/workflows/commerce.yml`. Esto verifica el comportamiento con una base de prueba; la comprobación del despliegue concreto en Render sigue pendiente.

Pruebas de integración preparadas: acceso sin sesión; cantidades inválidas; aislamiento de carritos; dos confirmaciones simultáneas con la misma clave; decremento único; ocultación de pedidos ajenos; rol de administrador; rollback cuando falta stock en el segundo artículo.

## Comprobación manual antes del video

1. Ejecutar la carga de productos de Emilio si la base de prueba aún no tiene catálogo y comprobar sus variantes en MongoDB.
2. Iniciar sesión con un cliente; añadir dos variantes al carrito, cambiar cantidades y eliminar una.
3. Completar el envío; comprobar importes y confirmar el pago simulado.
4. Verificar confirmación, historial, detalle, vaciado del carrito y stock descontado.
5. Iniciar sesión con otro cliente y verificar que no aparecen pedidos ajenos.
6. Verificar la operación protegida por rol con un administrador.
7. Repetir en Render y revisar las pantallas a 375 y 1280 px antes de grabar.

## Datos para completar el informe

El envío recopila calle, número, colonia, código postal, estado y teléfono. Quedan asociados al pedido en MongoDB y solo se devuelven al propietario o al administrador. No se capturan datos bancarios ni se realizan cobros. La cookie JWT existente es HttpOnly, SameSite=strict y Secure en producción. La nueva clave en sessionStorage se utiliza para evitar pedidos duplicados; no contiene datos personales ni es un token de acceso. El análisis legal final debe describir también el resto de datos y servicios que use el equipo.

**Borrador de reflexión para revisar y personalizar:** En mi parte trabajé la conexión entre el carrito y la API, las validaciones de variantes y existencias y la creación de pedidos. El reto técnico principal fue mantener coherentes carrito, pedido e inventario y evitar duplicados ante reintentos. Se utilizó ChatGPT/Codex para apoyar la revisión, generación de código y pruebas. Los resultados se revisaron contra los modelos y la autenticación existentes y se comprobaron con pruebas de reglas y validación sintáctica; la ejecución completa con MongoDB y Render debe validarse antes de entregar. Adaptar este texto a lo aprendido y comprobado personalmente.

## Pendientes de la entrega grupal

Validación conjunta en MongoDB/Render; reporte PDF con accesos, capturas y participación acordada; reflexiones personales; video de 3–6 minutos en producción; ZIP completo sin node_modules y con .env.template. Esta aportación por sí sola no acredita esos pendientes.
