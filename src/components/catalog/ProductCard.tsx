import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, RefreshCw, ShoppingCart } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { FitmentBadge } from '@/src/components/common/FitmentBadge';
import { ProductImage } from '@/src/components/common/ProductImage';
import { useStore } from '@/src/context/StoreContext';
import { formatUsd } from '@/src/lib/utils';
import type { ProductWithRelations } from '@/src/types/database';

interface ProductCardProps {
  product: ProductWithRelations;
  onFilterCompatible?: () => void;
}

export function ProductCard({ product, onFilterCompatible }: ProductCardProps): React.ReactElement {
  const { activeVehicle, addToCart } = useStore();
  const inStock = product.stock_qty > 0;

  return (
    <article className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-white overflow-hidden transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md">
      <div>
        <Link
          to={`/product/${product.slug}`}
          className="block aspect-[4/3] w-full overflow-hidden bg-slate-100 border-b border-slate-200"
        >
          <ProductImage
            src={product.image_url}
            alt={product.title}
            className="transition-transform duration-200 group-hover:scale-[1.02]"
          />
        </Link>

        <div className="p-4 space-y-2.5">
          {/* Clean unboxed metadata with typographic separators */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">{product.brand}</span>
            <span aria-hidden="true">·</span>
            <span>{product.category?.name ?? 'Components'}</span>
            <span aria-hidden="true">·</span>
            <span className={inStock ? 'text-emerald-700 font-medium' : 'text-red-600 font-medium'}>
              {inStock ? `${product.stock_qty} in stock` : 'Out of stock'}
            </span>
          </div>

          <Link
            to={`/product/${product.slug}`}
            className="block text-base font-semibold text-slate-900 leading-snug hover:text-slate-700 line-clamp-2"
          >
            {product.title}
          </Link>

          <div className="text-xs font-mono text-slate-500 tabular-nums">
            SKU {product.sku} · MPN {product.mpn}
          </div>

          <FitmentBadge
            product={product}
            activeVehicle={activeVehicle}
            compact
            onFilterCompatible={onFilterCompatible}
          />

          {(product.core_charge_usd > 0 || product.is_hazmat) && (
            <div className="space-y-1 pt-0.5 text-xs">
              {product.core_charge_usd > 0 && (
                <div className="flex items-center gap-1.5 text-amber-800 font-medium">
                  <RefreshCw className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span className="font-mono tabular-nums">
                    +{formatUsd(product.core_charge_usd)} Refundable Core
                  </span>
                </div>
              )}
              {product.is_hazmat && (
                <div className="flex items-center gap-1.5 text-amber-800 font-medium">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>US Ground-Only Hazmat</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3">
        <div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
            {formatUsd(product.price_usd)}
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={!inStock}
          onClick={() => addToCart(product, 1)}
        >
          <ShoppingCart className="h-3.5 w-3.5" />
          <span>{inStock ? 'Add to Cart' : 'Unavailable'}</span>
        </Button>
      </div>
    </article>
  );
}
