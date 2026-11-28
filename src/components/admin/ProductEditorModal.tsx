import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Checkbox } from '@/src/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { Switch } from '@/src/components/ui/switch';
import { Textarea } from '@/src/components/ui/textarea';
import { dataService } from '@/src/lib/dataService';
import { formatVehicleLabel, slugify } from '@/src/lib/utils';
import type {
  Category,
  FitmentType,
  ProductFormPayload,
  ProductSpecs,
  ProductWithRelations,
  Vehicle,
} from '@/src/types/database';

interface ProductEditorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingProduct: ProductWithRelations | null;
  categories: Category[];
  vehicles: Vehicle[];
  onSaved: () => Promise<void>;
}

interface SpecRow {
  key: string;
  value: string;
}

export function ProductEditorModal({
  open,
  onOpenChange,
  editingProduct,
  categories,
  vehicles,
  onSaved,
}: ProductEditorModalProps): React.ReactElement {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [sku, setSku] = useState('');
  const [mpn, setMpn] = useState('');
  const [brand, setBrand] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priceUsd, setPriceUsd] = useState('0.00');
  const [costUsd, setCostUsd] = useState('0.00');
  const [stockQty, setStockQty] = useState('10');
  const [weightLbs, setWeightLbs] = useState('2.00');
  const [fitmentType, setFitmentType] = useState<FitmentType>('vehicle_specific');
  const [coreChargeUsd, setCoreChargeUsd] = useState('0.00');
  const [isHazmat, setIsHazmat] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');

  const [specRows, setSpecRows] = useState<SpecRow[]>([]);
  const [crossRefs, setCrossRefs] = useState<Array<{ reference_number: string; brand_name: string }>>([]);
  const [newRefNumber, setNewRefNumber] = useState('');
  const [newRefBrand, setNewRefBrand] = useState('');

  const [vehicleSearch, setVehicleSearch] = useState('');
  const [selectedFitments, setSelectedFitments] = useState<Record<string, string>>({});

  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (editingProduct) {
      setTitle(editingProduct.title);
      setSlug(editingProduct.slug);
      setSku(editingProduct.sku);
      setMpn(editingProduct.mpn);
      setBrand(editingProduct.brand);
      setCategoryId(editingProduct.category_id);
      setPriceUsd(String(editingProduct.price_usd));
      setCostUsd(String(editingProduct.cost_usd));
      setStockQty(String(editingProduct.stock_qty));
      setWeightLbs(String(editingProduct.weight_lbs));
      setFitmentType(editingProduct.fitment_type);
      setCoreChargeUsd(String(editingProduct.core_charge_usd));
      setIsHazmat(editingProduct.is_hazmat);
      setImageUrl(editingProduct.image_url);
      setDescription(editingProduct.description);
      setSpecRows(
        Object.entries(editingProduct.specs).map(([key, value]) => ({
          key,
          value: String(value),
        }))
      );
      setCrossRefs(
        editingProduct.cross_references.map((cr) => ({
          reference_number: cr.reference_number,
          brand_name: cr.brand_name,
        }))
      );
      const fitMap: Record<string, string> = {};
      editingProduct.fitments.forEach((f) => {
        fitMap[f.vehicle_id] = f.fitment_notes ?? '';
      });
      setSelectedFitments(fitMap);
    } else {
      const defaultCat = categories[0];
      setTitle('');
      setSlug('');
      setSku('');
      setMpn('');
      setBrand('');
      setCategoryId(defaultCat?.id ?? '');
      setPriceUsd('0.00');
      setCostUsd('0.00');
      setStockQty('10');
      setWeightLbs('2.50');
      setFitmentType('vehicle_specific');
      setCoreChargeUsd('0.00');
      setIsHazmat(false);
      setImageUrl('/src/assets/images/part_alternator_unit_1795796189086.jpg');
      setDescription('');
      setSpecRows(
        (defaultCat?.spec_template ?? []).map((key) => ({ key, value: '' }))
      );
      setCrossRefs([]);
      setSelectedFitments({});
    }
  }, [open, editingProduct, categories]);

  const handleCategoryChange = (nextCategoryId: string): void => {
    setCategoryId(nextCategoryId);
    const cat = categories.find((c) => c.id === nextCategoryId);
    if (!cat) return;
    setSpecRows((prev) => {
      const existingMap = new Map(prev.map((r) => [r.key, r.value]));
      const nextRows: SpecRow[] = cat.spec_template.map((key) => ({
        key,
        value: existingMap.get(key) ?? '',
      }));
      for (const row of prev) {
        if (!cat.spec_template.includes(row.key) && row.value.trim()) {
          nextRows.push(row);
        }
      }
      return nextRows;
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const url = await dataService.uploadProductImage(file);
      setImageUrl(url);
      toast.success('Product image uploaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddCrossRef = (): void => {
    const num = newRefNumber.trim();
    const br = newRefBrand.trim() || 'OEM';
    if (!num) return;
    setCrossRefs((prev) => [...prev, { reference_number: num, brand_name: br }]);
    setNewRefNumber('');
    setNewRefBrand('');
  };

  const toggleVehicleFitment = (vehicleId: string, checked: boolean): void => {
    setSelectedFitments((prev) => {
      const next = { ...prev };
      if (checked) {
        if (!(vehicleId in next)) next[vehicleId] = '';
      } else {
        delete next[vehicleId];
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!title.trim() || !sku.trim() || !mpn.trim() || !categoryId) {
      toast.error('Title, SKU, MPN, and Category are required.');
      return;
    }

    const specsObj: ProductSpecs = {};
    for (const row of specRows) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (k && v) specsObj[k] = v;
    }

    const payload: ProductFormPayload = {
      id: editingProduct?.id,
      title: title.trim(),
      slug: (slug.trim() || slugify(`${title}-${sku}`)),
      sku: sku.trim().toUpperCase(),
      mpn: mpn.trim().toUpperCase(),
      brand: brand.trim() || 'OEM',
      category_id: categoryId,
      price_usd: Math.max(0, Number.parseFloat(priceUsd) || 0),
      cost_usd: Math.max(0, Number.parseFloat(costUsd) || 0),
      stock_qty: Math.max(0, Number.parseInt(stockQty, 10) || 0),
      weight_lbs: Math.max(0, Number.parseFloat(weightLbs) || 0),
      fitment_type: fitmentType,
      core_charge_usd: Math.max(0, Number.parseFloat(coreChargeUsd) || 0),
      is_hazmat: isHazmat,
      specs: specsObj,
      image_url: imageUrl.trim(),
      description: description.trim(),
      cross_references: crossRefs,
      fitments: Object.entries(selectedFitments).map(([vehicle_id, notes]) => ({
        vehicle_id,
        fitment_notes: notes.trim() || null,
      })),
    };

    setSaving(true);
    try {
      await dataService.upsertProduct(payload);
      await onSaved();
      toast.success(editingProduct ? `Updated ${payload.sku}` : `Created ${payload.sku}`);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const filteredVehicles = vehicles.filter((v) =>
    formatVehicleLabel(v).toLowerCase().includes(vehicleSearch.trim().toLowerCase())
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editingProduct ? `Edit Product · ${editingProduct.sku}` : 'Create New Product'}</DialogTitle>
          <DialogDescription>
            Configure part identifiers, US core/hazmat logistics, dynamic JSONB specifications, OEM cross-references, and vehicle fitments.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6 pt-2">
          {/* Core Identifiers */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="prod-title">Product Title</Label>
              <Input
                id="prod-title"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (!editingProduct) setSlug(slugify(e.target.value));
                }}
                placeholder="Denso First Time Fit Remanufactured Alternator 130A"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-sku">Internal SKU</Label>
              <Input
                id="prod-sku"
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                placeholder="APV-ALT-2104"
                className="font-mono"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-mpn">Manufacturer Part Number (MPN)</Label>
              <Input
                id="prod-mpn"
                value={mpn}
                onChange={(e) => setMpn(e.target.value.toUpperCase())}
                placeholder="210-0891"
                className="font-mono"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-brand">Brand</Label>
              <Input
                id="prod-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Denso"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-category">Category (Auto-populates Spec Template)</Label>
              <select
                id="prod-category"
                value={categoryId}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Pricing, Stock & US Logistics */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5 border-t border-slate-200 pt-4">
            <div className="space-y-1.5">
              <Label htmlFor="prod-price">Price (USD)</Label>
              <Input
                id="prod-price"
                type="number"
                step="0.01"
                value={priceUsd}
                onChange={(e) => setPriceUsd(e.target.value)}
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prod-cost">Cost (USD)</Label>
              <Input
                id="prod-cost"
                type="number"
                step="0.01"
                value={costUsd}
                onChange={(e) => setCostUsd(e.target.value)}
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prod-stock">Stock Qty</Label>
              <Input
                id="prod-stock"
                type="number"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prod-weight">Weight (lbs)</Label>
              <Input
                id="prod-weight"
                type="number"
                step="0.01"
                value={weightLbs}
                onChange={(e) => setWeightLbs(e.target.value)}
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prod-core">Core Charge (USD)</Label>
              <Input
                id="prod-core"
                type="number"
                step="0.01"
                value={coreChargeUsd}
                onChange={(e) => setCoreChargeUsd(e.target.value)}
                className="font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center gap-3">
              <Label htmlFor="prod-fitment-type" className="text-xs font-semibold">
                Fitment Classification:
              </Label>
              <select
                id="prod-fitment-type"
                value={fitmentType}
                onChange={(e) => setFitmentType(e.target.value as FitmentType)}
                className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium"
              >
                <option value="vehicle_specific">Vehicle Specific</option>
                <option value="universal">Universal Electronics / Tool</option>
              </select>
            </div>

            <div className="flex items-center gap-2.5">
              <Label htmlFor="prod-hazmat" className="text-xs font-semibold text-amber-900 cursor-pointer">
                US DOT Hazmat (Ground-Only)
              </Label>
              <Switch id="prod-hazmat" checked={isHazmat} onCheckedChange={setIsHazmat} />
            </div>
          </div>

          {/* Image Upload & Description */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-slate-200 pt-4">
            <div className="space-y-2">
              <Label htmlFor="prod-img-url">Product Image (URL or Supabase Storage Upload)</Label>
              <Input
                id="prod-img-url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="/src/assets/images/..."
                className="font-mono text-xs"
              />
              <label className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                <span>{uploadingImage ? 'Uploading...' : 'Upload to product-images bucket'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleImageUpload(e)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-desc">Technical Description</Label>
              <Textarea
                id="prod-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Engineering notes, warranty specs, and installation summary..."
              />
            </div>
          </div>

          {/* Dynamic JSONB Spec Builder */}
          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Dynamic JSONB Specifications</h3>
                <p className="text-xs text-slate-500">
                  Pre-populated from category spec_template; add custom attribute keys as needed.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSpecRows((prev) => [...prev, { key: '', value: '' }])}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Custom Spec</span>
              </Button>
            </div>

            <div className="space-y-2">
              {specRows.map((row, index) => (
                <div key={index} className="flex items-center gap-2">
                  <Input
                    value={row.key}
                    onChange={(e) =>
                      setSpecRows((prev) =>
                        prev.map((r, i) => (i === index ? { ...r, key: e.target.value } : r))
                      )
                    }
                    placeholder="Spec Key (e.g. Voltage)"
                    className="w-1/3 text-xs font-medium"
                  />
                  <Input
                    value={row.value}
                    onChange={(e) =>
                      setSpecRows((prev) =>
                        prev.map((r, i) => (i === index ? { ...r, value: e.target.value } : r))
                      )
                    }
                    placeholder="Value (e.g. 12V)"
                    className="flex-1 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setSpecRows((prev) => prev.filter((_, i) => i !== index))}
                    className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                    aria-label="Remove spec row"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* OEM & Aftermarket Cross-Reference Tag Input */}
          <div className="space-y-3 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">OEM &amp; Aftermarket Cross-References</h3>
            <div className="flex flex-wrap gap-2">
              <Input
                value={newRefBrand}
                onChange={(e) => setNewRefBrand(e.target.value)}
                placeholder="Brand (e.g. Honda OEM)"
                className="w-44 text-xs"
              />
              <Input
                value={newRefNumber}
                onChange={(e) => setNewRefNumber(e.target.value.toUpperCase())}
                placeholder="Interchange # (e.g. 31100-5AA-A01)"
                className="flex-1 min-w-[180px] text-xs font-mono"
              />
              <Button type="button" variant="outline" size="sm" onClick={handleAddCrossRef}>
                <Plus className="h-3.5 w-3.5" />
                <span>Add Reference</span>
              </Button>
            </div>

            {crossRefs.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {crossRefs.map((ref, idx) => (
                  <div
                    key={idx}
                    className="inline-flex items-center gap-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs"
                  >
                    <span className="text-slate-600">{ref.brand_name}:</span>
                    <span className="font-mono font-semibold text-slate-900">{ref.reference_number}</span>
                    <button
                      type="button"
                      onClick={() => setCrossRefs((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Remove reference"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Vehicle Fitment Assigner */}
          {fitmentType === 'vehicle_specific' && (
            <div className="space-y-3 border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Vehicle Fitment Assigner ({Object.keys(selectedFitments).length} selected)
                </h3>
                <Input
                  value={vehicleSearch}
                  onChange={(e) => setVehicleSearch(e.target.value)}
                  placeholder="Filter vehicles..."
                  className="h-8 w-56 text-xs"
                />
              </div>

              <div className="max-h-52 overflow-y-auto rounded-md border border-slate-200 divide-y divide-slate-200">
                {filteredVehicles.map((v) => {
                  const isChecked = v.id in selectedFitments;
                  return (
                    <div key={v.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2">
                      <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer">
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={(checked) => toggleVehicleFitment(v.id, checked === true)}
                        />
                        <span>{formatVehicleLabel(v)}</span>
                      </label>

                      {isChecked && (
                        <Input
                          value={selectedFitments[v.id] ?? ''}
                          onChange={(e) =>
                            setSelectedFitments((prev) => ({ ...prev, [v.id]: e.target.value }))
                          }
                          placeholder="Optional fitment note (e.g. Front Axle Only)"
                          className="h-7 sm:w-64 text-xs"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving Product...' : editingProduct ? 'Save Changes' : 'Create Product'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
