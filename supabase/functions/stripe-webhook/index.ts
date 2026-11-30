import Stripe from 'npm:stripe@17.7.0';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';

function extractPaymentIntentId(session: Stripe.Checkout.Session): string | null {
  if (typeof session.payment_intent === 'string') {
    return session.payment_intent;
  }
  return session.payment_intent?.id ?? null;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY')?.trim();
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')?.trim();
  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
  const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();

  if (!stripeSecretKey || !webhookSecret || !supabaseUrl || !supabaseServiceRoleKey) {
    return new Response('Webhook server configuration is incomplete.', { status: 500 });
  }

  const signature = req.headers.get('stripe-signature');
  if (!signature) {
    return new Response('Missing Stripe-Signature header.', { status: 400 });
  }

  const stripe = new Stripe(stripeSecretKey, {
    httpClient: Stripe.createFetchHttpClient(),
  });
  const cryptoProvider = Stripe.createSubtleCryptoProvider();

  let event: Stripe.Event;
  try {
    const rawBody = await req.text();
    event = await stripe.webhooks.constructEventAsync(
      rawBody,
      signature,
      webhookSecret,
      undefined,
      cryptoProvider
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid webhook signature.';
    return new Response(`Webhook verification failed: ${message}`, { status: 400 });
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.order_id ?? session.client_reference_id ?? null;

      if (!orderId) {
        return new Response('Missing order_id in Stripe session metadata.', { status: 400 });
      }

      const isPaidImmediately = session.payment_status === 'paid';
      const targetStatus = isPaidImmediately ? 'paid_ready_to_ship' : 'pending_ach_clearance';
      const targetPaymentStatus = isPaidImmediately ? 'paid' : 'unpaid';

      const { error } = await supabaseAdmin.rpc('finalize_stripe_order_payment', {
        p_order_id: orderId,
        p_stripe_session_id: session.id,
        p_stripe_payment_intent_id: extractPaymentIntentId(session),
        p_target_status: targetStatus,
        p_target_payment_status: targetPaymentStatus,
      });

      if (error) {
        return new Response(`Failed to update order status: ${error.message}`, { status: 500 });
      }

      return new Response(
        JSON.stringify({ received: true, order_id: orderId, status: targetStatus }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    case 'checkout.session.async_payment_succeeded': {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.order_id ?? session.client_reference_id ?? null;

      if (!orderId) {
        return new Response('Missing order_id in Stripe session metadata.', { status: 400 });
      }

      const { error } = await supabaseAdmin.rpc('finalize_stripe_order_payment', {
        p_order_id: orderId,
        p_stripe_session_id: session.id,
        p_stripe_payment_intent_id: extractPaymentIntentId(session),
        p_target_status: 'paid_ready_to_ship',
        p_target_payment_status: 'paid',
      });

      if (error) {
        return new Response(`Failed to finalize ACH order: ${error.message}`, { status: 500 });
      }

      return new Response(
        JSON.stringify({ received: true, order_id: orderId, status: 'paid_ready_to_ship' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    case 'checkout.session.async_payment_failed':
    case 'checkout.session.expired': {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.order_id ?? session.client_reference_id ?? null;

      const { error } = await supabaseAdmin.rpc('release_order_inventory', {
        p_order_id: orderId,
        p_stripe_session_id: session.id,
        p_target_status: 'payment_failed',
      });

      if (error) {
        return new Response(`Failed to release reserved inventory: ${error.message}`, {
          status: 500,
        });
      }

      return new Response(
        JSON.stringify({ received: true, order_id: orderId, status: 'payment_failed' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    case 'payout.paid': {
      const payout = event.data.object as Stripe.Payout;
      const arrivalIso = new Date(payout.arrival_date * 1000).toISOString();

      const { error } = await supabaseAdmin.from('stripe_payouts').upsert(
        {
          stripe_payout_id: payout.id,
          amount_cents: payout.amount,
          currency: payout.currency,
          status: payout.status,
          arrival_date: arrivalIso,
          method: payout.method ?? null,
          payout_type: payout.type ?? null,
          description: payout.description ?? null,
        },
        { onConflict: 'stripe_payout_id' }
      );

      if (error) {
        return new Response(`Failed to record Stripe payout: ${error.message}`, { status: 500 });
      }

      return new Response(
        JSON.stringify({ received: true, stripe_payout_id: payout.id }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    default:
      return new Response(JSON.stringify({ received: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
  }
});
