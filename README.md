# Mesa Viva

Protótipo funcional de **carta digital con holograma 3D** para restaurantes en Brasil.

El cliente escanea el QR de la mesa, abre el menú en el navegador (sin instalar nada),
gira el plato en 3D y pide por WhatsApp con la mesa ya identificada.

La demo usa el restaurante ficticio **Casa Maré** (Leblon, Río de Janeiro) con 10 platos.

---

## Correr el proyecto

Requisitos: Node 22.12+ (probado con Node 24).

```bash
npm install
npm run dev
```

Abrir http://localhost:4321

| Ruta | Qué hace |
| --- | --- |
| `/` | Landing del producto |
| `/casa-mare` | Menú del restaurante |
| `/casa-mare?m=7` | Menú con la mesa 7 identificada (así llega el QR) |
| `/casa-mare/prato/picanha-na-brasa?m=7` | Detalle + holograma 3D |
| `/casa-mare/mesas` | QR imprimibles de todas las mesas |
| `/api/qr?data=...` | Genera un QR en SVG |
| `/api/events` | Analytics mínimo (POST) |

Build de producción:

```bash
npm run build
npm run preview   # node ./dist/server/entry.mjs
```

Chequeos:

```bash
npm run check     # Astro + TypeScript
npm run visual    # capturas Playwright + errores de consola (requiere dev/preview corriendo)
```

---

## Qué está implementado

- Menú SSR en **pt-BR**, mobile-first, con categorías y platos desde una capa de datos.
- QR por mesa: el número de mesa viaja en `?m=`, no en la URL del local.
- Detalle de plato con **visor 3D procedural** (three.js): plato, comida y shader de
  holograma generados en código, sin archivos de modelo.
- Fallback automático si no hay WebGL (emoji + CSS).
- Botón de WhatsApp que envía `mesa + plato + precio` prellenado.
- Alérgenos y dietas con la terminología de Brasil.
- Página de QR imprimibles con `window.print()` y CSS de impresión.
- Analytics sin cookies ni PII: `menu_view`, `dish_view`, `qr_page_view`.
- JSON-LD de `Restaurant` / `MenuItem` para SEO.
- Visor pausado cuando no está en pantalla (ahorra batería en Android).

---

## Decisiones de arquitectura

### Una sola base de datos (multi-tenant)

**No** una base por restaurante. El esquema de `db/schema.sql` usa:

- `restaurant_id` en todo el contenido;
- **RLS** para que cada dueño vea solo sus filas (`restaurant_members`);
- lectura pública solo cuando el restaurante está activo;
- `tables` sin lectura pública para no filtrar `qr_token`;
- la mesa se resuelve server-side (service role o RPC) y nunca se expone el token.

Una base por cliente se vuelve inviable con decenas de locales: migraciones × N,
backups × N, pools de conexión × N y cero analítica cruzada. Si un cliente enterprise
exige aislamiento físico, se le da un proyecto Supabase dedicado sin cambiar el código,
porque `restaurant_id` ya está en todos lados.

### Astro SSR + islas mínimas

Astro renderiza HTML en el servidor y solo hidrata el visor. En un Android intermedio
el menú carga sin descargar un framework entero. El 3D (three.js, ~600 KB) se carga
únicamente en la página de detalle del plato.

Si más adelante querés que el menú sea estático y rápido de servir, podés prerenderizar
`/[slug]` y dejar SSR solo para el detalle; la mesa se resuelve por query string.

### Holograma procedural primero

El visor no depende de assets 3D. Construye primitivas (`steak`, `bowl`, `sushi`,
`dessert`, `drink`, `plate`) y les aplica un shader con fresnel, scanlines y partículas.
Eso permite:

- lanzar la demo sin pipeline de modelado;
- mantener un look consistente de marca;
- ocultar la topología imperfecta de modelos generados por IA;
- reemplazar después la geometría por GLB reales sin tocar los controles ni el shader.

### Capa de datos conmutable

`src/lib/data/index.ts` expone funciones (`getRestaurantBySlug`, `getMenu`,
`getDishBySlug`, …) que hoy leen de `src/lib/data/demo.ts`. Para pasar a Postgres,
implementás las mismas firmas con Supabase y no cambia ninguna página.

---

## Pasar a Supabase

1. Crear proyecto en **São Paulo (`sa-east-1`)**.
2. Ejecutar `db/schema.sql` en el SQL Editor.
3. `npm i @supabase/supabase-js`
4. Implementar `src/lib/data/supabase.ts` con las mismas firmas.
5. Subir fotos/GLB/USDZ a Storage y servir por CDN.
6. Agregar auth para el panel del restaurante y políticas ya cubiertas por RLS.

