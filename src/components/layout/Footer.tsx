import React from 'react';
import { Link } from 'react-router-dom';

export function Footer(): React.ReactElement {
  return (
    <footer className="border-t border-slate-200 bg-white mt-16">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div>
          <p className="font-display text-sm font-bold text-slate-900">ApexParts &amp; Volt</p>
          <p className="mt-1 text-xs text-slate-500">
            US Automotive Spare Parts &amp; Industrial Electronics Supply · Columbus, OH &amp; Phoenix, AZ Distribution Centers
          </p>
        </div>

        <nav className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600">
          <Link to="/catalog" className="hover:text-slate-900">
            Parts Catalog
          </Link>
          <Link to="/orders" className="hover:text-slate-900">
            Order &amp; Core Tracking
          </Link>
          <Link to="/checkout" className="hover:text-slate-900">
            US Checkout
          </Link>
        </nav>

        <p className="text-xs text-slate-400">
          © {new Date().getFullYear()} ApexParts &amp; Volt Supply LLC.
        </p>
      </div>
    </footer>
  );
}
