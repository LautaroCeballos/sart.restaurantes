import type { Category, Dish, MenuSection, Restaurant, Table } from '../types';
import { demoCategories, demoDishes, demoRestaurants } from './demo';
import * as supabase from './supabase';

export type { MenuSection };

/**
 * Capa de acceso a datos.
 *
 * Si SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY están configuradas, lê do
 * Supabase via RPC pública `get_public_menu` (sem expor qr_token).
 * Senão, usa o seed local (`demo.ts`) para desenvolvimento offline.
 */

const useSupabase = supabase.isSupabaseConfigured();

const restaurants = demoRestaurants;
const categories = demoCategories;
const dishes = demoDishes;

export async function getRestaurantBySlug(slug: string): Promise<Restaurant | null> {
  if (useSupabase) return supabase.getRestaurantBySlug(slug);
  return restaurants.find((restaurant) => restaurant.slug === slug) ?? null;
}

export async function listRestaurants(): Promise<Restaurant[]> {
  if (useSupabase) return supabase.listRestaurants();
  return restaurants;
}

export async function getTable(
  restaurantId: string,
  tableNumber: string | null,
): Promise<Table | null> {
  if (useSupabase) return supabase.getTable(restaurantId, tableNumber);
  if (!tableNumber) return null;
  const restaurant = restaurants.find((item) => item.id === restaurantId);
  return restaurant?.tables.find((table) => String(table.number) === tableNumber) ?? null;
}

export async function getMenu(restaurantId: string): Promise<MenuSection[]> {
  if (useSupabase) return supabase.getMenu(restaurantId);
  const restaurantCategories = categories
    .filter((category) => category.restaurantId === restaurantId)
    .sort((a, b) => a.order - b.order);

  return restaurantCategories
    .map((category) => ({
      category,
      dishes: dishes.filter(
        (dish) =>
          dish.restaurantId === restaurantId &&
          dish.categoryId === category.id &&
          dish.available,
      ),
    }))
    .filter((section) => section.dishes.length > 0);
}

export async function getDishBySlug(
  restaurantId: string,
  slug: string,
): Promise<{ dish: Dish; category: Category } | null> {
  if (useSupabase) return supabase.getDishBySlug(restaurantId, slug);
  const dish = dishes.find(
    (item) => item.restaurantId === restaurantId && item.slug === slug,
  );
  if (!dish) return null;

  const category = categories.find((item) => item.id === dish.categoryId);
  if (!category) return null;

  return { dish, category };
}

export async function getRelatedDishes(
  restaurantId: string,
  categoryId: string,
  excludeDishId: string,
  limit = 3,
): Promise<Dish[]> {
  if (useSupabase) return supabase.getRelatedDishes(restaurantId, categoryId, excludeDishId, limit);
  return dishes
    .filter(
      (dish) =>
        dish.restaurantId === restaurantId &&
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
  if (useSupabase) return supabase.getDishBySlugAnyCategory(restaurantId, slug);
  return (
    dishes.find(
      (dish) => dish.restaurantId === restaurantId && dish.slug === slug,
    ) ?? null
  );
}
