import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Filter, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Checkbox } from '@/src/components/ui/checkbox';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { Separator } from '@/src/components/ui/separator';
import { Skeleton } from '@/src/components/ui/skeleton';
import { Switch } from '@/src/components/ui/switch';
import { ProductCard } from '@/src/components/catalog/ProductCard';
import { useStore } from '@/src/context/StoreContext';
import { evaluateProductFitment, formatVehicleShort } from '@/src/lib/utils';

export function CatalogPage(): React.ReactElement {
  const { products, categories, activeVehicle, isLoadingCatalog, catalogError } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState<string>(() => searchParams.get('q') ?? '');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    () => searchParams.get('category') ?? ''
  );
  const [selectedBrand, setSelectedBrand] = useState<string>('');
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [fitOnlyActiveVehicle, setFitOnlyActiveVehicle] = useState<boolean>(
    () => searchParams.get('fit') === '1'
  );
  const [specFilters, setSpecFilters] = useState<Record<string, string>>({});

  useEffect(() => {
    const qParam = searchParams.get('q');
    const catParam = searchParams.get('category');
    const fitParam = searchParams.get('fit');
    if (qParam !== null) setQuery(qParam);
    if (catParam !== null) setSelectedCategoryId(catParam);
    if (fitParam === '1') setFitOnlyActiveVehicle(true);
  }, [searchParams]);

  const brands = useMemo(
    () => Array.from(new Set(products.map((p) => p.brand))).sort(),
    [products]
  );

  // Base filtered set (without specFilters) to compute dynamic JSONB spec facets
  const baseFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategoryId && p.category_id !== selectedCategoryId) return false;
      if (selectedBrand && p.brand !== selectedBrand) return false;
      if (inStockOnly && p.stock_qty <= 0) return false;

      if (fitOnlyActiveVehicle && activeVehicle) {
        const fit = evaluateProductFitment(p, activeVehicle);
        if (fit.status !== 'guaranteed_fit' && fit.status !== 'universal') return false;
      }

      if (q) {
        const matchesTitle = p.title.toLowerCase().includes(q);
        const matchesSku = p.sku.toLowerCase().includes(q);
        const matchesMpn = p.mpn.toLowerCase().includes(q);
        const matchesBrand = p.brand.toLowerCase().includes(q);
        const matchesCrossRef = p.cross_references.some((cr) =>
          cr.reference_number.toLowerCase().includes(q)
        );
        if (!matchesTitle && !matchesSku && !matchesMpn && !matchesBrand && !matchesCrossRef) {
          return false;
        }
      }

      return true;
    });
  }, [products, query, selectedCategoryId, selectedBrand, inStockOnly, fitOnlyActiveVehicle, activeVehicle]);

  // Parse dynamic JSONB spec facets from products
  const dynamicSpecFacets = useMemo(() => {
    const facetMap = new Map<string, Set<string>>();
    const sourceList = selectedCategoryId ? baseFiltered : products;
    for (const p of sourceList) {
      for (const [key, val] of Object.entries(p.specs)) {
        const strVal = String(val).trim();
        if (!strVal) continue;
        if (!facetMap.has(key)) facetMap.set(key, new Set());
        facetMap.get(key)!.add(strVal);
      }
    }
    const PRIORITY_KEYS = ['Voltage', 'Amperage', 'Position', 'Material', 'Chemistry', 'IP Rating'];
    return Array.from(facetMap.entries())
      .filter(([, values]) => values.size >= 1)
      .sort(([a], [b]) => {
        const idxA = PRIORITY_KEYS.indexOf(a);
        const idxB = PRIORITY_KEYS.indexOf(b);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.localeCompare(b);
      })
      .slice(0, 6)
      .map(([key, values]) => ({
        key,
        values: Array.from(values).sort(),
      }));
  }, [baseFiltered, products, selectedCategoryId]);

  const filteredProducts = useMemo(() => {
    return baseFiltered.filter((p) => {
      for (const [specKey, specVal] of Object.entries(specFilters)) {
        if (!specVal) continue;
        if (String(p.specs[specKey] ?? '') !== specVal) return false;
      }
      return true;
    });
  }, [baseFiltered, specFilters]);

  const resetAllFilters = (): void => {
    setQuery('');
    setSelectedCategoryId('');
    setSelectedBrand('');
    setInStockOnly(false);
    setFitOnlyActiveVehicle(false);
    setSpecFilters({});
    setSearchParams({});
  };

  const hasActiveFilters =
    query.trim().length > 0 ||
    selectedCategoryId !== '' ||
    selectedBrand !== '' ||
    inStockOnly ||
    fitOnlyActiveVehicle ||
    Object.values(specFilters).some((v) => v !== '');

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      {/* Header & Unified Search Bar */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Parts &amp; Electronics Catalog
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Query by product title, internal SKU, MPN, or OEM/aftermarket interchange part numbers.
          </p>
        </div>

        <div className="relative w-full md:max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Title, SKU, MPN, or OEM Cross-Ref..."
            className="pl-9 font-mono text-xs sm:text-sm"
            aria-label="Search parts catalog"
          />
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Filter Sidebar */}
        <aside className="lg:col-span-3 space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <SlidersHorizontal className="h-4 w-4 text-slate-600" />
                <span>Catalog Filters</span>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {/* Active Vehicle Fitment Toggle */}
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="fit-only-toggle" className="text-xs font-semibold text-slate-900 leading-snug cursor-pointer">
                  {activeVehicle
                    ? `Only show parts that fit my ${formatVehicleShort(activeVehicle)}`
                    : 'Only show parts for Active Vehicle'}
                </Label>
                <Switch
                  id="fit-only-toggle"
                  disabled={!activeVehicle}
                  checked={fitOnlyActiveVehicle && Boolean(activeVehicle)}
                  onCheckedChange={setFitOnlyActiveVehicle}
                />
              </div>
              {!activeVehicle && (
                <p className="text-[11px] text-slate-500">
                  Select a vehicle in the My Garage bar above to enable fitment filtering.
                </p>
              )}
            </div>

            <Separator />

            {/* Category */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-slate-700">Category</Label>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId('')}
                  className={`w-full rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                    selectedCategoryId === ''
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  All Categories
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategoryId(cat.id);
                      setSpecFilters({});
                    }}
                    className={`w-full rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                      selectedCategoryId === cat.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            <Separator />

            {/* Brand */}
            <div className="space-y-2">
              <Label htmlFor="brand-filter" className="text-xs font-semibold text-slate-700">
                Manufacturer / Brand
              </Label>
              <select
                id="brand-filter"
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="">All Brands</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            {/* In Stock Only */}
            <div className="flex items-center gap-2.5">
              <Checkbox
                id="in-stock-only"
                checked={inStockOnly}
                onCheckedChange={(checked) => setInStockOnly(checked === true)}
              />
              <Label htmlFor="in-stock-only" className="text-xs font-medium text-slate-700 cursor-pointer">
                In-Stock Only
              </Label>
            </div>

            <Separator />

            {/* Dynamic JSONB Spec Filters */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Filter className="h-3.5 w-3.5 text-slate-500" />
                <span>Technical Spec Filters</span>
              </div>

              {dynamicSpecFacets.map((facet) => (
                <div key={facet.key} className="space-y-1">
                  <Label htmlFor={`spec-${facet.key}`} className="text-[11px] font-medium text-slate-500">
                    {facet.key}
                  </Label>
                  <select
                    id={`spec-${facet.key}`}
                    value={specFilters[facet.key] ?? ''}
                    onChange={(e) =>
                      setSpecFilters((prev) => ({ ...prev, [facet.key]: e.target.value }))
                    }
                    className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="">Any {facet.key}</option>
                    {facet.values.map((val) => (
                      <option key={val} value={val}>
                        {val}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Product Results Grid */}
        <div className="lg:col-span-9 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Showing {filteredProducts.length} of {products.length} parts
            </span>
            {activeVehicle && fitOnlyActiveVehicle && (
              <span className="font-medium text-emerald-700">
                Filtered for {formatVehicleShort(activeVehicle)} + Universal Electronics
              </span>
            )}
          </div>

          {catalogError ? (
            <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <p className="font-semibold">Database setup required</p>
                <p className="text-xs text-amber-900 mt-1">{catalogError}</p>
              </div>
            </div>
          ) : isLoadingCatalog ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                  <Skeleton className="aspect-[4/3] w-full" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-5 w-4/5" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
              <p className="text-base font-semibold text-slate-900">
                No matching parts or cross-references found
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try clearing technical spec filters or searching by a different OEM part number.
              </p>
              <Button type="button" variant="outline" className="mt-4" onClick={resetAllFilters}>
                Clear All Filters
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onFilterCompatible={() => setFitOnlyActiveVehicle(true)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
