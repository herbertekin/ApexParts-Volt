import React, { useState } from 'react';
import Papa from 'papaparse';
import { CheckCircle2, Download, FileSpreadsheet, Upload, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/src/components/ui/button';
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
import { formatUsd, slugify } from '@/src/lib/utils';
import type { ProductFormPayload, ProductSpecs } from '@/src/types/database';

const CsvRowSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters'),
  sku: z.string().min(2, 'SKU is required'),
  mpn: z.string().min(2, 'MPN is required'),
  brand: z.string().min(1, 'Brand is required'),
  category_slug: z.string().min(1, 'category_slug is required'),
  price_usd: z.coerce.number().nonnegative('Price must be >= 0'),
  cost_usd: z.coerce.number().nonnegative().default(0),
  stock_qty: z.coerce.number().int().nonnegative('Stock qty must be >= 0'),
  weight_lbs: z.coerce.number().nonnegative().default(1),
  fitment_type: z.enum(['vehicle_specific', 'universal']).default('universal'),
  core_charge_usd: z.coerce.number().nonnegative().default(0),
  is_hazmat: z
    .string()
    .optional()
    .transform((v) => v?.toLowerCase() === 'true' || v === '1'),
  specs_json: z.string().optional().default('{}'),
  description: z.string().optional().default(''),
});

interface ParsedCsvPreview {
  rowIndex: number;
  sku: string;
  title: string;
  priceUsd: number;
  valid: boolean;
  error: string | null;
  payload: ProductFormPayload | null;
}

const SAMPLE_CSV = `title,sku,mpn,brand,category_slug,price_usd,cost_usd,stock_qty,weight_lbs,fitment_type,core_charge_usd,is_hazmat,specs_json,description
"Littelfuse Heavy-Duty MEGA 250A Bolt-Down Fuse Block","APV-ELC-250F","02981028-KIT","Littelfuse","dc-power-relays",34.95,16.00,40,0.45,"universal",0,false,"{""Input Voltage"":""12-32V DC"",""Amperage"":""250A"",""IP Rating"":""IP66 Splashproof""}","High-current bolt-down fuse distribution block for dual-battery and winch feeds."
"Denso Iridium TT Spark Plug 4-Pack","APV-IGN-4702","IK20TT-4PK","Denso","ignition-sensors",52.00,28.50,32,0.55,"universal",0,false,"{""Voltage"":""12V"",""Resistance"":""5000 Ohm"",""Connector Type"":""SAE Terminal""}","Twin-tip iridium spark plug service pack for high-compression gasoline engines."`;

export function AdminImportPage(): React.ReactElement {
  const { categories, refreshCatalog } = useStore();
  const [previews, setPreviews] = useState<ParsedCsvPreview[]>([]);
  const [importing, setImporting] = useState(false);

  const handleDownloadSample = (): void => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'apexparts_bulk_import_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));
        const rows: ParsedCsvPreview[] = results.data.map((raw, idx) => {
          const parsed = CsvRowSchema.safeParse(raw);
          if (!parsed.success) {
            return {
              rowIndex: idx + 1,
              sku: raw.sku ?? 'UNKNOWN',
              title: raw.title ?? 'Invalid row',
              priceUsd: 0,
              valid: false,
              error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
              payload: null,
            };
          }

          const data = parsed.data;
          const cat = categoryBySlug.get(data.category_slug);
          if (!cat) {
            return {
              rowIndex: idx + 1,
              sku: data.sku,
              title: data.title,
              priceUsd: data.price_usd,
              valid: false,
              error: `Unknown category_slug "${data.category_slug}"`,
              payload: null,
            };
          }

          let specsObj: ProductSpecs = {};
          try {
            const rawSpecs: unknown = JSON.parse(data.specs_json || '{}');
            if (rawSpecs && typeof rawSpecs === 'object' && !Array.isArray(rawSpecs)) {
              specsObj = rawSpecs as ProductSpecs;
            }
          } catch {
            return {
              rowIndex: idx + 1,
              sku: data.sku,
              title: data.title,
              priceUsd: data.price_usd,
              valid: false,
              error: 'Invalid JSON in specs_json column',
              payload: null,
            };
          }

          return {
            rowIndex: idx + 1,
            sku: data.sku.toUpperCase(),
            title: data.title,
            priceUsd: data.price_usd,
            valid: true,
            error: null,
            payload: {
              title: data.title,
              slug: slugify(`${data.title}-${data.sku}`),
              sku: data.sku.toUpperCase(),
              mpn: data.mpn.toUpperCase(),
              brand: data.brand,
              category_id: cat.id,
              price_usd: data.price_usd,
              cost_usd: data.cost_usd,
              stock_qty: data.stock_qty,
              weight_lbs: data.weight_lbs,
              fitment_type: data.fitment_type,
              core_charge_usd: data.core_charge_usd,
              is_hazmat: data.is_hazmat,
              specs: specsObj,
              image_url: '/src/assets/images/part_dc_converter_electronics_1795796191540.jpg',
              description: data.description,
              cross_references: [],
              fitments: [],
            },
          };
        });

        setPreviews(rows);
      },
      error: (err) => {
        toast.error(`CSV parse error: ${err.message}`);
      },
    });
  };

  const validPayloads = previews
    .filter((p): p is ParsedCsvPreview & { payload: ProductFormPayload } => p.valid && p.payload !== null)
    .map((p) => p.payload);

  const handleBatchUpsert = async (): Promise<void> => {
    if (validPayloads.length === 0) return;
    setImporting(true);
    try {
      const count = await dataService.batchUpsertProducts(validPayloads);
      await refreshCatalog();
      toast.success(`Imported / upserted ${count} products into catalog`);
      setPreviews([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Batch import failed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Bulk CSV Product Importer
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload a supplier catalog CSV for row-by-row Zod schema validation and batch upsert by SKU.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={handleDownloadSample}>
          <Download className="h-4 w-4" />
          <span>Download CSV Template</span>
        </Button>
      </div>

      {/* Upload Dropzone */}
      <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center space-y-3">
        <FileSpreadsheet className="mx-auto h-9 w-9 text-slate-400" />
        <div>
          <p className="text-sm font-semibold text-slate-900">Select a CSV catalog file</p>
          <p className="text-xs text-slate-500 mt-1">
            Validates SKU, MPN, category_slug, numeric USD pricing, hazmat boolean, and JSONB specs.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer">
          <Upload className="h-4 w-4" />
          <span>Choose CSV File</span>
          <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
        </label>
      </div>

      {previews.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-mono text-slate-700">
              Parsed {previews.length} row(s) · {validPayloads.length} valid ·{' '}
              {previews.length - validPayloads.length} error(s)
            </div>
            <Button
              type="button"
              disabled={validPayloads.length === 0 || importing}
              onClick={() => void handleBatchUpsert()}
            >
              {importing ? 'Upserting...' : `Upsert ${validPayloads.length} Valid Products`}
            </Button>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Row</TableHead>
                  <TableHead>Validation</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {previews.map((row) => (
                  <TableRow key={row.rowIndex}>
                    <TableCell className="font-mono text-xs">{row.rowIndex}</TableCell>
                    <TableCell>
                      {row.valid ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Valid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600">
                          <XCircle className="h-3.5 w-3.5" />
                          Error
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold">{row.sku}</TableCell>
                    <TableCell className="text-xs">{row.title}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums text-xs">
                      {formatUsd(row.priceUsd)}
                    </TableCell>
                    <TableCell className="text-xs text-red-600">
                      {row.error ?? 'Ready for batch upsert'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  );
}
