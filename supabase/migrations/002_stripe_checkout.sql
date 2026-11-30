-- ApexParts & Volt: US Stripe Checkout (Cards, Apple/Google Pay, ACH, BNPL) & Payout Reconciliation
-- Run this after 001_initial_schema.sql in your Supabase SQL Editor.

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_status_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_check CHECK (
    status IN (
      'pending',
      'pending_ach_clearance',
      'paid_ready_to_ship',
      'payment_failed',
      'processing',
      'shipped',
      'delivered'
    )
  );

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS stripe_session_id text UNIQUE,
  ADD COLUMN IF NOT EXISTS stripe_payment_intent_id text,
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid', 'paid', 'failed', 'refunded')),
  ADD COLUMN IF NOT EXISTS inventory_reserved boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS orders_stripe_session_idx
  ON public.orders (stripe_session_id)
  WHERE stripe_session_id IS NOT NULL;

-- Payout reconciliation ledger populated by stripe-webhook (payout.paid)
CREATE TABLE IF NOT EXISTS public.stripe_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_payout_id text NOT NULL UNIQUE,
  amount_cents bigint NOT NULL,
  currency text NOT NULL DEFAULT 'usd',
  status text NOT NULL,
  arrival_date timestamptz NOT NULL,
  method text,
  payout_type text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stripe_payouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin manage stripe_payouts" ON public.stripe_payouts;
CREATE POLICY "Admin manage stripe_payouts" ON public.stripe_payouts
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Atomic order creation & inventory reservation (backward-compatible)
CREATE OR REPLACE FUNCTION public.place_order(
  p_customer_email text,
  p_customer_name text,
  p_shipping_address jsonb,
  p_shipping_carrier text,
  p_shipping_usd numeric,
  p_tax_usd numeric,
  p_items jsonb,
  p_stripe_session_id text DEFAULT NULL,
  p_stripe_payment_intent_id text DEFAULT NULL,
  p_user_id uuid DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_order public.orders;
  v_order public.orders;
  v_item jsonb;
  v_product public.products;
  v_qty integer;
  v_subtotal numeric(10,2) := 0;
  v_core_total numeric(10,2) := 0;
  v_total numeric(10,2) := 0;
  v_has_core boolean := false;
  v_order_number text;
  v_effective_user_id uuid;
BEGIN
  IF p_stripe_session_id IS NOT NULL AND length(trim(p_stripe_session_id)) > 0 THEN
    SELECT * INTO v_existing_order
    FROM public.orders
    WHERE stripe_session_id = trim(p_stripe_session_id)
    LIMIT 1;

    IF FOUND THEN
      RETURN v_existing_order;
    END IF;
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Cart cannot be empty';
  END IF;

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
  v_effective_user_id := COALESCE(p_user_id, auth.uid());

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
    payment_status,
    inventory_reserved,
    stripe_session_id,
    stripe_payment_intent_id,
    tracking_carrier,
    core_return_status
  )
  VALUES (
    v_order_number,
    v_effective_user_id,
    p_customer_email,
    p_customer_name,
    p_shipping_address,
    v_subtotal,
    v_core_total,
    COALESCE(p_tax_usd, 0),
    COALESCE(p_shipping_usd, 0),
    v_total,
    'pending',
    'unpaid',
    true,
    NULLIF(trim(COALESCE(p_stripe_session_id, '')), ''),
    NULLIF(trim(COALESCE(p_stripe_payment_intent_id, '')), ''),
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

-- Finalize payment status (paid_ready_to_ship vs pending_ach_clearance) idempotently
CREATE OR REPLACE FUNCTION public.finalize_stripe_order_payment(
  p_order_id uuid,
  p_stripe_session_id text,
  p_stripe_payment_intent_id text,
  p_target_status text,
  p_target_payment_status text
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_item record;
  v_product public.products;
BEGIN
  IF p_target_status NOT IN ('paid_ready_to_ship', 'pending_ach_clearance') THEN
    RAISE EXCEPTION 'Invalid target order status: %', p_target_status;
  END IF;

  IF p_target_payment_status NOT IN ('paid', 'unpaid') THEN
    RAISE EXCEPTION 'Invalid target payment status: %', p_target_payment_status;
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
     OR (p_stripe_session_id IS NOT NULL AND stripe_session_id = trim(p_stripe_session_id))
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found for Stripe session %', p_order_id, p_stripe_session_id;
  END IF;

  -- Never downgrade a fulfilled/paid order back to pending_ach_clearance on out-of-order events
  IF v_order.status IN ('paid_ready_to_ship', 'processing', 'shipped', 'delivered')
     AND p_target_status = 'pending_ach_clearance' THEN
    RETURN v_order;
  END IF;

  -- If inventory had been previously released, re-reserve atomically
  IF NOT v_order.inventory_reserved THEN
    FOR v_item IN
      SELECT product_id, quantity FROM public.order_items WHERE order_id = v_order.id
    LOOP
      SELECT * INTO v_product FROM public.products WHERE id = v_item.product_id FOR UPDATE;
      IF NOT FOUND OR v_product.stock_qty < v_item.quantity THEN
        RAISE EXCEPTION 'Unable to re-reserve stock for product %', v_item.product_id;
      END IF;
      UPDATE public.products
      SET stock_qty = stock_qty - v_item.quantity
      WHERE id = v_item.product_id;
    END LOOP;
  END IF;

  UPDATE public.orders
  SET
    status = p_target_status,
    payment_status = p_target_payment_status,
    inventory_reserved = true,
    stripe_session_id = COALESCE(NULLIF(trim(COALESCE(p_stripe_session_id, '')), ''), stripe_session_id),
    stripe_payment_intent_id = COALESCE(NULLIF(trim(COALESCE(p_stripe_payment_intent_id, '')), ''), stripe_payment_intent_id)
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  RETURN v_order;
END;
$$;

-- Idempotently release reserved inventory on failed/expired Stripe payments
CREATE OR REPLACE FUNCTION public.release_order_inventory(
  p_order_id uuid,
  p_stripe_session_id text DEFAULT NULL,
  p_target_status text DEFAULT 'payment_failed'
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_item record;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE (p_order_id IS NOT NULL AND id = p_order_id)
     OR (p_stripe_session_id IS NOT NULL AND stripe_session_id = trim(p_stripe_session_id))
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.status IN ('paid_ready_to_ship', 'processing', 'shipped', 'delivered') THEN
    RETURN v_order;
  END IF;

  IF v_order.inventory_reserved THEN
    FOR v_item IN
      SELECT product_id, quantity FROM public.order_items WHERE order_id = v_order.id
    LOOP
      UPDATE public.products
      SET stock_qty = stock_qty + v_item.quantity
      WHERE id = v_item.product_id;
    END LOOP;
  END IF;

  UPDATE public.orders
  SET
    status = CASE WHEN p_target_status = 'payment_failed' THEN 'payment_failed' ELSE v_order.status END,
    payment_status = 'failed',
    inventory_reserved = false
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  RETURN v_order;
END;
$$;

-- Hydrated lookup helper for checkout success page (?stripe_session_id=...)
CREATE OR REPLACE FUNCTION public.lookup_order_by_stripe_session(
  p_stripe_session_id text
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
  WHERE stripe_session_id = trim(p_stripe_session_id)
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
