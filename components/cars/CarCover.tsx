'use client';

import Image from 'next/image';
import { useState } from 'react';
import type { CarPhoto } from '@/lib/types';
import { CarPhotoPlaceholder } from './CarPhotoPlaceholder';

type CoverSource = {
  marca: string; modelo: string; versao?: string; imagemAlt?: string;
  imagens: string[]; fotos?: CarPhoto[];
};

export function CarCover({ car, demo, sizes, className }: {
  car: CoverSource; demo: boolean; sizes: string; className: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const cover = car.fotos?.[0];
  const src = cover?.thumbnail ?? cover?.src ?? car.imagens[0];
  if (!src || src === failedSrc) return <CarPhotoPlaceholder label="Sem fotografia" />;
  const alt = cover?.alt || car.imagemAlt || [car.marca, car.modelo, car.versao].filter(Boolean).join(' ');
  return <Image src={src} alt={alt} fill unoptimized={!demo} sizes={sizes} className={className} onError={() => setFailedSrc(src)} />;
}
