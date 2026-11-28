import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, RefreshCw, Search, ShieldCheck, Truck } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Skeleton } from '@/src/components/ui/skeleton';
import { ProductCard } from '@/src/components/catalog/ProductCard';
import { useStore } from '@/src/context/StoreContext';
import { HERO_WORKSHOP_IMAGE } from '@/src/lib/seedData';
import { formatVehicleShort } from '@/src/lib/utils';

export function HomePage(): React.ReactElement {
  const { products, categories, activeVehicle, isLoadingCatalog, catalogError } = useStore();
  const [heroSearch, setHeroSearch] = useState('');
  const navigate = useNavigate();

  const featuredProducts = products.slice(0, 6);

  const handleHeroSearch = (e: React.FormEvent): void => {
    e.preventDefault();
    const q = heroSearch.trim();
    navigate(q ? `/catalog?q=${encodeURIComponent(q)}` : '/catalog');
  };

  return (
    <div className="space-y-16">
      {/* Section 1: Storefront Hero */}
      <section className="border-b border-slate-200 bg-slate-900 text-white">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
            <p className="text-xs font-mono tracking-wide text-emerald-400 mb-3">
              US OEM &amp; INDUSTRIAL AUTO SUPPLY
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight leading-[1.12] text-balance text-white">
              Precision spare parts and automotive electronics with verified fitment.
            </h1>
            <p className="mt-4 max-w-xl text-base text-slate-300 leading-relaxed">
              Search by internal SKU, manufacturer part number, or OEM cross-reference. Lock in your vehicle via Year/Make/Model or 17-digit US NHTSA VIN lookup before ordering.
            </p>

            <form onSubmit={handleHeroSearch} className="mt-7 flex flex-col sm:flex-row gap-2.5 max-w-xl">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder="Search SKU, OEM # (e.g. 31100-5AA-A01), or part name..."
                  className="pl-9 h-11 bg-white text-slate-900 border-0"
                />
              </div>
              <Button
                type="submit"
                size="lg"
                variant="emerald"
                className="h-11 px-6 font-semibold"
              >
                <span>Search Parts</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                {activeVehicle
                  ? `Active Garage: ${formatVehicleShort(activeVehicle)}`
                  : 'Guaranteed Fit Verification'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw className="h-3.5 w-3.5 text-amber-400" />
                Automated Core Deposit Refunds
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-slate-400" />
                USPS, UPS &amp; FedEx Ground Dispatch
              </span>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[280px] lg:min-h-[420px] bg-slate-950">
            <img
              src={HERO_WORKSHOP_IMAGE}
              alt="Precision automotive alternator, vented brake rotor, AGM battery, and OBD2 scanner on an industrial workbench"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Featured Collection Grid */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Featured OEM Parts &amp; Electronics
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Direct-fit alternators, coated brake kits, DOT-compliant AGM batteries, and industrial DC converters.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/catalog"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 hover:text-slate-700 whitespace-nowrap"
            >
              <span>View Full Catalog ({products.length})</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {catalogError && (
          <div className="mt-5 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-semibold">Database setup required</p>
              <p className="text-xs text-amber-900 mt-0.5">{catalogError}</p>
            </div>
          </div>
        )}

        {/* Category Quick Links */}
        <div className="mt-5 flex flex-wrap gap-2">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/catalog?category=${encodeURIComponent(cat.id)}`}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-400 hover:text-slate-900 transition-colors"
            >
              {cat.name}
            </Link>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {isLoadingCatalog
            ? Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                  <Skeleton className="aspect-[4/3] w-full" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-5 w-4/5" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ))
            : featuredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onFilterCompatible={() => navigate('/catalog?fit=1')}
                />
              ))}
        </div>
      </section>

      {/* Section 3: Technical Standards & US Logistics */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3 rounded-lg border border-slate-200 bg-white p-6 sm:p-8">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>VIN-Verified Fitment Matrix</span>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every vehicle-specific component is mapped against US NHTSA Year, Make, Model, and Engine displacements with axle and trim fitment notes.
            </p>
          </div>

          <div className="space-y-2 md:border-l md:border-slate-200 md:pl-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <RefreshCw className="h-4 w-4 text-amber-600" />
              <span>Transparent Core Charge Tracking</span>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Remanufactured alternators, starters, and AGM batteries clearly itemize refundable core deposits on every cart and invoice line.
            </p>
          </div>

          <div className="space-y-2 md:border-l md:border-slate-200 md:pl-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Truck className="h-4 w-4 text-slate-700" />
              <span>DOT Hazmat Ground Compliance</span>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sealed lead-acid and AGM batteries automatically route to ground-only USPS/UPS/FedEx carriers to prevent air-freight holds.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
