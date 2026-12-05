import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CreditCard, Info, Lock, RefreshCw, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { Separator } from '@/src/components/ui/separator';
import { useStore } from '@/src/context/StoreContext';
import { dataService } from '@/src/lib/dataService';
import { US_STATES } from '@/src/lib/seedData';
import { formatUsd } from '@/src/lib/utils';
import type { OrderWithItems, TrackingCarrier } from '@/src/types/database';

const PAYSTACK_PUBLIC_KEY =
  (import.meta.env.VITE_PAYSTACK_PUBLIC_KEY as string | undefined)?.trim() ||
  'pk_test_REPLACE_WITH_MY_PUBLIC_KEY';

const PAYSTACK_MODAL_EMAIL = 'orders@apexpartsvolt.com';

const CheckoutSchema = z.object({
  customer_name: z.string().min(2, 'Full name is required'),
  customer_email: z.string().email('Valid email address is required'),
  street: z.string().min(4, 'Street address is required'),
  city: z.string().min(2, 'City is required'),
  state: z.string().length(2, 'Select a valid 2-letter US state'),
  zip: z.string().regex(/^\d{5}(-\d{4})?$/, 'Enter a valid US 5-digit ZIP code'),
});

const CARRIER_RATES: Array<{
  carrier: TrackingCarrier;
  label: string;
  eta: string;
  baseRate: number;
  hazmatAllowed: boolean;
}> = [
  { carrier: 'UPS', label: 'UPS Ground Commercial', eta: '2–4 business days', baseRate: 14.95, hazmatAllowed: true },
  { carrier: 'FedEx', label: 'FedEx Ground / Home Delivery', eta: '2–4 business days', baseRate: 16.5, hazmatAllowed: true },
  { carrier: 'USPS', label: 'USPS Priority Mail', eta: '2–3 business days (Air Restricted)', baseRate: 11.95, hazmatAllowed: false },
];

