import React, { useMemo, useState } from 'react';
import { Car, CheckCircle2, RotateCcw, Search, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/src/components/ui/dialog';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { useStore } from '@/src/context/StoreContext';
import { dataService } from '@/src/lib/dataService';
import { formatVehicleLabel } from '@/src/lib/utils';
import type { NhtsaDecodedVehicle } from '@/src/types/database';

const SAMPLE_VINS: Array<{ label: string; vin: string }> = [
  { label: '2021 Honda Civic', vin: '19XFC1F35ME000123' },
  { label: '2020 Ford F-150', vin: '1FTFW1E84LFA00123' },
  { label: '2019 Toyota Camry', vin: '4T1B11HK2KU000123' },
];

export function GarageBar(): React.ReactElement {
  const { vehicles, activeVehicle, setActiveVehicle } = useStore();

  const [selectedYear, setSelectedYear] = useState<string>('');
  const [selectedMake, setSelectedMake] = useState<string>('');
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');

  const [vinOpen, setVinOpen] = useState(false);
  const [vinInput, setVinInput] = useState('');
  const [vinLoading, setVinLoading] = useState(false);
  const [vinError, setVinError] = useState<string | null>(null);
  const [decodedPreview, setDecodedPreview] = useState<NhtsaDecodedVehicle | null>(null);

  const years = useMemo(
    () => Array.from(new Set(vehicles.map((v) => v.year))).sort((a, b) => b - a),
    [vehicles]
  );

  const makes = useMemo(() => {
    const filtered = selectedYear
      ? vehicles.filter((v) => v.year === Number(selectedYear))
      : vehicles;
    return Array.from(new Set(filtered.map((v) => v.make))).sort();
  }, [vehicles, selectedYear]);

  const models = useMemo(() => {
    const filtered = vehicles.filter(
      (v) =>
        (!selectedYear || v.year === Number(selectedYear)) &&
        (!selectedMake || v.make === selectedMake)
    );
    return Array.from(new Set(filtered.map((v) => v.model))).sort();
  }, [vehicles, selectedYear, selectedMake]);

  const trims = useMemo(() => {
    return vehicles.filter(
      (v) =>
        (!selectedYear || v.year === Number(selectedYear)) &&
        (!selectedMake || v.make === selectedMake) &&
        (!selectedModel || v.model === selectedModel)
    );
  }, [vehicles, selectedYear, selectedMake, selectedModel]);

  const handleYearChange = (val: string): void => {
    setSelectedYear(val);
    setSelectedMake('');
    setSelectedModel('');
    setSelectedVehicleId('');
  };

  const handleMakeChange = (val: string): void => {
    setSelectedMake(val);
    setSelectedModel('');
    setSelectedVehicleId('');
  };

  const handleModelChange = (val: string): void => {
    setSelectedModel(val);
    const matching = vehicles.filter(
      (v) =>
        v.year === Number(selectedYear) && v.make === selectedMake && v.model === val
    );
    if (matching.length === 1) {
      setSelectedVehicleId(matching[0].id);
      void setActiveVehicle(matching[0]);
    } else {
      setSelectedVehicleId('');
    }
  };

  const handleTrimChange = (vehicleId: string): void => {
    setSelectedVehicleId(vehicleId);
    const found = vehicles.find((v) => v.id === vehicleId) ?? null;
    if (found) {
      void setActiveVehicle(found);
    }
  };

  const handleClear = (): void => {
    setSelectedYear('');
    setSelectedMake('');
    setSelectedModel('');
    setSelectedVehicleId('');
    void setActiveVehicle(null);
  };

  const handleDecodeVin = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setVinError(null);
    setDecodedPreview(null);
    const cleaned = vinInput.trim().toUpperCase();
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(cleaned)) {
      setVinError('Enter a valid 17-character alphanumeric VIN (excluding I, O, Q).');
      return;
    }

    setVinLoading(true);
    try {
      const { decoded, matchedVehicle } = await dataService.decodeVinAndMatchVehicle(
        cleaned,
        vehicles
      );
      setDecodedPreview(decoded);
      if (matchedVehicle) {
        await setActiveVehicle(matchedVehicle);
        setSelectedYear(String(matchedVehicle.year));
        setSelectedMake(matchedVehicle.make);
        setSelectedModel(matchedVehicle.model);
        setSelectedVehicleId(matchedVehicle.id);
        setVinOpen(false);
      } else {
        toast.warning(
          `Decoded ${decoded.year} ${decoded.make} ${decoded.model}, which is not yet stocked in the catalog.`
        );
      }
    } catch (err) {
      setVinError(err instanceof Error ? err.message : 'Unable to decode VIN.');
    } finally {
      setVinLoading(false);
    }
  };

  return (
    <div className="md:sticky md:top-16 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0">
            <Car className="h-4 w-4 text-slate-600" />
            <span>My Garage</span>
          </div>

          {activeVehicle ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span className="truncate max-w-[340px]">{formatVehicleLabel(activeVehicle)}</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClear}
                className="h-8 px-2.5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Clear Vehicle</span>
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select Vehicle Year"
                value={selectedYear}
                onChange={(e) => handleYearChange(e.target.value)}
                className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="">Year</option>
                {years.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>

              <select
                aria-label="Select Vehicle Make"
                value={selectedMake}
                disabled={!selectedYear}
                onChange={(e) => handleMakeChange(e.target.value)}
                className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="">Make</option>
                {makes.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                aria-label="Select Vehicle Model"
                value={selectedModel}
                disabled={!selectedMake}
                onChange={(e) => handleModelChange(e.target.value)}
                className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="">Model</option>
                {models.map((mod) => (
                  <option key={mod} value={mod}>
                    {mod}
                  </option>
                ))}
              </select>

              <select
                aria-label="Select Submodel and Engine"
                value={selectedVehicleId}
                disabled={!selectedModel}
                onChange={(e) => handleTrimChange(e.target.value)}
                className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 max-w-[240px]"
              >
                <option value="">Submodel / Engine</option>
                {trims.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.submodel} · {v.engine}
                  </option>
                ))}
              </select>
            </div>
          )}

          <Dialog open={vinOpen} onOpenChange={setVinOpen}>
            <DialogTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="h-8 px-3 text-xs">
                <Search className="h-3.5 w-3.5" />
                <span>Decode 17-Digit VIN</span>
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>US NHTSA VIN Decoder</DialogTitle>
                <DialogDescription>
                  Enter a 17-character Vehicle Identification Number to query the US NHTSA vPIC database and match fitment.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleDecodeVin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="vin-input">17-Digit VIN</Label>
                  <Input
                    id="vin-input"
                    value={vinInput}
                    onChange={(e) => setVinInput(e.target.value.toUpperCase())}
                    placeholder="e.g. 1FTFW1E84LFA00123"
                    maxLength={17}
                    className="font-mono uppercase tracking-wider"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-slate-500 block">Quick test VINs:</span>
                  <div className="flex flex-wrap gap-2">
                    {SAMPLE_VINS.map((sample) => (
                      <button
                        key={sample.vin}
                        type="button"
                        onClick={() => setVinInput(sample.vin)}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-mono text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>
                </div>

                {vinError && (
                  <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
                    <span>{vinError}</span>
                  </div>
                )}

                {decodedPreview && (
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                    <div className="font-semibold text-slate-900">
                      Decoded: {decodedPreview.year} {decodedPreview.make} {decodedPreview.model}
                    </div>
                    <div className="text-slate-600 font-mono">
                      Trim: {decodedPreview.submodel} · Engine: {decodedPreview.engine}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setVinOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={vinLoading}>
                    {vinLoading ? 'Decoding VIN...' : 'Decode & Match Vehicle'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </div>
  );
}