Ejemplo de reemplazo:

```ts
// src/lib/data/supabase.ts
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  import.meta.env.SUPABASE_URL,
  import.meta.env.SUPABASE_ANON_KEY,
);

export async function getMenu(restaurantId: string) {
  const { data: categories } = await supabase
    .from('categories')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('position');

  const { data: dishes } = await supabase
    .from('dishes')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .eq('is_available', true);

  // agrupar categories + dishes
}
```

Para el menú público conviene una **RPC** (`get_public_menu(slug, table_number)`) que
devuelva el menú y el label de la mesa en una sola llamada, sin exponer `qr_token`.

---

## Assets 3D: el costo real del producto

No arranques por fotogrametría. El orden que recomiendo:

| Nivel | Técnica | Costo | Cuándo |
| --- | --- | --- | --- |
| 1 | Turntable 360° (fotos) | casi cero | MVP, todos los platos |
| 2 | IA image-to-3D + shader holograma | casi cero | platos destacados |
| 3 | Fotogrametría | medio | 5–10 platos héroe |

**Rig casero de fotos:** bandeja giratoria, fondo negro mate, celular fijo en trípode,
dos luces difusas, foco/exposición bloqueados, sin flash ni zoom. Girar de a 15°,
24 fotos por altura, dos alturas = 48–72 fotos.

**Herramientas:** Meshroom (gratis, GPU NVIDIA), RealityCapture (gratis bajo USD 1M
de facturación), KIRI Engine / Polycam para pruebas. Limpieza en Blender: decimar a
30–50k triángulos, hornear color/normal/roughness, exportar **GLB con Draco** de 3–6 MB.

**Ventaja de negocio:** los platos se repiten. Modelá una picanha, una moqueca o un
combinado una vez y reutilizalos en todos los clientes (`dish_templates` en el esquema).

---

## AR (fase 3)

El botón "Ver na minha mesa" ya está en la UI, deshabilitado a propósito: sin GLB real
no hay nada honesto que mostrar.

Cuando tengas el modelo, usá `model-viewer` (no inventes tracking propio):

```html
<script type="module" src="/vendor/model-viewer.min.js"></script>

<model-viewer
  src="/models/picanha.glb"
  ios-src="/models/picanha.usdz"
  ar
  ar-modes="webxr scene-viewer quick-look"
  camera-controls
  shadow-intensity="0"
></model-viewer>
```

- Android: WebXR / Scene Viewer.
- iOS: **no soporta WebXR**; `ios-src` en USDZ abre AR Quick Look. Blender exporta USDZ.
- El QR es solo el link de entrada. El modelo se ancla al plano detectado, no al QR.
- Siempre dejá el visor 3D y la foto como fallback.

---

## Deploy

El proyecto usa `@astrojs/node` en modo standalone:

```bash
npm run build
PORT=8080 node ./dist/server/entry.mjs
```

Para Vercel conviene cambiar a `@astrojs/vercel` (región `gru1`, São Paulo). Para
Cloudflare, `@astrojs/cloudflare`. Los assets 3D van a R2/S3 + CDN, nunca al repo.

Detalle: los QR usan `Astro.url.origin`. Detrás de un proxy configurá
`security.allowedDomains` en `astro.config.mjs` para que el origen sea el correcto.

---

## Windows: Smart App Control y npm

En esta máquina, **Smart App Control** bloquea el binding nativo de Astro 7. Por eso:

- `.npmrc` tiene `force=true` para permitir instalar el fallback WASM;
- `@astrojs/compiler-binding-wasm32-wasi` está en `devDependencies`.

El build y el dev server funcionan igual (1–2 s de arranque en esta máquina). En
Linux/macOS podés borrar `.npmrc` y desinstalar el paquete WASM.

---

## Roadmap

1. **Persistencia real** con Supabase + panel de admin (auth, CRUD de platos, upload).
2. **Token por mesa** con expiración y rate limit para evitar pedidos remotos.
3. **Pedidos**: WhatsApp estructurado → Pix / Mercado Pago → integración POS.
4. **AR**: GLB/USDZ + `model-viewer` + hit-test.
5. **Biblioteca de platos** compartida entre restaurantes.
6. **i18n** (es/en) para zonas turísticas.
7. **Tests E2E** en Android de gama baja real.

---

## Límites de la demo

- Datos ficticios; no hay pedidos ni pagos reales.
- El holograma es una representación estilizada, no una réplica del plato.
- La página `/mesas` no tiene autenticación: es solo demostración.
- El visor 3D actual es procedural. Para el producto final hacen falta los GLB.
- Analytics escribe en consola; falta la tabla `events` conectada.
