import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Separator } from '@/src/components/ui/separator';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/src/components/ui/sheet';
import { ProductImage } from '@/src/components/common/ProductImage';
import { useStore } from '@/src/context/StoreContext';
import { formatUsd } from '@/src/lib/utils';

export function CartDrawer(): React.ReactElement {
  const {
    cartItems,
    isCartOpen,
    setIsCartOpen,
    updateCartQuantity,
    removeFromCart,
    subtotalUsd,
    coreTotalUsd,
    hasHazmatItems,
  } = useStore();
  const navigate = useNavigate();

  const handleCheckout = (): void => {
    setIsCartOpen(false);
    navigate('/checkout');
  };

  return (
    <Sheet open={isCartOpen} onOpenChange={setIsCartOpen}>
      <SheetContent side="right" className="p-0">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-slate-700" />
            <span>Parts Cart</span>
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {cartItems.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="h-10 w-10 text-slate-300 mb-3" />
              <p className="text-sm font-semibold text-slate-900">Your cart is empty</p>
              <p className="text-xs text-slate-500 mt-1 max-w-[240px]">
                Search by OEM part number, SKU, or select your vehicle to find guaranteed-fit components.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => {
                  setIsCartOpen(false);
                  navigate('/catalog');
                }}
              >
                Browse Catalog
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {hasHazmatItems && (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                  <div className="flex items-start gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                    <span>US Hazmat Ground-Only Notice</span>
                  </div>
                  <p className="mt-1 pl-6 text-amber-900">
                    Your order contains regulated AGM/lead-acid battery items. Air freight is restricted; UPS or FedEx Ground will be used.
                  </p>
                </div>
              )}

              {cartItems.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="flex gap-3 border-b border-slate-200 pb-4 last:border-0"
                >
                  <div className="h-16 w-20 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100">
                    <ProductImage src={product.image_url} alt={product.title} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 line-clamp-2 leading-snug">
                        {product.title}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeFromCart(product.id)}
                        className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                        aria-label={`Remove ${product.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-1 text-xs text-slate-500 font-mono">
                      SKU: {product.sku} · MPN: {product.mpn}
                    </div>

                    {product.core_charge_usd > 0 && (
                      <div className="mt-1 text-xs font-medium text-amber-700 font-mono tabular-nums">
                        +{formatUsd(product.core_charge_usd)} refundable core / unit
                      </div>
                    )}

                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(product.id, quantity - 1)}
                          className="p-1.5 text-slate-700 hover:bg-slate-200 cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="px-2.5 text-xs font-mono font-semibold tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQuantity(
                              product.id,
                              Math.min(quantity + 1, product.stock_qty)
                            )
                          }
                          className="p-1.5 text-slate-700 hover:bg-slate-200 cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                        {formatUsd(product.price_usd * quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {cartItems.length > 0 && (
          <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Parts Subtotal</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {formatUsd(subtotalUsd)}
                </span>
              </div>
              {coreTotalUsd > 0 && (
                <div className="flex justify-between text-amber-800">
                  <span>Total Refundable Core Deposits</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {formatUsd(coreTotalUsd)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-xs text-slate-500">
                <span>US State Tax &amp; Ground Shipping</span>
                <span>Calculated at checkout</span>
              </div>
              <Separator className="my-2" />
              <div className="flex justify-between text-base font-bold text-slate-900">
                <span>Estimated Total</span>
                <span className="font-mono tabular-nums">
                  {formatUsd(subtotalUsd + coreTotalUsd)}
                </span>
              </div>
            </div>

            <Button type="button" className="w-full" size="lg" onClick={handleCheckout}>
              Proceed to US Checkout
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
