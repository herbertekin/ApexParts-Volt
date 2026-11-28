import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Package,
  RefreshCw,
  ShoppingCart,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Separator } from '@/src/components/ui/separator';
import { Skeleton } from '@/src/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';
import { FitmentBadge } from '@/src/components/common/FitmentBadge';
import { ProductImage } from '@/src/components/common/ProductImage';
import { useStore } from '@/src/context/StoreContext';
import { formatUsd } from '@/src/lib/utils';

export function ProductDetailPage(): React.ReactElement {
  const { slug } = useParams<{ slug: string }>();
  const { products, activeVehicle, addToCart, isLoadingCatalog } = useStore();
  const [quantity, setQuantity] = useState<number>(1);
  const navigate = useNavigate();

  const product = products.find((p) => p.slug === slug) ?? null;

  if (isLoadingCatalog) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <Skeleton className="h-5 w-40" />
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <Skeleton className="lg:col-span-6 aspect-[4/3] w-full" />
          <div className="lg:col-span-6 space-y-4">
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-8 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">Part Not Found</h1>
        <p className="mt-2 text-sm text-slate-600">
          The requested component SKU or slug could not be located in our catalog.
        </p>
        <Button type="button" className="mt-5" onClick={() => navigate('/catalog')}>
          Return to Catalog
        </Button>
      </div>
    );
  }

  const specEntries = Object.entries(product.specs);
  const inStock = product.stock_qty > 0;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 space-y-10">
      <div>
        <Link
          to="/catalog"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Catalog</span>
        </Link>
      </div>

      {/* Contiguous Purchase Module */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Sticky Gallery Left */}
        <div className="lg:col-span-6 lg:sticky lg:top-36 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="aspect-[4/3] w-full bg-slate-100">
            <ProductImage src={product.image_url} alt={product.title} />
          </div>
        </div>

        {/* Purchase Module Right */}
        <div className="lg:col-span-6 rounded-lg border border-slate-200 bg-white p-6 space-y-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-800">{product.brand}</span>
              <span aria-hidden="true">·</span>
              <span>{product.category?.name ?? 'Components'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{product.weight_lbs.toFixed(2)} lbs</span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 leading-tight">
              {product.title}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-600 pt-1">
              <span>SKU: {product.sku}</span>
              <span>MPN: {product.mpn}</span>
            </div>
          </div>

          <FitmentBadge
            product={product}
            activeVehicle={activeVehicle}
            onFilterCompatible={() => navigate('/catalog?fit=1')}
          />

          <p className="text-sm text-slate-700 leading-relaxed">{product.description}</p>

          <Separator />

          {/* Pricing & Logistics Callouts */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="text-3xl font-bold font-mono tabular-nums text-slate-900">
                  {formatUsd(product.price_usd)}
                </div>
                {product.core_charge_usd > 0 && (
                  <p className="text-xs font-mono text-amber-800 mt-0.5 tabular-nums">
                    +{formatUsd(product.core_charge_usd)} Refundable Core Charge
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Package className="h-4 w-4 text-slate-500" />
                <span className={inStock ? 'text-emerald-700' : 'text-red-600'}>
                  {inStock ? `${product.stock_qty} units ready to ship` : 'Out of Stock'}
                </span>
              </div>
            </div>

            {product.core_charge_usd > 0 && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                <div className="flex items-start gap-2 font-semibold">
                  <RefreshCw className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <span className="font-mono tabular-nums">
                    +{formatUsd(product.core_charge_usd)} Core Charge — Refunded when old part is returned
                  </span>
                </div>
                <p className="mt-1 pl-6 text-amber-900">
                  Prepaid US return shipping label instructions are included with your invoice.
                </p>
              </div>
            )}

            {product.is_hazmat && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <span>US Ground-Only Hazmat Notice</span>
                </div>
                <p className="mt-1 pl-6 text-amber-900">
                  DOT regulated AGM/lead-acid battery. Must ship via UPS Ground or FedEx Ground within the contiguous 48 US states. Air expedited shipping is disabled.
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <div className="w-24">
              <label htmlFor="pdp-qty" className="sr-only">
                Quantity
              </label>
              <select
                id="pdp-qty"
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                disabled={!inStock}
                className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-mono font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                {Array.from({ length: Math.min(10, Math.max(1, product.stock_qty)) }).map((_, i) => (
                  <option key={i + 1} value={i + 1}>
                    Qty: {i + 1}
                  </option>
                ))}
              </select>
            </div>

            <Button
              type="button"
              size="lg"
              className="flex-1 h-11 font-semibold"
              disabled={!inStock}
              onClick={() => addToCart(product, quantity)}
            >
              <ShoppingCart className="h-4 w-4" />
              <span>{inStock ? 'Add to Parts Cart' : 'Out of Stock'}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Technical Specs, Compatibility Matrix & OEM Interchange Tabs */}
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <Tabs defaultValue="specs">
          <TabsList className="flex-wrap">
            <TabsTrigger value="specs">Technical Specifications</TabsTrigger>
            <TabsTrigger value="fitment">
              Vehicle Compatibility Matrix ({product.fitments.length})
            </TabsTrigger>
            <TabsTrigger value="interchange">
              OEM / Interchange Part Numbers ({product.cross_references.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="specs">
            {specEntries.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No technical specifications recorded.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-1/3">Specification</TableHead>
                    <TableHead>Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {specEntries.map(([key, val]) => (
                    <TableRow key={key}>
                      <TableCell className="font-medium text-slate-700">{key}</TableCell>
                      <TableCell className="font-mono text-slate-900">{String(val)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell className="font-medium text-slate-700">Shipping Weight</TableCell>
                    <TableCell className="font-mono tabular-nums text-slate-900">
                      {product.weight_lbs.toFixed(2)} lbs
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            )}
          </TabsContent>

          <TabsContent value="fitment">
            {product.fitment_type === 'universal' ? (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                This is a universal industrial/automotive electronic component. Verify voltage, amperage, and connector specifications before installation.
              </div>
            ) : product.fitments.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No vehicle fitments assigned yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Year</TableHead>
                    <TableHead>Make</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead>Submodel &amp; Engine</TableHead>
                    <TableHead>Fitment Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {product.fitments.map((f) => {
                    const isActive = activeVehicle && f.vehicle_id === activeVehicle.id;
                    return (
                      <TableRow key={f.id} className={isActive ? 'bg-emerald-50/70' : undefined}>
                        <TableCell className="font-mono tabular-nums">
                          {f.vehicle?.year ?? '-'}
                        </TableCell>
                        <TableCell className="font-medium">{f.vehicle?.make ?? '-'}</TableCell>
                        <TableCell>{f.vehicle?.model ?? '-'}</TableCell>
                        <TableCell className="text-slate-600">
                          {f.vehicle ? `${f.vehicle.submodel} · ${f.vehicle.engine}` : '-'}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {isActive && (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                            )}
                            <span className="text-xs text-slate-700">
                              {f.fitment_notes ?? 'Direct OEM Fit'}
                            </span>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </TabsContent>

          <TabsContent value="interchange">
            {product.cross_references.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                No OEM or aftermarket interchange part numbers listed.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>OEM / Aftermarket Brand</TableHead>
                    <TableHead>Interchange Reference Number</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {product.cross_references.map((ref) => (
                    <TableRow key={ref.id}>
                      <TableCell className="font-medium text-slate-700">{ref.brand_name}</TableCell>
                      <TableCell className="font-mono font-semibold text-slate-900">
                        {ref.reference_number}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
