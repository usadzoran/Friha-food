export type RestaurantCategory = 'تقليدي' | 'مشاوي' | 'وجبات سريعة' | 'حلويات';

export interface Dish {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
  badge?: string;
}

export interface Restaurant {
  id: string;
  name: string;
  cuisine: RestaurantCategory;
  description: string;
  location: string;
  deliveryMinutes: string;
  image: string;
  whatsappNumber: string;
  whatsappOptIn: boolean;
  demo: boolean;
  dishes: Dish[];
}

export interface CartLine {
  restaurantId: string;
  dishId: string;
  quantity: number;
}

export interface CustomerDetails {
  name: string;
  phone: string;
  address: string;
  note: string;
  consent: boolean;
}