export function CheckoutPage(): React.ReactElement {
  const {
    cartItems,
    subtotalUsd,
    coreTotalUsd,
    hasHazmatItems,
    totalWeightLbs,
    clearCart,
    refreshCatalog,
  } = useStore();

  const navigate = useNavigate();
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [stateCode, setStateCode] = useState('OH');
  const [zip, setZip] = useState('');
  const [carrier, setCarrier] = useState<TrackingCarrier>('UPS');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [closedNotice, setClosedNotice] = useState<string | null>(null);

  const effectiveCarrier: TrackingCarrier =
    hasHazmatItems && carrier === 'USPS' ? 'UPS' : carrier;

  const selectedState = useMemo(
    () => US_STATES.find((s) => s.code === stateCode) ?? US_STATES[0],
    [stateCode]
  );

  const shippingUsd = useMemo(() => {
    const rateObj = CARRIER_RATES.find((r) => r.carrier === effectiveCarrier) ?? CARRIER_RATES[0];
    const weightSurcharge = totalWeightLbs > 25 ? (totalWeightLbs - 25) * 0.45 : 0;
    const hazmatFee = hasHazmatItems ? 6.5 : 0;
    return Number((rateObj.baseRate + weightSurcharge + hazmatFee).toFixed(2));
  }, [effectiveCarrier, totalWeightLbs, hasHazmatItems]);

  const taxUsd = useMemo(
    () => Number((subtotalUsd * selectedState.taxRate).toFixed(2)),
    [subtotalUsd, selectedState.taxRate]
  );

  const grandTotalUsd = Number((subtotalUsd + coreTotalUsd + taxUsd + shippingUsd).toFixed(2));

  const handleSubmitOrder = (e: React.FormEvent): void => {
    e.preventDefault();
    setFormError(null);
    setClosedNotice(null);

    if (cartItems.length === 0) {
      setFormError('Your cart is empty.');
      return;
    }

    const parsed = CheckoutSchema.safeParse({
      customer_name: customerName.trim(),
      customer_email: customerEmail.trim(),
      street: street.trim(),
      city: city.trim(),
      state: stateCode,
      zip: zip.trim(),
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please fill out all required shipping fields.');
      return;
    }

    if (!window.PaystackPop) {
      const msg = 'Paystack payment script is still loading. Please try again in a moment.';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    setSubmitting(true);
    const orderRef = `APV-${Date.now()}`;
    const shippingAddress = {
      street: parsed.data.street,
      city: parsed.data.city,
      state: parsed.data.state,
      zip: parsed.data.zip,
    };

    try {
      const handler = window.PaystackPop.setup({
        key: PAYSTACK_PUBLIC_KEY,
        email: PAYSTACK_MODAL_EMAIL,
        amount: Math.round(grandTotalUsd * 100),
        currency: 'USD',
        channels: ['card'],
        ref: orderRef,
        metadata: {
          customer_name: parsed.data.customer_name,
          customer_email: parsed.data.customer_email,
          shipping_address: shippingAddress,
          shipping_carrier: effectiveCarrier,
          items: cartItems.map((item) => ({
            product_id: item.product.id,
            sku: item.product.sku,
            title: item.product.title,
            quantity: item.quantity,
            unit_price_usd: item.product.price_usd,
          })),
          custom_fields: [
            {
              display_name: 'Customer / Shop Name',
              variable_name: 'customer_name',
              value: parsed.data.customer_name,
            },
            {
              display_name: 'Customer Email',
              variable_name: 'customer_email',
              value: parsed.data.customer_email,
            },
            {
              display_name: 'Shipping Address',
              variable_name: 'shipping_address',
              value: `${shippingAddress.street}, ${shippingAddress.city}, ${shippingAddress.state} ${shippingAddress.zip}`,
            },
            {
              display_name: 'US Carrier',
              variable_name: 'shipping_carrier',
              value: effectiveCarrier,
            },
            {
              display_name: 'Cart Items',
              variable_name: 'cart_items',
              value: cartItems.map((item) => `${item.product.sku} x${item.quantity}`).join(', '),
            },
          ],
        },
        callback: (response) => {
          const finalRef = response.reference || orderRef;
          const completedOrder: OrderWithItems = {
            id:
              typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                ? crypto.randomUUID()
                : finalRef,
            order_number: finalRef,
            user_id: null,
            customer_email: parsed.data.customer_email,
            customer_name: parsed.data.customer_name,
            shipping_address: shippingAddress,
            subtotal_usd: Number(subtotalUsd.toFixed(2)),
            core_total_usd: Number(coreTotalUsd.toFixed(2)),
            tax_usd: Number(taxUsd.toFixed(2)),
            shipping_usd: Number(shippingUsd.toFixed(2)),
            total_usd: Number(grandTotalUsd.toFixed(2)),
            status: 'paid_ready_to_ship',
            payment_status: 'paid',
            tracking_carrier: effectiveCarrier,
            tracking_number: null,
            core_return_status: coreTotalUsd > 0 ? 'awaiting_return' : 'not_applicable',
            created_at: new Date().toISOString(),
            items: cartItems.map((item, idx) => ({
              id: `${finalRef}-${idx}`,
              order_id: finalRef,
              product_id: item.product.id,
              quantity: item.quantity,
              unit_price_usd: item.product.price_usd,
              unit_core_charge_usd: item.product.core_charge_usd,
              product: item.product,
            })),
          };

          dataService.saveCompletedOrderSnapshot(completedOrder);
          clearCart();
          void refreshCatalog();
          setSubmitting(false);
          toast.success(`Payment confirmed! Reference: ${finalRef}`);
          navigate(`/track-order?ref=${encodeURIComponent(finalRef)}&confirmed=1`, {
            state: { confirmedOrder: completedOrder },
          });
        },
        onClose: () => {
          setSubmitting(false);
          setClosedNotice('Payment window closed. Your card was not charged.');
          toast.info('Payment window closed. Your card was not charged.');
        },
      });

      handler.openIframe();
    } catch (err) {
      setSubmitting(false);
      const msg = err instanceof Error ? err.message : 'Unable to launch Paystack payment modal.';
      setFormError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          US Commercial Checkout
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Atomic inventory reservation, US state sales tax calculation, and carrier compliance check.
        </p>
      </div>

      {cartItems.length === 0 ? (
        <div className="mt-8 rounded-lg border border-slate-200 bg-white p-12 text-center">
          <p className="text-base font-semibold text-slate-900">Your cart is empty</p>
          <p className="mt-1 text-sm text-slate-500">Add automotive parts or electronics before checking out.</p>
          <Button asChild className="mt-4">
            <Link to="/catalog">Browse Parts Catalog</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmitOrder} className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* Left Form Column */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                1. Customer &amp; US Shipping Address
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="customer_name">Full Name / Shop Name</Label>
                  <Input
                    id="customer_name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Jordan Vance"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="customer_email">Email for Invoice &amp; Tracking</Label>
                  <Input
                    id="customer_email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="jordan@precisionauto.us"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="street">US Street Address</Label>
                <Input
                  id="street"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder="1420 Commerce Center Dr"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
                <div className="space-y-1.5 sm:col-span-3">
                  <Label htmlFor="city">City</Label>
                  <Input
                    id="city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Columbus"
                    required
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="state">US State</Label>
                  <select
                    id="state"
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                    className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    {US_STATES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} — {s.name} ({(s.taxRate * 100).toFixed(2)}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5 sm:col-span-1">
                  <Label htmlFor="zip">ZIP</Label>
                  <Input
                    id="zip"
                    value={zip}
                    onChange={(e) => setZip(e.target.value)}
                    placeholder="43228"
                    className="font-mono"
                    required
                  />
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  2. US Carrier Selection
                </h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  Est. Weight: {totalWeightLbs.toFixed(1)} lbs
                </span>
              </div>

              {hasHazmatItems && (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Hazmat items in cart require DOT Ground-Only service. USPS air-restricted options are disabled.
                  </span>
                </div>
              )}

              <div className="space-y-2.5">
                {CARRIER_RATES.map((option) => {
                  const disabled = hasHazmatItems && !option.hazmatAllowed;
                  const isSelected = effectiveCarrier === option.carrier;
                  return (
                    <label
                      key={option.carrier}
                      className={`flex items-center justify-between rounded-md border p-3.5 transition-colors ${
                        disabled
                          ? 'border-slate-200 bg-slate-100 opacity-50 cursor-not-allowed'
                          : isSelected
                          ? 'border-slate-900 bg-slate-50 cursor-pointer'
                          : 'border-slate-200 bg-white hover:border-slate-300 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="carrier"
                          value={option.carrier}
                          disabled={disabled}
                          checked={isSelected}
                          onChange={() => setCarrier(option.carrier)}
                          className="h-4 w-4 text-slate-900"
                        />
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{option.label}</div>
                          <div className="text-xs text-slate-500">{option.eta}</div>
                        </div>
                      </div>
                      <Truck className="h-4 w-4 text-slate-400" />
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Order Summary */}
          <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6 space-y-5 lg:sticky lg:top-36">
            <h2 className="font-display text-lg font-semibold text-slate-900">Order Summary</h2>

            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {cartItems.map(({ product, quantity }) => (
                <div key={product.id} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 line-clamp-1">{product.title}</p>
                    <p className="text-xs font-mono text-slate-500">
                      {product.sku} × {quantity}
                      {product.core_charge_usd > 0
                        ? ` (+${formatUsd(product.core_charge_usd * quantity)} core)`
                        : ''}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                    {formatUsd(product.price_usd * quantity)}
                  </span>
                </div>
              ))}
            </div>

            <Separator />

            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Parts Subtotal</span>
                <span className="font-mono tabular-nums text-slate-900">{formatUsd(subtotalUsd)}</span>
              </div>

              {coreTotalUsd > 0 && (
                <div className="flex justify-between text-amber-800 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5 text-amber-600" />
                    Refundable Core Deposits
                  </span>
                  <span className="font-mono tabular-nums">{formatUsd(coreTotalUsd)}</span>
                </div>
              )}

              <div className="flex justify-between text-slate-600">
                <span>
                  {selectedState.code} Sales Tax ({(selectedState.taxRate * 100).toFixed(2)}%)
                </span>
                <span className="font-mono tabular-nums text-slate-900">{formatUsd(taxUsd)}</span>
              </div>

              <div className="flex justify-between text-slate-600">
                <span>Shipping ({effectiveCarrier})</span>
                <span className="font-mono tabular-nums text-slate-900">{formatUsd(shippingUsd)}</span>
              </div>

              <Separator className="my-2" />

              <div className="flex justify-between text-lg font-bold text-slate-900">
                <span>Total (USD)</span>
                <span className="font-mono tabular-nums">{formatUsd(grandTotalUsd)}</span>
              </div>
            </div>

            {formError && (
              <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {formError}
              </div>
            )}

            {closedNotice && (
              <div className="flex items-start gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <Info className="h-4 w-4 shrink-0 text-slate-500 mt-0.5" />
                <span>{closedNotice}</span>
              </div>
            )}

            <Button type="submit" size="lg" className="w-full h-12 font-semibold" disabled={submitting}>
              <Lock className="h-4 w-4" />
              <span>
                {submitting ? 'Opening Payment Modal...' : `Place Order · ${formatUsd(grandTotalUsd)}`}
              </span>
            </Button>

            <div className="flex items-center justify-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
              <CreditCard className="h-4 w-4 shrink-0 text-slate-600" />
              <span>Secured by Paystack — Visa, Mastercard &amp; Amex Accepted</span>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
