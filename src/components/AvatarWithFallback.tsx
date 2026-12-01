import React, { useEffect, useState } from 'react';
import { ImageAdjustment } from '../types/salon';
import { getAdjustmentClasses } from './ImageWithFallback';

interface AvatarWithFallbackProps {
  src?: string;
  alt: string;
  className?: string;
  sizeClass?: string;
  adjustment?: ImageAdjustment;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'L';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const AvatarWithFallback: React.FC<AvatarWithFallbackProps> = ({
  src,
  alt,
  className = '',
  sizeClass = 'w-11 h-11',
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
        className={`${sizeClass} rounded-xl bg-gradient-to-br from-[#27201a] via-[#181411] to-zinc-950 border border-[#e5c484]/30 flex items-center justify-center text-[#e5c484] font-serif text-sm font-semibold tracking-wider shrink-0 select-none ${className}`}
      >
        {getInitials(alt)}
      </div>
    );
  }

  const fitAndPos = adjustment ? getAdjustmentClasses(adjustment) : 'object-cover object-center';

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`${sizeClass} rounded-xl ${fitAndPos} border border-[#e5c484]/25 shrink-0 ${className}`}
    />
  );
};
