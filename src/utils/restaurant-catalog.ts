import { restaurants as starterRestaurants } from '../data/restaurants';
import type { Restaurant } from '../types';

const STORAGE_KEY = 'friha-food-admin-catalog-v1';
const UPDATED_EVENT = 'friha:catalog-updated';

export function loadRestaurantCatalog(): Restaurant[] {
  if (typeof window === 'undefined') return starterRestaurants;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return starterRestaurants;
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed as Restaurant[] : starterRestaurants;
  } catch {
    return starterRestaurants;
  }
}

export function saveRestaurantCatalog(catalog: Restaurant[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(catalog));
    window.dispatchEvent(new Event(UPDATED_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function resetRestaurantCatalog(): void {
  window.localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(UPDATED_EVENT));
}

export function subscribeToRestaurantCatalog(onChange: (catalog: Restaurant[]) => void): () => void {
  const refresh = () => onChange(loadRestaurantCatalog());
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) refresh();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(UPDATED_EVENT, refresh);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(UPDATED_EVENT, refresh);
  };
}
