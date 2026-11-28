import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { FitmentCheckResult, ProductWithRelations, Vehicle } from '@/src/types/database';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function formatVehicleLabel(v: Vehicle): string {
  return `${v.year} ${v.make} ${v.model} ${v.submodel} (${v.engine})`;
}

export function formatVehicleShort(v: Vehicle): string {
  return `${v.year} ${v.make} ${v.model}`;
}

export function evaluateProductFitment(
  product: ProductWithRelations,
  activeVehicle: Vehicle | null
): FitmentCheckResult {
  if (product.fitment_type === 'universal') {
    return { status: 'universal' };
  }
  if (!activeVehicle) {
    return { status: 'no_vehicle' };
  }
  const match = product.fitments.find((f) => f.vehicle_id === activeVehicle.id);
  if (match) {
    return { status: 'guaranteed_fit', notes: match.fitment_notes };
  }
  return { status: 'does_not_fit' };
}

export function sanitizeImageUrl(url: string | undefined | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  return '';
}
