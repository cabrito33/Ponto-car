'use client';

import React, { createContext, useContext } from 'react';

const BrandSurfaceContext = createContext<boolean>(false);

export const useBrandSurface = () => useContext(BrandSurfaceContext);

interface BrandSurfaceProps {
  children: React.ReactNode;
  isBrand?: boolean;
  className?: string;
  as?: 'div' | 'section' | 'article' | 'aside';
  [key: string]: any;
}

export function BrandSurface({
  children,
  isBrand = true,
  className = '',
  as: Component = 'div',
  ...props
}: BrandSurfaceProps) {
  return (
    <BrandSurfaceContext.Provider value={isBrand}>
      <Component className={className} {...props}>
        {children}
      </Component>
    </BrandSurfaceContext.Provider>
  );
}
