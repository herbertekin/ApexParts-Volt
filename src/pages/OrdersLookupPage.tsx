import React, { useState } from 'react';
import { PackageSearch, RefreshCw, Truck } from 'lucide-react';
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

export function OrdersLookupPage(): React.ReactElement {
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState<OrderWithItems | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleLookup = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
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
            <span className="text-xs text-slate-500">Sample orders:</span>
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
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
          </div>
        </div>
      )}
    </div>
  );
}
