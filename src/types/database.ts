export type FitmentType = 'vehicle_specific' | 'universal';
export type OrderStatus =
  | 'pending'
  | 'pending_ach_clearance'
  | 'paid_ready_to_ship'
  | 'payment_failed'
  | 'processing'
  | 'shipped'
  | 'delivered';
export type PaymentStatus = 'unpaid' | 'paid' | 'failed' | 'refunded';
export type TrackingCarrier = 'USPS' | 'UPS' | 'FedEx';
export type CoreReturnStatus = 'not_applicable' | 'awaiting_return' | 'refunded';
export type UserRoleType = 'admin' | 'customer';

export type ProductSpecs = Record<string, string | number | boolean>;

export interface Category {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
  spec_template: string[];
}

export interface Vehicle {
  id: string;
  year: number;
  make: string;
  model: string;
  submodel: string;
  engine: string;
}

export interface Product {
  id: string;
  title: string;
  slug: string;
  sku: string;
  mpn: string;
  brand: string;
  category_id: string;
  price_usd: number;
  cost_usd: number;
  stock_qty: number;
  weight_lbs: number;
  fitment_type: FitmentType;
  core_charge_usd: number;
  is_hazmat: boolean;
  specs: ProductSpecs;
  image_url: string;
  description: string;
  created_at: string;
}

export interface ProductFitment {
  id: string;
  product_id: string;
  vehicle_id: string;
  fitment_notes: string | null;
}

export interface PartCrossReference {
  id: string;
  product_id: string;
  reference_number: string;
  brand_name: string;
}

export interface UserVehicle {
  id: string;
  user_id: string;
  vehicle_id: string;
  is_primary: boolean;
}

export interface ShippingAddress {
  street: string;
  city: string;
  state: string;
  zip: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  quantity: number;
  unit_price_usd: number;
  unit_core_charge_usd: number;
}

export interface Order {
  id: string;
  order_number: string;
  user_id: string | null;
  customer_email: string;
  customer_name: string;
  shipping_address: ShippingAddress;
  subtotal_usd: number;
  core_total_usd: number;
  tax_usd: number;
  shipping_usd: number;
  total_usd: number;
  status: OrderStatus;
  payment_status?: PaymentStatus;
  stripe_session_id?: string | null;
  stripe_payment_intent_id?: string | null;
  tracking_carrier: TrackingCarrier | null;
  tracking_number: string | null;
  core_return_status: CoreReturnStatus;
  created_at: string;
}

export interface StripePayout {
  id: string;
  stripe_payout_id: string;
  amount_cents: number;
  currency: string;
  status: string;
  arrival_date: string;
  method: string | null;
  payout_type: string | null;
  description: string | null;
  created_at: string;
}

export interface UserRole {
  user_id: string;
  role: UserRoleType;
}

export interface ProductWithRelations extends Product {
  category?: Category;
  fitments: Array<ProductFitment & { vehicle?: Vehicle }>;
  cross_references: PartCrossReference[];
}

export interface OrderWithItems extends Order {
  items: Array<OrderItem & { product?: Product }>;
}

export interface NhtsaDecodedVehicle {
  vin: string;
  year: number;
  make: string;
  model: string;
  submodel: string;
  engine: string;
}

export interface CartItem {
  product: ProductWithRelations;
  quantity: number;
}

export type FitmentCheckResult =
  | { status: 'guaranteed_fit'; notes: string | null }
  | { status: 'does_not_fit' }
  | { status: 'universal' }
  | { status: 'no_vehicle' };

export interface CatalogFilters {
  query: string;
  categoryId: string;
  brand: string;
  inStockOnly: boolean;
  fitOnlyActiveVehicle: boolean;
  specFilters: Record<string, string>;
}

export interface ProductFormPayload {
  id?: string;
  title: string;
  slug: string;
  sku: string;
  mpn: string;
  brand: string;
  category_id: string;
  price_usd: number;
  cost_usd: number;
  stock_qty: number;
  weight_lbs: number;
  fitment_type: FitmentType;
  core_charge_usd: number;
  is_hazmat: boolean;
  specs: ProductSpecs;
  image_url: string;
  description: string;
  cross_references: Array<{ reference_number: string; brand_name: string }>;
  fitments: Array<{ vehicle_id: string; fitment_notes: string | null }>;
}

export interface CheckoutPayload {
  customer_email: string;
  customer_name: string;
  shipping_address: ShippingAddress;
  shipping_carrier: TrackingCarrier;
  shipping_usd: number;
  tax_usd: number;
  items: Array<{ product_id: string; quantity: number }>;
}

export interface AuthSessionState {
  userId: string | null;
  email: string | null;
  role: UserRoleType | null;
}
