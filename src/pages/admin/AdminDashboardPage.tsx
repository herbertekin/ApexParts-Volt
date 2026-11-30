import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, DollarSign, Package, RefreshCw } from 'lucide-react';
import { Skeleton } from '@/src/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';
import { useStore } from '@/src/context/StoreContext';
import { dataService } from '@/src/lib/dataService';
import { formatUsd } from '@/src/lib/utils';
import type { OrderWithItems } from '@/src/types/database';

export function AdminDashboardPage(): React.ReactElement {
  const { products, isLoadingCatalog } = useStore();
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);

  useEffect(() => {
    let active = true;
    dataService
      .fetchOrdersWithItems()
      .then((res) => {
        if (active) setOrders(res);
      })
      .finally(() => {
        if (active) setLoadingOrders(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const kpis = useMemo(() => {
    const grossSales = orders.reduce((sum, o) => sum + o.total_usd, 0);
    const awaitingFulfillment = orders.filter(
      (o) =>
        o.status === 'pending' ||
        o.status === 'pending_ach_clearance' ||
        o.status === 'paid_ready_to_ship' ||
        o.status === 'processing'
    ).length;
    const lowStockProducts = products.filter((p) => p.stock_qty <= 5);
    const pendingCoreRefunds = orders.filter(
      (o) => o.core_return_status === 'awaiting_return'
    );
    const pendingCoreAmount = pendingCoreRefunds.reduce((sum, o) => sum + o.core_total_usd, 0);

    return {
      grossSales,
      awaitingFulfillment,
      lowStockProducts,
      pendingCoreCount: pendingCoreRefunds.length,
      pendingCoreAmount,
    };
  }, [orders, products]);

  const loading = isLoadingCatalog || loadingOrders;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Operations Overview
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Live revenue, US order fulfillment queue, low-stock SKUs, and core deposit liability.
        </p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Gross Sales (USD)</span>
            <DollarSign className="h-4 w-4 text-slate-400" />
          </div>
          {loading ? (
            <Skeleton className="h-8 w-28" />
          ) : (
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatUsd(kpis.grossSales)}
            </div>
          )}
          <p className="text-xs text-slate-500">{orders.length} total recorded orders</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Orders Awaiting Fulfillment</span>
            <Package className="h-4 w-4 text-slate-400" />
          </div>
          {loading ? (
            <Skeleton className="h-8 w-16" />
          ) : (
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {kpis.awaitingFulfillment}
            </div>
          )}
          <Link
            to="/operator/orders"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900"
          >
            <span>Process fulfillment queue</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Low Stock Alerts (≤ 5 Units)</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          {loading ? (
            <Skeleton className="h-8 w-16" />
          ) : (
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-700">
              {kpis.lowStockProducts.length}
            </div>
          )}
          <Link
            to="/operator/products"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900"
          >
            <span>Restock inventory</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pending Core Return Refunds</span>
            <RefreshCw className="h-4 w-4 text-amber-600" />
          </div>
          {loading ? (
            <Skeleton className="h-8 w-24" />
          ) : (
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {kpis.pendingCoreCount}{' '}
              <span className="text-sm font-normal text-amber-700">
                ({formatUsd(kpis.pendingCoreAmount)})
              </span>
            </div>
          )}
          <Link
            to="/operator/orders"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900"
          >
            <span>Review core returns</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Low Stock + Recent Orders Tables */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Low Stock SKUs (≤ 5)</h2>
            <Link to="/operator/products" className="text-xs font-medium text-slate-600 hover:text-slate-900">
              All Products
            </Link>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU</TableHead>
                <TableHead>Part Title</TableHead>
                <TableHead className="text-right">Qty</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {kpis.lowStockProducts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-center text-xs text-slate-500 py-6">
                    All catalog SKUs have healthy stock levels.
                  </TableCell>
                </TableRow>
              ) : (
                kpis.lowStockProducts.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs font-semibold">{p.sku}</TableCell>
                    <TableCell className="text-xs line-clamp-1">{p.title}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums font-bold text-red-600">
                      {p.stock_qty}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Recent US Orders</h2>
            <Link to="/operator/orders" className="text-xs font-medium text-slate-600 hover:text-slate-900">
              Manage Orders
            </Link>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order #</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.slice(0, 5).map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-mono text-xs font-semibold">{o.order_number}</TableCell>
                  <TableCell className="text-xs">
                    {o.customer_name} · {o.shipping_address.state}
                  </TableCell>
                  <TableCell className="text-xs uppercase font-medium text-slate-700">
                    {o.status}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-xs font-semibold">
                    {formatUsd(o.total_usd)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
