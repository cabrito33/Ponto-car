'use client';

import { useState } from 'react';
import type { Tables } from '@/lib/supabase/database.types';
import type { VehiclePhotosState } from '@/lib/photos/server-ops';
import { Editor } from './Editor';
import { PhotoManager } from './PhotoManager';

export function VehicleWorkspace({
  id,
  vehicle,
  features,
  selected,
  initialPhotos,
}: {
  id: string;
  vehicle: Tables<'vehicles'>;
  features: string[];
  selected: string[];
  initialPhotos: VehiclePhotosState;
}) {
  const [revision, setRevision] = useState(vehicle.revision);
  const [stale, setStale] = useState(initialPhotos.revision !== vehicle.revision);
  const [galleryLocked, setGalleryLocked] = useState(false);
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [vehicleDirty, setVehicleDirty] = useState(false);

  return (
    <>
      <Editor
        key={vehicle.id}
        id={id}
        vehicle={vehicle}
        features={features}
        selected={selected}
        revisionOverride={revision}
        saveBlocked={stale || galleryLocked}
        onSavingChange={setSavingVehicle}
        onDirtyChange={setVehicleDirty}
      />
      <PhotoManager
        vehicleId={id}
        vehicleTitle={`${vehicle.marca} ${vehicle.modelo}`}
        initialState={initialPhotos}
        vehicleDirty={vehicleDirty}
        savingVehicle={savingVehicle}
        stale={stale}
        onConflict={() => setStale(true)}
        onLockChange={setGalleryLocked}
        onRevisionChange={(base, next) => {
          setRevision(current => current === base ? next : current);
        }}
      />
    </>
  );
}
