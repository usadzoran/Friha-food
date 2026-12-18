import type { Dish, Restaurant } from '../types';
import { supabase } from '../lib/supabase';

const UPDATED_EVENT = 'friha:catalog-updated';

interface DishRow {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
  badge: string | null;
}

interface RestaurantRow {
  id: string;
  name: string;
  cuisine: Restaurant['cuisine'];
  description: string;
  location: string;
  delivery_minutes: string;
  image: string;
  whatsapp_number: string;
  is_demo: boolean;
  dishes: DishRow[];
}

function toRestaurant(row: RestaurantRow): Restaurant {
  return {
    id: row.id,
    name: row.name,
    cuisine: row.cuisine,
    description: row.description,
    location: row.location,
    deliveryMinutes: row.delivery_minutes,
    image: row.image,
    whatsappNumber: row.whatsapp_number,
    demo: row.is_demo,
    dishes: (row.dishes ?? []).map((dish): Dish => ({
      id: dish.id,
      name: dish.name,
      description: dish.description,
      price: Number(dish.price),
      image: dish.image,
      ...(dish.badge ? { badge: dish.badge } : {})
    }))
  };
}

function notifyCatalogUpdated() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(UPDATED_EVENT));
}

export async function loadRestaurantCatalog(): Promise<Restaurant[]> {
  const { data, error } = await supabase
    .from('restaurants')
    .select('id,name,cuisine,description,location,delivery_minutes,image,whatsapp_number,is_demo,dishes(id,name,description,price,image,badge)')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return ((data ?? []) as unknown as RestaurantRow[]).map(toRestaurant);
}

export async function saveRestaurant(restaurant: Restaurant): Promise<void> {
  const { error } = await supabase.from('restaurants').upsert({
    id: restaurant.id,
    name: restaurant.name,
    cuisine: restaurant.cuisine,
    description: restaurant.description,
    location: restaurant.location,
    delivery_minutes: restaurant.deliveryMinutes,
    image: restaurant.image,
    whatsapp_number: restaurant.whatsappNumber,
    is_demo: restaurant.demo,
    updated_at: new Date().toISOString()
  });
  if (error) throw error;
  notifyCatalogUpdated();
}

export async function removeRestaurant(id: string): Promise<void> {
  const { error } = await supabase.from('restaurants').delete().eq('id', id);
  if (error) throw error;
  notifyCatalogUpdated();
}

export async function saveDish(restaurantId: string, dish: Dish): Promise<void> {
  const { error } = await supabase.from('dishes').upsert({
    id: dish.id,
    restaurant_id: restaurantId,
    name: dish.name,
    description: dish.description,
    price: dish.price,
    image: dish.image,
    badge: dish.badge ?? null,
    updated_at: new Date().toISOString()
  });
  if (error) throw error;
  const { error: restaurantError } = await supabase.from('restaurants')
    .update({ is_demo: false, updated_at: new Date().toISOString() })
    .eq('id', restaurantId);
  if (restaurantError) throw restaurantError;
  notifyCatalogUpdated();
}

export async function removeDish(id: string): Promise<void> {
  const { error } = await supabase.from('dishes').delete().eq('id', id);
  if (error) throw error;
  notifyCatalogUpdated();
}

export function subscribeToRestaurantCatalog(onChange: () => void): () => void {
  window.addEventListener(UPDATED_EVENT, onChange);
  return () => window.removeEventListener(UPDATED_EVENT, onChange);
}
