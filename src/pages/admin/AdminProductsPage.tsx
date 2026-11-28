import React, { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';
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
import { ProductEditorModal } from '@/src/components/admin/ProductEditorModal';
import { useStore } from '@/src/context/StoreContext';
import { dataService } from '@/src/lib/dataService';
import { formatUsd } from '@/src/lib/utils';
import type { ProductWithRelations } from '@/src/types/database';

export function AdminProductsPage(): React.ReactElement {
  const { products, categories, vehicles, refreshCatalog } = useStore();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [hazmatFilter, setHazmatFilter] = useState<'all' | 'hazmat' | 'standard'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductWithRelations | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter && p.category_id !== categoryFilter) return false;
      if (hazmatFilter === 'hazmat' && !p.is_hazmat) return false;
      if (hazmatFilter === 'standard' && p.is_hazmat) return false;
      if (q) {
        const hit =
          p.title.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.mpn.toLowerCase().includes(q) ||
          p.cross_references.some((cr) => cr.reference_number.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [products, search, categoryFilter, hazmatFilter]);

  const handleDelete = async (product: ProductWithRelations): Promise<void> => {
    try {
      await dataService.deleteProduct(product.id);
      await refreshCatalog();
      toast.success(`Deleted ${product.sku}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete product.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Product &amp; Fitment Manager
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage SKUs, OEM cross-references, JSONB specs, hazmat flags, and vehicle compatibility.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setEditingProduct(null);
            setModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          <span>New Product</span>
        </Button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by SKU, MPN, OEM Cross-Ref, or Title..."
            className="pl-9 text-xs font-mono"
          />
        </div>

        <select
          aria-label="Filter by Category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by Hazmat Status"
          value={hazmatFilter}
          onChange={(e) => setHazmatFilter(e.target.value as 'all' | 'hazmat' | 'standard')}
          className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800"
        >
          <option value="all">All Logistics Types</option>
          <option value="hazmat">Hazmat Ground-Only</option>
          <option value="standard">Standard Freight</option>
        </select>
      </div>

      {/* Products Data Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>SKU / MPN</TableHead>
              <TableHead>Product &amp; Category</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead className="text-right">Core</TableHead>
              <TableHead className="text-right">Stock</TableHead>
              <TableHead>Fitment / Flags</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredProducts.map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <div className="font-mono text-xs font-semibold text-slate-900">{p.sku}</div>
                  <div className="font-mono text-[11px] text-slate-500">{p.mpn}</div>
                </TableCell>
                <TableCell>
                  <div className="font-medium text-slate-900 line-clamp-1 max-w-xs">{p.title}</div>
                  <div className="text-xs text-slate-500">
                    {p.brand} · {p.category?.name ?? 'Uncategorized'}
                  </div>
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums font-semibold">
                  {formatUsd(p.price_usd)}
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums text-xs text-amber-800">
                  {p.core_charge_usd > 0 ? formatUsd(p.core_charge_usd) : '—'}
                </TableCell>
                <TableCell
                  className={`text-right font-mono tabular-nums font-semibold ${
                    p.stock_qty <= 5 ? 'text-red-600' : 'text-slate-900'
                  }`}
                >
                  {p.stock_qty}
                </TableCell>
                <TableCell className="text-xs text-slate-600">
                  <div>
                    {p.fitment_type === 'universal'
                      ? 'Universal'
                      : `${p.fitments.length} vehicle(s)`}
                    {p.is_hazmat ? ' · Hazmat' : ''}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {p.cross_references.length} cross-ref(s)
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingProduct(p);
                        setModalOpen(true);
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleDelete(p)}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                      aria-label={`Delete ${p.sku}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ProductEditorModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editingProduct={editingProduct}
        categories={categories}
        vehicles={vehicles}
        onSaved={refreshCatalog}
      />
    </div>
  );
}
