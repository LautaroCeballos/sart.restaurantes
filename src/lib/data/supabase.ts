import type { Category, Dish, MenuSection, Restaurant, Table } from '../types';

interface MenuBundle {
  restaurant: Omit<Restaurant, 'tables'>;
  categories: Category[];
  dishes: Dish[];
  tables: Table[];
}

interface CacheEntry {
  value: MenuBundle | null;
  expiresAt: number;
}

const TTL_MS = 30_000;
const cache = new Map<string, CacheEntry>();

function normalizeBundle(bundle: MenuBundle): MenuBundle {
  return {
    restaurant: {
      ...bundle.restaurant,
      tagline: bundle.restaurant.tagline ?? '',
      description: bundle.restaurant.description ?? '',
      address: bundle.restaurant.address ?? '',
      city: bundle.restaurant.city ?? '',
      phone: bundle.restaurant.phone ?? '',
      whatsapp: bundle.restaurant.whatsapp ?? '',
      instagram: bundle.restaurant.instagram ?? undefined,
      hours: bundle.restaurant.hours ?? '',
    },
    categories: (bundle.categories ?? []).map((c) => ({
      ...c,
      restaurantId: c.restaurantId ?? bundle.restaurant.id,
    })),
    dishes: (bundle.dishes ?? []).map((d) => ({
      ...d,
      restaurantId: d.restaurantId ?? bundle.restaurant.id,
      description: d.description ?? '',
      emoji: d.emoji ?? '🍽️',
      tags: Array.isArray(d.tags) ? d.tags : [],
      allergens: Array.isArray(d.allergens) ? d.allergens : [],
      hologram: d.hologram ?? { shape: 'plate', color: '#6ee7d7' },
      available: Boolean(d.available),
      featured: d.featured ? true : undefined,
      pairing: d.pairing ?? undefined,
    })) as Dish[],
    tables: (bundle.tables ?? []).map((t) => ({
      ...t,
      label: t.label ?? ('Mesa ' + String(t.number).padStart(2, '0')),
    })),
  };
}

function getConfig(): { url: string; key: string } | null {
  const url = import.meta.env.SUPABASE_URL || process.env.SUPABASE_URL;
  const key =
    import.meta.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ''), key };
}

export function isSupabaseConfigured(): boolean {
  return getConfig() !== null;
}

async function fetchBundle(slug: string): Promise<MenuBundle | null> {
  const config = getConfig();
  if (!config) return null;

  const cached = cache.get(slug);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const response = await fetch(`${config.url}/rest/v1/rpc/get_public_menu`, {
    method: 'POST',
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_slug: slug }),
  });

  if (!response.ok) {
    console.error('[supabase] get_public_menu failed', response.status, await response.text());
    return null;
  }

  const data = (await response.json()) as MenuBundle | null;
  const value = data && data.restaurant ? normalizeBundle(data) : null;
  const entry = { value, expiresAt: Date.now() + TTL_MS };
  cache.set(slug, entry);
  if (value) cache.set('id:' + value.restaurant.id, entry);
  return value;
}

async function getRestaurantBundle(slug: string): Promise<MenuBundle | null> {
  return fetchBundle(slug);
}

function toRestaurant(bundle: MenuBundle): Restaurant {
  return { ...bundle.restaurant, tables: bundle.tables } as Restaurant;
}

export async function getRestaurantBySlug(slug: string): Promise<Restaurant | null> {
  const bundle = await getRestaurantBundle(slug);
  return bundle ? toRestaurant(bundle) : null;
}

export async function listRestaurants(): Promise<Restaurant[]> {
  // The public app only needs the demo restaurant; listing is not exposed via RPC.
  // Fall back to the known slug.
  const bundle = await getRestaurantBundle('casa-mare');
  return bundle ? [toRestaurant(bundle)] : [];
}

export async function getTable(
  restaurantId: string,
  tableNumber: string | null,
): Promise<Table | null> {
  if (!tableNumber) return null;
  // We don't have slug here; scan cache for a bundle containing this restaurant.
  for (const entry of cache.values()) {
    const bundle = entry.value;
    if (bundle && bundle.restaurant.id === restaurantId) {
      return bundle.tables.find((table) => String(table.number) === tableNumber) ?? null;
    }
  }
  return null;
}

export async function getMenu(restaurantId: string): Promise<MenuSection[]> {
  const bundle = findBundleByRestaurantId(restaurantId);
  if (!bundle) return [];
  return buildMenu(bundle);
}

export async function getDishBySlug(
  restaurantId: string,
  slug: string,
): Promise<{ dish: Dish; category: Category } | null> {
  const bundle = findBundleByRestaurantId(restaurantId);
  if (!bundle) return null;
  const dish = bundle.dishes.find((item) => item.slug === slug);
  if (!dish) return null;
  const category = bundle.categories.find((item) => item.id === dish.categoryId);
  if (!category) return null;
  return { dish, category };
}

export async function getRelatedDishes(
  restaurantId: string,
  categoryId: string,
  excludeDishId: string,
  limit = 3,
): Promise<Dish[]> {
  const bundle = findBundleByRestaurantId(restaurantId);
  if (!bundle) return [];
  return bundle.dishes
    .filter(
      (dish) =>
        dish.categoryId === categoryId &&
        dish.id !== excludeDishId &&
        dish.available,
    )
    .slice(0, limit);
}

export async function getDishBySlugAnyCategory(
  restaurantId: string,
  slug: string,
): Promise<Dish | null> {
  const bundle = findBundleByRestaurantId(restaurantId);
  if (!bundle) return null;
  return bundle.dishes.find((dish) => dish.slug === slug) ?? null;
}

function findBundleByRestaurantId(restaurantId: string): MenuBundle | null {
  for (const entry of cache.values()) {
    if (entry.value && entry.value.restaurant.id === restaurantId) return entry.value;
  }
  return null;
}

function buildMenu(bundle: MenuBundle): MenuSection[] {
  return [...bundle.categories]
    .sort((a, b) => a.order - b.order)
    .map((category) => ({
      category,
      dishes: bundle.dishes.filter(
        (dish) => dish.categoryId === category.id && dish.available,
      ),
    }))
    .filter((section) => section.dishes.length > 0);
}
