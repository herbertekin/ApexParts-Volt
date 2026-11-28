-- ApexParts & Volt: Complete PostgreSQL Schema, Indexes, RLS, Storage & Atomic Checkout RPC
-- Run this migration in your Supabase SQL Editor or via Supabase CLI.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Categories
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  parent_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  spec_template jsonb NOT NULL DEFAULT '[]'::jsonb
);

-- 2. Vehicles
CREATE TABLE IF NOT EXISTS public.vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  year integer NOT NULL CHECK (year >= 1950 AND year <= 2035),
  make text NOT NULL,
  model text NOT NULL,
  submodel text NOT NULL,
  engine text NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS vehicles_unique_spec_idx
  ON public.vehicles (year, make, model, submodel, engine);

CREATE INDEX IF NOT EXISTS vehicles_lookup_idx
  ON public.vehicles (year, make, model);

-- 3. Products
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  sku text NOT NULL UNIQUE,
  mpn text NOT NULL,
  brand text NOT NULL,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  price_usd numeric(10,2) NOT NULL CHECK (price_usd >= 0),
  cost_usd numeric(10,2) NOT NULL DEFAULT 0 CHECK (cost_usd >= 0),
  stock_qty integer NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  weight_lbs numeric(6,2) NOT NULL DEFAULT 1.00 CHECK (weight_lbs >= 0),
  fitment_type text NOT NULL CHECK (fitment_type IN ('vehicle_specific', 'universal')),
  core_charge_usd numeric(10,2) NOT NULL DEFAULT 0 CHECK (core_charge_usd >= 0),
  is_hazmat boolean NOT NULL DEFAULT false,
  specs jsonb NOT NULL DEFAULT '{}'::jsonb,
  image_url text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS products_specs_gin_idx ON public.products USING GIN (specs);
CREATE INDEX IF NOT EXISTS products_title_idx ON public.products (title);
CREATE INDEX IF NOT EXISTS products_sku_idx ON public.products (sku);
CREATE INDEX IF NOT EXISTS products_mpn_idx ON public.products (mpn);
CREATE INDEX IF NOT EXISTS products_category_idx ON public.products (category_id);

-- 4. Product Fitments
CREATE TABLE IF NOT EXISTS public.product_fitments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  fitment_notes text,
  UNIQUE (product_id, vehicle_id)
);

CREATE INDEX IF NOT EXISTS product_fitments_product_idx ON public.product_fitments (product_id);
CREATE INDEX IF NOT EXISTS product_fitments_vehicle_idx ON public.product_fitments (vehicle_id);

-- 5. Part Cross References
CREATE TABLE IF NOT EXISTS public.part_cross_references (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  reference_number text NOT NULL,
  brand_name text NOT NULL
);

CREATE INDEX IF NOT EXISTS part_cross_ref_num_idx ON public.part_cross_references (reference_number);
CREATE INDEX IF NOT EXISTS part_cross_ref_product_idx ON public.part_cross_references (product_id);

-- 6. User Vehicles (My Garage)
CREATE TABLE IF NOT EXISTS public.user_vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  is_primary boolean NOT NULL DEFAULT true,
  UNIQUE (user_id, vehicle_id)
);

-- 7. Orders & Order Items
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_email text NOT NULL,
  customer_name text NOT NULL,
  shipping_address jsonb NOT NULL,
  subtotal_usd numeric(10,2) NOT NULL,
  core_total_usd numeric(10,2) NOT NULL DEFAULT 0,
  tax_usd numeric(10,2) NOT NULL DEFAULT 0,
  shipping_usd numeric(10,2) NOT NULL DEFAULT 0,
  total_usd numeric(10,2) NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'shipped', 'delivered')),
  tracking_carrier text CHECK (tracking_carrier IN ('USPS', 'UPS', 'FedEx')),
  tracking_number text,
  core_return_status text NOT NULL DEFAULT 'not_applicable' CHECK (core_return_status IN ('not_applicable', 'awaiting_return', 'refunded')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_usd numeric(10,2) NOT NULL,
  unit_core_charge_usd numeric(10,2) NOT NULL DEFAULT 0
);

-- 8. User Roles
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'customer' CHECK (role IN ('admin', 'customer'))
);

-- Admin Helper Function (avoids recursive RLS evaluation)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'admin'
  );
$$;

-- Enable Row-Level Security on all tables
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_fitments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.part_cross_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Public Read Policies for Catalog Tables
DROP POLICY IF EXISTS "Public select categories" ON public.categories;
CREATE POLICY "Public select categories" ON public.categories FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admin all categories" ON public.categories;
CREATE POLICY "Admin all categories" ON public.categories FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public select vehicles" ON public.vehicles;
CREATE POLICY "Public select vehicles" ON public.vehicles FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admin all vehicles" ON public.vehicles;
CREATE POLICY "Admin all vehicles" ON public.vehicles FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public select products" ON public.products;
CREATE POLICY "Public select products" ON public.products FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admin all products" ON public.products;
CREATE POLICY "Admin all products" ON public.products FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public select product_fitments" ON public.product_fitments;
CREATE POLICY "Public select product_fitments" ON public.product_fitments FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admin all product_fitments" ON public.product_fitments;
CREATE POLICY "Admin all product_fitments" ON public.product_fitments FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public select part_cross_references" ON public.part_cross_references;
CREATE POLICY "Public select part_cross_references" ON public.part_cross_references FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admin all part_cross_references" ON public.part_cross_references;
CREATE POLICY "Admin all part_cross_references" ON public.part_cross_references FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- User Vehicles Policies
DROP POLICY IF EXISTS "Users manage own vehicles" ON public.user_vehicles;
CREATE POLICY "Users manage own vehicles" ON public.user_vehicles
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Admin all user_vehicles" ON public.user_vehicles;
CREATE POLICY "Admin all user_vehicles" ON public.user_vehicles
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Orders & Order Items Policies
DROP POLICY IF EXISTS "Users view own orders" ON public.orders;
CREATE POLICY "Users view own orders" ON public.orders
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "Authenticated or guest insert orders via RPC" ON public.orders;
CREATE POLICY "Authenticated or guest insert orders via RPC" ON public.orders
  FOR INSERT WITH CHECK (auth.uid() IS NULL OR auth.uid() = user_id);
