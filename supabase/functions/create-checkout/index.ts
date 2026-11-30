import Stripe from 'npm:stripe@17.7.0';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type TrackingCarrier = 'USPS' | 'UPS' | 'FedEx';

interface CheckoutItemInput {
  product_id: string;
  quantity: number;
}

interface ShippingAddressInput {
  street: string;
  city: string;
  state: string;
  zip: string;
}

interface CreateCheckoutBody {
  customer_name: string;
  customer_email: string;
  shipping_address: ShippingAddressInput;
  shipping_carrier: TrackingCarrier;
  items: CheckoutItemInput[];
}

interface ProductRow {
  id: string;
  title: string;
  sku: string;
  price_usd: number | string;
  core_charge_usd: number | string;
  stock_qty: number;
  weight_lbs: number | string;
  is_hazmat: boolean;
}

interface CreatedOrderRow {
  id: string;
  order_number: string;
}

const CARRIER_BASE_RATES: Record<TrackingCarrier, { baseRate: number; hazmatAllowed: boolean }> = {
  UPS: { baseRate: 14.95, hazmatAllowed: true },
  FedEx: { baseRate: 16.5, hazmatAllowed: true },
  USPS: { baseRate: 11.95, hazmatAllowed: false },
};

const US_STATE_TAX_RATES: Record<string, number> = {
  AL: 0.04, AK: 0.0, AZ: 0.056, AR: 0.065, CA: 0.0725, CO: 0.029, CT: 0.0635,
  DE: 0.0, FL: 0.06, GA: 0.04, HI: 0.04, ID: 0.06, IL: 0.0625, IN: 0.07,
  IA: 0.06, KS: 0.065, KY: 0.06, LA: 0.0445, ME: 0.055, MD: 0.06, MA: 0.0625,
  MI: 0.06, MN: 0.06875, MS: 0.07, MO: 0.04225, MT: 0.0, NE: 0.055, NV: 0.0685,
  NH: 0.0, NJ: 0.06625, NM: 0.05125, NY: 0.04, NC: 0.0475, ND: 0.05, OH: 0.0575,
  OK: 0.045, OR: 0.0, PA: 0.06, RI: 0.07, SC: 0.06, SD: 0.042, TN: 0.07,
  TX: 0.0625, UT: 0.061, VT: 0.06, VA: 0.053, WA: 0.065, WV: 0.06, WI: 0.05,
  WY: 0.04,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function resolveBaseOrigin(req: Request): string {
  const configuredOrigin = Deno.env.get('APP_URL')?.trim();
  if (configuredOrigin && configuredOrigin.startsWith('https://')) {
    return configuredOrigin.replace(/\/+$/, '');
  }
  const reqOrigin = req.headers.get('origin')?.trim();
  if (reqOrigin && (reqOrigin.startsWith('https://') || reqOrigin.startsWith('http://localhost:'))) {
    return reqOrigin.replace(/\/+$/, '');
  }
  throw new Error('APP_URL environment variable is not configured.');
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY')?.trim();
    const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();

    if (!stripeSecretKey || !supabaseUrl || !supabaseServiceRoleKey) {
      return jsonResponse({ error: 'Server payment configuration is incomplete.' }, 500);
    }

    const stripe = new Stripe(stripeSecretKey, {
      httpClient: Stripe.createFetchHttpClient(),
    });

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let authenticatedUserId: string | null = null;
    const authHeader = req.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const jwt = authHeader.slice('Bearer '.length).trim();
      if (jwt) {
        const { data: userData } = await supabaseAdmin.auth.getUser(jwt);
        authenticatedUserId = userData.user?.id ?? null;
      }
    }

    const body = (await req.json()) as Partial<CreateCheckoutBody>;
    const customerName = String(body.customer_name ?? '').trim();
    const customerEmail = String(body.customer_email ?? '').trim().toLowerCase();
    const address = body.shipping_address;
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (customerName.length < 2 || !customerEmail.includes('@')) {
      return jsonResponse({ error: 'Valid customer name and email are required.' }, 400);
    }

    if (
      !address ||
      String(address.street ?? '').trim().length < 4 ||
      String(address.city ?? '').trim().length < 2 ||
      !(String(address.state ?? '').toUpperCase() in US_STATE_TAX_RATES) ||
      !/^\d{5}(-\d{4})?$/.test(String(address.zip ?? '').trim())
    ) {
      return jsonResponse({ error: 'Valid US shipping address is required.' }, 400);
    }

    if (rawItems.length === 0 || rawItems.length > 50) {
      return jsonResponse({ error: 'Cart must contain between 1 and 50 line items.' }, 400);
    }

    const quantityByProductId = new Map<string, number>();
    for (const item of rawItems) {
      const productId = String(item?.product_id ?? '').trim();
      const qty = Number(item?.quantity);
      if (!productId || !Number.isInteger(qty) || qty < 1 || qty > 100) {
        return jsonResponse({ error: 'Invalid cart item or quantity.' }, 400);
      }
      quantityByProductId.set(productId, (quantityByProductId.get(productId) ?? 0) + qty);
    }

    const productIds = Array.from(quantityByProductId.keys());
    const { data: productRows, error: prodError } = await supabaseAdmin
      .from('products')
      .select('id, title, sku, price_usd, core_charge_usd, stock_qty, weight_lbs, is_hazmat')
      .in('id', productIds);

    if (prodError) {
      return jsonResponse({ error: prodError.message }, 500);
    }

    const productMap = new Map<string, ProductRow>(
      ((productRows ?? []) as ProductRow[]).map((p) => [p.id, p])
    );

    let subtotalUsd = 0;
    let totalCoreUsd = 0;
    let totalWeightLbs = 0;
    let hasHazmat = false;
    const normalizedItems: CheckoutItemInput[] = [];
    const partLineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
    const coreLineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];

    for (const [productId, qty] of quantityByProductId.entries()) {
      const product = productMap.get(productId);
      if (!product) {
        return jsonResponse({ error: `Product ${productId} was not found.` }, 404);
      }
      if (product.stock_qty < qty) {
        return jsonResponse(
          {
            error: `Insufficient stock for SKU ${product.sku} (available: ${product.stock_qty}, requested: ${qty}).`,
          },
          409
        );
      }

      const unitPrice = Number(product.price_usd);
      const unitCore = Number(product.core_charge_usd);
      const unitWeight = Number(product.weight_lbs);

      subtotalUsd += unitPrice * qty;
      totalCoreUsd += unitCore * qty;
      totalWeightLbs += unitWeight * qty;
      if (product.is_hazmat) {
        hasHazmat = true;
      }

      normalizedItems.push({ product_id: product.id, quantity: qty });

      partLineItems.push({
        quantity: qty,
        price_data: {
          currency: 'usd',
          unit_amount: Math.round(unitPrice * 100),
          product_data: {
            name: product.title,
            description: `SKU: ${product.sku}`,
          },
        },
      });

      if (unitCore > 0) {
        coreLineItems.push({
          quantity: qty,
          price_data: {
            currency: 'usd',
            unit_amount: Math.round(unitCore * 100),
            product_data: {
              name: `Refundable Core Deposit (${product.sku})`,
              description: 'Refunded upon verified return of rebuildable old core.',
            },
          },
        });
      }
    }

    const requestedCarrier = body.shipping_carrier ?? 'UPS';
    const carrier: TrackingCarrier =
      requestedCarrier === 'USPS' || requestedCarrier === 'UPS' || requestedCarrier === 'FedEx'
        ? requestedCarrier
        : 'UPS';

    const effectiveCarrier: TrackingCarrier =
      hasHazmat && !CARRIER_BASE_RATES[carrier].hazmatAllowed ? 'UPS' : carrier;

    const rateConfig = CARRIER_BASE_RATES[effectiveCarrier];
    const weightSurcharge = totalWeightLbs > 25 ? (totalWeightLbs - 25) * 0.45 : 0;
    const hazmatFee = hasHazmat ? 6.5 : 0;
    const shippingUsd = Number((rateConfig.baseRate + weightSurcharge + hazmatFee).toFixed(2));

    const stateCode = address.state.trim().toUpperCase();
    const taxRate = US_STATE_TAX_RATES[stateCode] ?? 0;
    const taxUsd = Number((subtotalUsd * taxRate).toFixed(2));
    const coreDepositCents = Math.round(totalCoreUsd * 100);

    const cleanAddress: ShippingAddressInput = {
      street: address.street.trim(),
      city: address.city.trim(),
      state: stateCode,
      zip: address.zip.trim(),
    };

    // 1. Reserve stock and create pending order row before redirecting to Stripe
    const { data: orderData, error: placeOrderError } = await supabaseAdmin.rpc('place_order', {
      p_customer_email: customerEmail,
      p_customer_name: customerName,
      p_shipping_address: cleanAddress,
      p_shipping_carrier: effectiveCarrier,
      p_shipping_usd: shippingUsd,
      p_tax_usd: taxUsd,
      p_items: normalizedItems,
      p_user_id: authenticatedUserId,
    });

    if (placeOrderError || !orderData) {
      return jsonResponse(
        { error: placeOrderError?.message ?? 'Unable to reserve inventory for order.' },
        409
      );
    }

    const createdOrder = orderData as CreatedOrderRow;
    const origin = resolveBaseOrigin(req);

    // Build separate line items: auto parts, core deposits, US state tax, and carrier shipping
    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
      ...partLineItems,
      ...coreLineItems,
    ];

    if (taxUsd > 0) {
      lineItems.push({
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: Math.round(taxUsd * 100),
          product_data: {
            name: `US State Sales Tax (${stateCode})`,
          },
        },
      });
    }

    if (shippingUsd > 0) {
      lineItems.push({
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: Math.round(shippingUsd * 100),
          product_data: {
            name: `${effectiveCarrier} Commercial Shipping${hasHazmat ? ' (DOT Ground Hazmat)' : ''}`,
          },
        },
      });
    }

    const sharedOrderMetadata: Record<string, string> = {
      order_id: createdOrder.id,
      order_number: createdOrder.order_number,
      core_deposit_cents: String(coreDepositCents),
      customer_email: customerEmail.slice(0, 500),
      shipping_carrier: effectiveCarrier,
    };

    try {
      // Omit payment_method_types to use Stripe Dashboard automatic/dynamic payment methods
      // (US Cards, Apple Pay, Google Pay, us_bank_account ACH, Klarna, Affirm)
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        currency: 'usd',
        customer_email: customerEmail,
        client_reference_id: createdOrder.id,
        line_items: lineItems,
        success_url: `${origin}/checkout?stripe_session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/checkout?canceled=1&order_id=${encodeURIComponent(createdOrder.id)}`,
        metadata: sharedOrderMetadata,
        payment_intent_data: {
          metadata: sharedOrderMetadata,
        },
      });

      await supabaseAdmin
        .from('orders')
        .update({ stripe_session_id: session.id })
        .eq('id', createdOrder.id);

      return jsonResponse({
        sessionId: session.id,
        url: session.url,
        orderId: createdOrder.id,
        orderNumber: createdOrder.order_number,
      });
    } catch (stripeErr) {
      // Release reserved stock if Stripe Checkout Session creation fails
      await supabaseAdmin.rpc('release_order_inventory', {
        p_order_id: createdOrder.id,
        p_target_status: 'payment_failed',
      });
      throw stripeErr;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to create checkout session.';
    return jsonResponse({ error: message }, 500);
  }
});
