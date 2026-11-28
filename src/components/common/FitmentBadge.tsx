import React from 'react';
import { CheckCircle2, HelpCircle, Info, XCircle } from 'lucide-react';
import { cn, evaluateProductFitment, formatVehicleShort } from '@/src/lib/utils';
import type { ProductWithRelations, Vehicle } from '@/src/types/database';

interface FitmentBadgeProps {
  product: ProductWithRelations;
  activeVehicle: Vehicle | null;
  compact?: boolean;
  onFilterCompatible?: () => void;
}

export function FitmentBadge({
  product,
  activeVehicle,
  compact = false,
  onFilterCompatible,
}: FitmentBadgeProps): React.ReactElement {
  const result = evaluateProductFitment(product, activeVehicle);

  if (result.status === 'guaranteed_fit' && activeVehicle) {
    return (
      <div
        className={cn(
          'rounded-md border border-emerald-200 bg-emerald-50 text-emerald-900',
          compact ? 'px-2.5 py-1.5 text-xs' : 'p-3 text-sm'
        )}
      >
        <div className="flex items-start gap-2 font-semibold">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
          <span>Guaranteed Fit for your {formatVehicleShort(activeVehicle)}</span>
        </div>
        {result.notes && (
          <p className={cn('text-emerald-800 mt-1 pl-6', compact ? 'text-[11px]' : 'text-xs')}>
            Fitment note: {result.notes}
          </p>
        )}
      </div>
    );
  }

  if (result.status === 'does_not_fit' && activeVehicle) {
    return (
      <div
        className={cn(
          'rounded-md border border-amber-300 bg-amber-50 text-amber-950',
          compact ? 'px-2.5 py-1.5 text-xs' : 'p-3 text-sm'
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 font-semibold">
            <XCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
            <span>Does NOT fit your {formatVehicleShort(activeVehicle)}</span>
          </div>
          {onFilterCompatible && (
            <button
              type="button"
              onClick={onFilterCompatible}
              className="text-xs font-semibold text-slate-900 underline underline-offset-2 hover:text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Show compatible parts
            </button>
          )}
        </div>
      </div>
    );
  }

  if (result.status === 'universal') {
    return (
      <div
        className={cn(
          'rounded-md border border-slate-200 bg-slate-100 text-slate-800',
          compact ? 'px-2.5 py-1.5 text-xs' : 'p-3 text-sm'
        )}
      >
        <div className="flex items-center gap-2 font-medium">
          <Info className="h-4 w-4 shrink-0 text-slate-600" />
          <span>Universal Fit — Verify Technical Specs</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'rounded-md border border-slate-200 bg-slate-50 text-slate-600',
        compact ? 'px-2.5 py-1.5 text-xs' : 'p-3 text-sm'
      )}
    >
      <div className="flex items-center gap-2">
        <HelpCircle className="h-4 w-4 shrink-0 text-slate-400" />
        <span>Select a vehicle in My Garage to verify fitment</span>
      </div>
    </div>
  );
}
