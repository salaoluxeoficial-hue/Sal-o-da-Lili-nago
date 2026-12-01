import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { ImageAdjustment } from '../types/salon';

interface ImageWithFallbackProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  adjustment?: ImageAdjustment;
}

export function getAdjustmentClasses(adjustment?: ImageAdjustment): string {
  if (!adjustment) return 'object-cover object-center';
  const fitClass = adjustment.fit === 'contain' ? 'object-contain' : 'object-cover';
  const posClass =
    adjustment.position === 'top'
      ? 'object-top'
      : adjustment.position === 'bottom'
        ? 'object-bottom'
        : 'object-center';
  return `${fitClass} ${posClass}`;
}

export const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle,
  adjustment,
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`bg-gradient-to-br from-[#1f1914] via-zinc-900 to-black border border-[#e5c484]/20 flex flex-col items-center justify-center p-4 text-center ${className}`}
      >
        <Sparkles className="w-6 h-6 text-[#e5c484] mb-2" />
        <span className="text-xs font-serif text-[#dfd0c3]">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  const adjClasses = adjustment ? getAdjustmentClasses(adjustment) : '';

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`${className} ${adjClasses}`.trim()}
    />
  );
};
