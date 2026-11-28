import React, { useState } from 'react';
import { Wrench } from 'lucide-react';
import { cn, sanitizeImageUrl } from '@/src/lib/utils';

interface ProductImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
}

export function ProductImage({ src, alt, className }: ProductImageProps): React.ReactElement {
  const [hasError, setHasError] = useState(false);
  const safeUrl = sanitizeImageUrl(src);

  if (!safeUrl || hasError) {
    return (
      <div
        className={cn(
          'flex h-full w-full flex-col items-center justify-center bg-slate-100 text-slate-400 p-4 text-center',
          className
        )}
      >
        <Wrench className="h-8 w-8 mb-2 stroke-[1.5]" />
        <span className="text-xs font-medium text-slate-500 line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={safeUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={cn('h-full w-full object-cover', className)}
    />
  );
}
