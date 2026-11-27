export interface MenuItem {
  id: number;
  name: string;
  price: number;
  image_url?: string;
  description?: string;
  restaurant_id?: number;
  /** Units left; 0 = sold out. */
  stock?: number;
}

export interface Restaurant {
  id: number;
  name: string;
  address?: string;
  phone?: string;
  image_url?: string;
  menu_items?: MenuItem[];
}

export interface CartItem {
  order_item_id?: number;
  menu_item_id?: number;
  restaurant_id?: number;
  menu_item_name: string;
  menu_item_description?: string;
  menu_item_image_url?: string;
  price: number;
  quantity?: number;
  stock?: number;
}

export interface Cart {
  total_price: number;
  order_items: CartItem[];
}

export interface OrderLine {
  menu_item_id?: number;
  restaurant_id: number;
  menu_item_name: string;
  price: number;
  quantity: number;
}

export interface Order {
  id: number;
  total_price: number;
  status: string;
  created_at: string;
  lines: OrderLine[];
}

export interface Credentials {
  username: string;
  password: string;
}

export interface SignupInput {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
}

export interface QuickBiteApi {
  getRestaurants(): Promise<Restaurant[]>;
  getMenus(restaurantId: number): Promise<MenuItem[]>;
  getCart(): Promise<Cart>;
  login(credentials: Credentials): Promise<void>;
  logout(): Promise<void>;
  signup(input: SignupInput): Promise<void>;
  addItemToCart(menuId: number): Promise<void>;
  updateCartItem(menuItemId: number, quantity: number): Promise<void>;
  /** The same idempotency key must be reused when retrying one checkout attempt. */
  checkout(idempotencyKey: string): Promise<Order>;
  getOrders(): Promise<Order[]>;
}
