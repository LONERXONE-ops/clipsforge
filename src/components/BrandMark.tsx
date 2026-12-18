import React from 'react';
import logoWhite from '../assets/logo-white.png';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Renders the crisp transparent uploaded Cliforge "clip" mark inside a pure CSS
 * solid Royal Dark Blue rounded container — zero double-rounded edge clipping at any DPI.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ size = 'md' }) => {
  const box =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl p-1.5'
      : size === 'lg'
        ? 'w-14 h-14 rounded-2xl p-2.5'
        : 'w-10 h-10 rounded-xl p-2';

  return (
    <div
      className={`${box} bg-[#172554] border border-[#1d4ed8] flex items-center justify-center shrink-0 select-none`}
    >
      <img
        src={logoWhite}
        alt="Cliforge"
        className="w-full h-full object-contain pointer-events-none"
      />
    </div>
  );
};
