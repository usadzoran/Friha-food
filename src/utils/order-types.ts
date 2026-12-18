export interface CreateOrderBody {
  restaurantId: string;
  items: Array<{ dishId: string; quantity: number }>;
  customer: {
    name: string;
    phone: string;
    address: string;
    note?: string;
    consent: boolean;
  };
}

export interface CreateOrderResult {
  ok: boolean;
  orderReference?: string;
  demo?: boolean;
  error?: string;
  message?: string;
}