DROP POLICY IF EXISTS "Admin manage orders" ON public.orders;
CREATE POLICY "Admin manage orders" ON public.orders
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Users view own order items" ON public.order_items;
CREATE POLICY "Users view own order items" ON public.order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND (o.user_id = auth.uid() OR public.is_admin())
    )
  );
DROP POLICY IF EXISTS "Admin manage order items" ON public.order_items;
CREATE POLICY "Admin manage order items" ON public.order_items
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- User Roles Policies
DROP POLICY IF EXISTS "Users read own role" ON public.user_roles;
CREATE POLICY "Users read own role" ON public.user_roles
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "Admin manage user roles" ON public.user_roles;
CREATE POLICY "Admin manage user roles" ON public.user_roles
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Atomic Checkout RPC (decrements stock_qty safely in a single transaction)
CREATE OR REPLACE FUNCTION public.place_order(
  p_customer_email text,
  p_customer_name text,
  p_shipping_address jsonb,
  p_shipping_carrier text,
  p_shipping_usd numeric,
  p_tax_usd numeric,
  p_items jsonb
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_item jsonb;
  v_product public.products;
  v_qty integer;
  v_subtotal numeric(10,2) := 0;
  v_core_total numeric(10,2) := 0;
  v_total numeric(10,2) := 0;
  v_has_core boolean := false;
  v_order_number text;
BEGIN
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Cart cannot be empty';
  END IF;

  -- Lock & validate inventory for every line item
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::integer;
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid item quantity';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = (v_item->>'product_id')::uuid
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product % not found', v_item->>'product_id';
    END IF;

    IF v_product.stock_qty < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for SKU % (available: %, requested: %)', v_product.sku, v_product.stock_qty, v_qty;
    END IF;

    UPDATE public.products
    SET stock_qty = stock_qty - v_qty
    WHERE id = v_product.id;

    v_subtotal := v_subtotal + (v_product.price_usd * v_qty);
    v_core_total := v_core_total + (v_product.core_charge_usd * v_qty);
    IF v_product.core_charge_usd > 0 THEN
      v_has_core := true;
    END IF;
  END LOOP;

  v_total := v_subtotal + v_core_total + COALESCE(p_tax_usd, 0) + COALESCE(p_shipping_usd, 0);
  v_order_number := 'APV-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));

  INSERT INTO public.orders (
    order_number,
    user_id,
    customer_email,
    customer_name,
    shipping_address,
    subtotal_usd,
    core_total_usd,
    tax_usd,
    shipping_usd,
    total_usd,
    status,
    tracking_carrier,
    core_return_status
  )
  VALUES (
    v_order_number,
    auth.uid(),
    p_customer_email,
    p_customer_name,
    p_shipping_address,
    v_subtotal,
    v_core_total,
    COALESCE(p_tax_usd, 0),
    COALESCE(p_shipping_usd, 0),
    v_total,
    'pending',
    CASE WHEN p_shipping_carrier IN ('USPS', 'UPS', 'FedEx') THEN p_shipping_carrier ELSE 'UPS' END,
    CASE WHEN v_has_core THEN 'awaiting_return' ELSE 'not_applicable' END
  )
  RETURNING * INTO v_order;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::integer;
    SELECT * INTO v_product FROM public.products WHERE id = (v_item->>'product_id')::uuid;

    INSERT INTO public.order_items (
      order_id,
      product_id,
      quantity,
      unit_price_usd,
      unit_core_charge_usd
    )
    VALUES (
      v_order.id,
      v_product.id,
      v_qty,
      v_product.price_usd,
      v_product.core_charge_usd
    );
  END LOOP;

  RETURN v_order;
END;
$$;

-- Secure Guest/Customer Order Lookup RPC (requires exact order_number + email match)
CREATE OR REPLACE FUNCTION public.lookup_order_by_number(
  p_order_number text,
  p_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_items jsonb;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE upper(order_number) = upper(trim(p_order_number))
    AND lower(customer_email) = lower(trim(p_email))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', oi.id,
        'order_id', oi.order_id,
        'product_id', oi.product_id,
        'quantity', oi.quantity,
        'unit_price_usd', oi.unit_price_usd,
        'unit_core_charge_usd', oi.unit_core_charge_usd,
        'product', to_jsonb(p)
      )
    ),
    '[]'::jsonb
  ) INTO v_items
  FROM public.order_items oi
  LEFT JOIN public.products p ON p.id = oi.product_id
  WHERE oi.order_id = v_order.id;

  RETURN to_jsonb(v_order) || jsonb_build_object('items', v_items);
END;
$$;

-- Storage Bucket for Product Images
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read product-images" ON storage.objects;
CREATE POLICY "Public read product-images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Admin upload product-images" ON storage.objects;
CREATE POLICY "Admin upload product-images"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'product-images' AND public.is_admin());

DROP POLICY IF EXISTS "Admin update product-images" ON storage.objects;
CREATE POLICY "Admin update product-images"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'product-images' AND public.is_admin());

DROP POLICY IF EXISTS "Admin delete product-images" ON storage.objects;
CREATE POLICY "Admin delete product-images"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'product-images' AND public.is_admin());
