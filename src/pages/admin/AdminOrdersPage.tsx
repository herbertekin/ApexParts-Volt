import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';
import { dataService } from '@/src/lib/dataService';
import { formatUsd } from '@/src/lib/utils';
import type { OrderStatus, OrderWithItems, TrackingCarrier } from '@/src/types/database';

interface DraftFulfillment {
  status: OrderStatus;
  tracking_carrier: TrackingCarrier;
  tracking_number: string;
}

export function AdminOrdersPage(): React.ReactElement {
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, DraftFulfillment>>({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);

  const loadOrders = async (): Promise<void> => {
    setLoading(true);
    try {
      const list = await dataService.fetchOrdersWithItems();
      setOrders(list);
      const nextDrafts: Record<string, DraftFulfillment> = {};
      for (const o of list) {
        nextDrafts[o.id] = {
          status: o.status,
          tracking_carrier: o.tracking_carrier ?? 'UPS',
          tracking_number: o.tracking_number ?? '',
        };
      }
      setDrafts(nextDrafts);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOrders();
  }, []);

  const handleSaveFulfillment = async (orderId: string): Promise<void> => {
    const draft = drafts[orderId];
    if (!draft) return;
    setSavingOrderId(orderId);
    try {
      await dataService.updateOrderFulfillment(orderId, {
        status: draft.status,
        tracking_carrier: draft.tracking_carrier,
        tracking_number: draft.tracking_number.trim() || null,
      });
      await loadOrders();
      toast.success('Order fulfillment updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update order.');
    } finally {
      setSavingOrderId(null);
    }
  };

  const handleIssueCoreRefund = async (order: OrderWithItems): Promise<void> => {
    setSavingOrderId(order.id);
    try {
      await dataService.updateOrderFulfillment(order.id, {
        core_return_status: 'refunded',
      });
      await loadOrders();
      toast.success(
        `Core deposit (${formatUsd(order.core_total_usd)}) refunded for ${order.order_number}`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to issue core refund.');
    } finally {
      setSavingOrderId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Order Fulfillment &amp; Core Return Management
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Verify US shipping addresses, hazmat packing flags, attach USPS/UPS/FedEx tracking, and refund returned cores.
        </p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order &amp; Date</TableHead>
              <TableHead>US Shipping Destination</TableHead>
              <TableHead>Items &amp; Flags</TableHead>
              <TableHead>Carrier &amp; Tracking</TableHead>
              <TableHead>Core Return</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Save</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-xs text-slate-500">
                  Loading orders...
                </TableCell>
              </TableRow>
            ) : (
              orders.map((order) => {
                const draft = drafts[order.id] ?? {
                  status: order.status,
                  tracking_carrier: order.tracking_carrier ?? 'UPS',
                  tracking_number: order.tracking_number ?? '',
                };
                const hasHazmat = order.items.some((item) => item.product?.is_hazmat);

                return (
                  <TableRow key={order.id}>
                    <TableCell>
                      <div className="font-mono text-xs font-bold text-slate-900">
                        {order.order_number}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(order.created_at).toLocaleDateString('en-US')}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="text-xs font-medium text-slate-900">{order.customer_name}</div>
                      <div className="text-[11px] text-slate-600">
                        {order.shipping_address.street}
                      </div>
                      <div className="text-[11px] text-slate-600 font-mono">
                        {order.shipping_address.city}, {order.shipping_address.state}{' '}
                        {order.shipping_address.zip}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="text-xs text-slate-700">
                        {order.items.length} line item(s)
                      </div>
                      {hasHazmat && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                          <AlertTriangle className="h-3 w-3 text-amber-600" />
                          <span>Hazmat Ground Pack</span>
                        </div>
                      )}
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-col gap-1.5 min-w-[200px]">
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label="Fulfillment status"
                            value={draft.status}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [order.id]: {
                                  ...draft,
                                  status: e.target.value as OrderStatus,
                                },
                              }))
                            }
                            className="h-8 rounded border border-slate-300 bg-white px-2 text-xs font-medium"
                          >
                            <option value="pending">Pending</option>
                            <option value="pending_ach_clearance">Pending ACH Clearance</option>
                            <option value="paid_ready_to_ship">Paid · Ready to Ship</option>
                            <option value="payment_failed">Payment Failed</option>
                            <option value="processing">Processing</option>
                            <option value="shipped">Shipped</option>
                            <option value="delivered">Delivered</option>
                          </select>

                          <select
                            aria-label="Tracking carrier"
                            value={draft.tracking_carrier}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [order.id]: {
                                  ...draft,
                                  tracking_carrier: e.target.value as TrackingCarrier,
                                },
                              }))
                            }
                            className="h-8 rounded border border-slate-300 bg-white px-2 text-xs font-mono"
                          >
                            <option value="UPS">UPS</option>
                            <option value="FedEx">FedEx</option>
                            <option value="USPS">USPS</option>
                          </select>
                        </div>

                        <Input
                          value={draft.tracking_number}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [order.id]: { ...draft, tracking_number: e.target.value },
                            }))
                          }
                          placeholder="Tracking #"
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                    </TableCell>

                    <TableCell>
                      {order.core_return_status === 'awaiting_return' ? (
                        <div className="space-y-1.5">
                          <div className="text-xs font-mono font-semibold text-amber-800">
                            Awaiting ({formatUsd(order.core_total_usd)})
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={savingOrderId === order.id}
                            onClick={() => void handleIssueCoreRefund(order)}
                            className="h-7 px-2 text-[11px]"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>Mark Core Returned &amp; Refund</span>
                          </Button>
                        </div>
                      ) : order.core_return_status === 'refunded' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Refunded ({formatUsd(order.core_total_usd)})</span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">N/A</span>
                      )}
                    </TableCell>

                    <TableCell className="text-right font-mono tabular-nums text-xs font-semibold">
                      {formatUsd(order.total_usd)}
                    </TableCell>

                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingOrderId === order.id}
                        onClick={() => void handleSaveFulfillment(order.id)}
                      >
                        <Truck className="h-3.5 w-3.5" />
                        <span>Update</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
