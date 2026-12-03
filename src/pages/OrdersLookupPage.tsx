import React, { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { CheckCircle2, MapPin, PackageSearch, RefreshCw, Truck } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { Separator } from '@/src/components/ui/separator';
import { dataService } from '@/src/lib/dataService';
import { formatUsd } from '@/src/lib/utils';
import type { OrderWithItems } from '@/src/types/database';

const SAMPLE_LOOKUPS = [
  { orderNumber: 'APV-261124-A8F21C', email: 'm.henderson@fleetworks-oh.com', label: 'Shipped Core Order' },
  { orderNumber: 'APV-261126-B4C910', email: 'elena.rodriguez@desertmotorsport.us', label: 'Hazmat Battery Order' },
];

interface TrackOrderLocationState {
  confirmedOrder?: OrderWithItems;
}

export function OrdersLookupPage(): React.ReactElement {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const locationState = (location.state as TrackOrderLocationState | null) ?? null;

  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState<OrderWithItems | null>(null);
  const [confirmedRef, setConfirmedRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recentSavedOrders, setRecentSavedOrders] = useState<OrderWithItems[]>([]);

  useEffect(() => {
    setRecentSavedOrders(dataService.getSavedCompletedOrders());

    const refParam = searchParams.get('ref')?.trim();
    const isConfirmed = searchParams.get('confirmed') === '1';
    const stateOrder = locationState?.confirmedOrder ?? null;

    if (stateOrder) {
      setOrder(stateOrder);
      setOrderNumber(stateOrder.order_number);
      setEmail(stateOrder.customer_email);
      if (isConfirmed) {
        setConfirmedRef(stateOrder.order_number);
      }
      return;
    }

    if (refParam) {
      const saved = dataService.getSavedOrderByReference(refParam);
      if (saved) {
        setOrder(saved);
        setOrderNumber(saved.order_number);
        setEmail(saved.customer_email);
        if (isConfirmed) {
          setConfirmedRef(saved.order_number);
        }
      }
    }
  }, [searchParams, locationState]);

  const handleLookup = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    setConfirmedRef(null);
    setOrder(null);
    setLoading(true);
    try {
      const found = await dataService.lookupOrderByNumber(orderNumber, email);
      if (!found) {
        setError('No order matched that Order Number and Email combination.');
      } else {
        setOrder(found);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to look up order.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Order &amp; Core Return Tracking
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Verify carrier tracking numbers, fulfillment status, and refundable core return status.
        </p>
      </div>

      {confirmedRef && order && (
        <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs font-mono font-semibold uppercase tracking-wide text-emerald-700">
              Payment Confirmed
            </p>
            <p className="text-sm font-semibold text-slate-900">
              Thank you, {order.customer_name}. Your order reference number is{' '}
              <span className="font-mono font-bold text-emerald-800">{confirmedRef}</span>.
            </p>
            <p className="text-xs text-slate-700">
              Order confirmation and carrier dispatch details ({order.tracking_carrier ?? 'UPS'}) are saved below for {order.customer_email}.
            </p>
          </div>
        </div>
      )}

      <form
        onSubmit={handleLookup}
        className="rounded-lg border border-slate-200 bg-white p-6 space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="lookup-order">Order Number</Label>
            <Input
              id="lookup-order"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
              placeholder="APV-261124-A8F21C"
              className="font-mono uppercase"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lookup-email">Customer Email</Label>
            <Input
              id="lookup-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              required
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">
              {recentSavedOrders.length > 0 ? 'Recent orders:' : 'Sample orders:'}
            </span>
            {recentSavedOrders.slice(0, 3).map((saved) => (
              <button
                key={saved.order_number}
                type="button"
                onClick={() => {
                  setOrderNumber(saved.order_number);
                  setEmail(saved.customer_email);
                  setOrder(saved);
                  setError(null);
                }}
                className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-mono text-emerald-800 hover:bg-emerald-100 cursor-pointer"
              >
                {saved.order_number}
              </button>
            ))}
            {SAMPLE_LOOKUPS.map((sample) => (
              <button
                key={sample.orderNumber}
                type="button"
                onClick={() => {
                  setOrderNumber(sample.orderNumber);
                  setEmail(sample.email);
                }}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-mono text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {sample.label}
              </button>
            ))}
          </div>

          <Button type="submit" disabled={loading}>
            <PackageSearch className="h-4 w-4" />
            <span>{loading ? 'Searching...' : 'Look Up Order'}</span>
          </Button>
        </div>

        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            {error}
          </div>
        )}
      </form>

      {order && (
        <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-mono text-slate-500">ORDER NUMBER</p>
              <h2 className="font-mono text-xl font-bold text-slate-900">{order.order_number}</h2>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Fulfillment Status</p>
              <p className="text-sm font-semibold uppercase text-slate-900">
                {order.status.replace(/_/g, ' ')}
              </p>
            </div>
          </div>

          <Separator />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-sm">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                <MapPin className="h-4 w-4 text-slate-600" />
                <span>Ship To</span>
              </div>
              <p className="text-slate-800 font-medium">{order.customer_name}</p>
              <p className="text-xs text-slate-600">{order.shipping_address.street}</p>
              <p className="text-xs text-slate-600 font-mono">
                {order.shipping_address.city}, {order.shipping_address.state}{' '}
                {order.shipping_address.zip}
              </p>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                <Truck className="h-4 w-4 text-slate-600" />
                <span>Carrier &amp; Tracking</span>
              </div>
              <p className="text-slate-600">
                Carrier: <span className="font-mono font-medium">{order.tracking_carrier ?? 'Pending'}</span>
              </p>
              <p className="text-slate-600">
                Tracking #:{' '}
                <span className="font-mono font-medium">
                  {order.tracking_number ?? 'Awaiting label dispatch'}
                </span>
              </p>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                <RefreshCw className="h-4 w-4 text-amber-600" />
                <span>Core Deposit Status</span>
              </div>
              <p className="font-mono text-sm text-slate-800">{order.core_return_status}</p>
              {order.core_total_usd > 0 && (
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  Deposit Amount: {formatUsd(order.core_total_usd)}
                </p>
              )}
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-500">Items Ordered</p>
            {order.items.map((item) => (
              <div key={item.id} className="flex justify-between text-sm">
                <span className="text-slate-800">
                  {item.product?.title ?? item.product_id} × {item.quantity}
                </span>
                <span className="font-mono tabular-nums font-medium">
                  {formatUsd(item.unit_price_usd * item.quantity)}
                </span>
              </div>
            ))}
            <Separator className="my-2" />
            <div className="flex justify-between text-sm font-bold text-slate-900">
              <span>Total Paid (USD)</span>
              <span className="font-mono tabular-nums">{formatUsd(order.total_usd)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
