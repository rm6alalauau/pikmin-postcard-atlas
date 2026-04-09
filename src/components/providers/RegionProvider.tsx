'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { ALL_REGIONS, detectNearestRegion, type Region } from '@/lib/regions';

interface RegionContextType {
  region: string; // region code, e.g. 'TW', 'JP'
  setRegion: (code: string) => void;
  currentRegion: Region;
  allRegions: Region[];
}

const defaultRegion = ALL_REGIONS[0]; // TW

const RegionContext = createContext<RegionContextType>({
  region: 'TW',
  setRegion: () => {},
  currentRegion: defaultRegion,
  allRegions: ALL_REGIONS,
});

export const useRegion = () => useContext(RegionContext);

const STORAGE_KEY = 'pikmin-region';

export default function RegionProvider({ children }: { children: React.ReactNode }) {
  const [region, setRegionState] = useState<string>('TW');

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && ALL_REGIONS.some(r => r.code === saved)) {
      setRegionState(saved);
    } else {
      // 嘗試用 GPS 自動偵測
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const detected = detectNearestRegion(pos.coords.latitude, pos.coords.longitude);
            setRegionState(detected);
            localStorage.setItem(STORAGE_KEY, detected);
          },
          () => {
            // GPS 失敗，維持預設 TW
          },
          { enableHighAccuracy: false, timeout: 5000 }
        );
      }
    }
  }, []);

  const setRegion = useCallback((code: string) => {
    setRegionState(code);
    localStorage.setItem(STORAGE_KEY, code);
  }, []);

  const currentRegion = ALL_REGIONS.find(r => r.code === region) || defaultRegion;

  return (
    <RegionContext.Provider value={{ region, setRegion, currentRegion, allRegions: ALL_REGIONS }}>
      {children}
    </RegionContext.Provider>
  );
}
