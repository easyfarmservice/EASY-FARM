'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { MapPin, ChevronDown, X, CheckCircle2, Map } from 'lucide-react';
import dynamic from 'next/dynamic';
import type { LocationValidationResult } from '@/components/checkout/DeliveryMapPicker';
import { EasyFarmLoader } from '@/components/ui/EasyFarmLoader';
import { formatNearText, isBadPlaceLabel, sanitizePlaceName } from '@/lib/location/sanitize-place';

const DeliveryMapPicker = dynamic(
  () => import('@/components/checkout/DeliveryMapPicker').then((mod) => mod.DeliveryMapPicker),
  {
    ssr: false,
    loading: () => (
      <div className="h-[280px] sm:h-[320px] w-full rounded-2xl bg-slate-50 border border-slate-200 flex flex-col items-center justify-center">
        <EasyFarmLoader size="sm" text="Loading delivery map..." />
      </div>
    ),
  }
);

const STORAGE_KEY = 'easyfarm_selected_location';
const LAST_FETCH_KEY = 'easyfarm_last_location_fetch';

export interface SelectedLocation {
  community: string;
  area: string;
  pincode: string;
  lat?: number;
  lng?: number;
  isServiceable?: boolean;
  nearText?: string;
  setAt: number;
}

// ── Auto Fetch Device Location Helper ─────────────────────────────────────────
export async function fetchDeviceLocation(): Promise<SelectedLocation | null> {
  if (typeof window === 'undefined' || !navigator.geolocation) {
    return null;
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;

          // 1. Authoritative check
          let isServiceable = false;
          let zoneName = 'Ghatkesar & Pocharam, Hyderabad (Active)';
          let areaName = 'Ghatkesar & Pocharam, Hyderabad (Active)';
          let pincode = '500088';
          let nearText = 'Near Pocharam & Ghatkesar';

          try {
            const checkRes = await fetch('/api/delivery/check', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ latitude, longitude }),
            });
            if (checkRes.ok) {
              const checkData = await checkRes.json();
              isServiceable = Boolean(checkData.available);
              if (checkData.zone_name) zoneName = checkData.zone_name;
              if (checkData.area_name) areaName = checkData.area_name;
            }
          } catch (e) {
            console.warn('Check API fallback during auto-fetch:', e);
          }

          // 2. Reverse geocode for exact place, locality, pincode, and nearText
          try {
            const geoRes = await fetch('/api/delivery/reverse-geocode', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ latitude, longitude }),
            });
            if (geoRes.ok) {
              const geo = await geoRes.json();
              if (geo.success) {
                if (geo.placeName && geo.placeName !== 'Pinned Location') {
                  areaName = geo.placeName;
                }
                if (geo.locality || geo.mandal) {
                  zoneName = geo.locality || geo.mandal;
                }
                if (geo.pincode) {
                  pincode = geo.pincode;
                }
                if (geo.nearText) {
                  nearText = geo.nearText;
                }
              }
            }
          } catch (e) {
            console.warn('Reverse geocode fallback during auto-fetch:', e);
          }

          const safeArea = sanitizePlaceName(areaName, zoneName || 'Current Area');
          if (!nearText || isBadPlaceLabel(nearText) || nearText === 'Near Pocharam & Ghatkesar') {
            nearText = formatNearText(safeArea, 'Current Area');
          }

          const loc: SelectedLocation = {
            community: safeArea,
            area: zoneName || 'Hyderabad',
            pincode,
            lat: latitude,
            lng: longitude,
            isServiceable,
            nearText,
            setAt: Date.now(),
          };

          saveLocation(loc);
          localStorage.setItem(LAST_FETCH_KEY, String(Date.now()));
          window.dispatchEvent(new CustomEvent('easyfarm-location-changed', { detail: loc }));
          resolve(loc);
        } catch (err) {
          console.error('Failed to resolve device location:', err);
          resolve(null);
        }
      },
      (err) => {
        console.log('Device location auto-fetch skipped/denied:', err.message);
        resolve(null);
      },
      { timeout: 8000, enableHighAccuracy: true, maximumAge: 120000 }
    );
  });
}

// ── Hook — use anywhere to read selected location ────────────────────────────
export function useSelectedLocation() {
  const [location, setLocation] = useState<SelectedLocation | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) setLocation(JSON.parse(stored));
    } catch { }

    const handleLocationChange = (e: any) => {
      if (e.detail) setLocation(e.detail);
    };

    window.addEventListener('easyfarm-location-changed', handleLocationChange);
    return () => window.removeEventListener('easyfarm-location-changed', handleLocationChange);
  }, []);

  return location;
}

// ── Save helper ───────────────────────────────────────────────────────────────
function saveLocation(loc: SelectedLocation) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
}

// ── Main Modal Component ──────────────────────────────────────────────────────
export function LocationPickerModal({ onClose, onSelect }: {
  onClose?: () => void;
  onSelect?: (loc: SelectedLocation) => void;
}) {
  const [selectedMapLoc, setSelectedMapLoc] = useState<LocationValidationResult | null>(null);
  const [initialCoords, setInitialCoords] = useState<{ lat: number; lng: number }>({
    lat: 17.4475,
    lng: 78.6534,
  });

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
          setInitialCoords({ lat: parsed.lat, lng: parsed.lng });
        }
      }
    } catch { }
  }, []);

  const handleConfirmMapLocation = () => {
    if (!selectedMapLoc) return;
    const cleanPlace = sanitizePlaceName(
      selectedMapLoc.placeName || selectedMapLoc.locality || selectedMapLoc.communityName || selectedMapLoc.areaName,
      'Current Area'
    );
    const loc: SelectedLocation = {
      community: cleanPlace,
      area: selectedMapLoc.locality || selectedMapLoc.zoneName || 'Hyderabad',
      pincode: selectedMapLoc.pincode || '500088',
      lat: selectedMapLoc.lat,
      lng: selectedMapLoc.lng,
      isServiceable: selectedMapLoc.isServiceable,
      nearText: formatNearText(cleanPlace, 'Current Area'),
      setAt: Date.now(),
    };
    saveLocation(loc);
    localStorage.setItem(LAST_FETCH_KEY, String(Date.now()));
    window.dispatchEvent(new CustomEvent('easyfarm-location-changed', { detail: loc }));
    onSelect?.(loc);
    onClose?.();
  };

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const modalContent = (
    <div className="fixed inset-0 z-[90] flex items-stretch sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white w-full h-[100dvh] sm:h-auto sm:max-w-xl md:max-w-2xl rounded-none sm:rounded-3xl shadow-2xl overflow-hidden animate-in fade-in duration-200 flex flex-col sm:max-h-[90vh]">

        {/* HEADER */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4 text-emerald-700" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900">Choose delivery location</h2>
              <p className="text-[11px] text-emerald-800 font-bold">Pin or search your location on Maps</p>
            </div>
          </div>
          {onClose && (
            <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-100 text-slate-400 transition" aria-label="Close">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* LOCATION HEADER */}
        <div className="px-5 pt-3 pb-1 shrink-0">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-900">
            <Map className="w-3.5 h-3.5 text-emerald-700" />
            <span>Maps</span>
          </div>
        </div>

        {/* BODY */}
        <div className="px-4 sm:px-5 py-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 overflow-y-auto flex-1">
          <div className="space-y-3 pb-2">
            <DeliveryMapPicker
              initialLat={initialCoords.lat}
              initialLng={initialCoords.lng}
              onLocationChange={(res) => setSelectedMapLoc(res)}
            />

            {/* CONFIRM BUTTON */}
            {selectedMapLoc && (
              <div className="pt-1">
                {selectedMapLoc.isServiceable ? (
                  <button
                    type="button"
                    onClick={handleConfirmMapLocation}
                    className="w-full py-3.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-sm shadow-md transition flex items-center justify-center gap-2 min-h-[46px]"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                    <span>Deliver to {sanitizePlaceName(selectedMapLoc.communityName || selectedMapLoc.placeName, 'Selected Location')}</span>
                  </button>
                ) : (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-center space-y-1">
                    <p className="text-xs font-bold text-amber-900">
                      Not Serviceable
                    </p>
                    <p className="text-[11px] text-amber-700">
                      Move the pin inside the green highlighted area on the map or join the waitlist.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (!mounted || typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
}

// ── Location Picker Trigger (shown in Header) ─────────────────────────────────
export function LocationPickerTrigger({
  variant = 'default',
  className = '',
}: {
  variant?: 'default' | 'bar';
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [location, setLocation] = useState<SelectedLocation | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);

  useEffect(() => {
    let hadBadCachedLocation = false;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        const rawLabel = parsed?.nearText || parsed?.community || '';
        const isGenericDefault =
          /^(Near\s+)?(Pocharam\s*&\s*Ghatkesar|Singapore Township,\s*Pocharam|Ghatkesar\s*&\s*Pocharam.*|Pinned Location|Current Area)$/i.test(
            rawLabel.trim()
          );
        if (isBadPlaceLabel(rawLabel) || isGenericDefault) {
          hadBadCachedLocation = true;
          const fallbackArea = sanitizePlaceName(parsed?.area, 'Pocharam & Ghatkesar');
          const sanitized = {
            ...parsed,
            community: fallbackArea,
            nearText: formatNearText(parsed?.community || parsed?.area, fallbackArea),
          };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
          localStorage.removeItem(LAST_FETCH_KEY);
          setLocation(sanitized);
        } else {
          setLocation(parsed);
        }
      }
    } catch { }

    // Automatically fetch exact device location on mount if not fetched in last 5 mins or generic fallback
    const autoFetch = async () => {
      try {
        const lastFetch = localStorage.getItem(LAST_FETCH_KEY);
        const now = Date.now();
        if (hadBadCachedLocation || !lastFetch || now - Number(lastFetch) > 300000 || !localStorage.getItem(STORAGE_KEY)) {
          setIsDetecting(true);
          const detected = await fetchDeviceLocation();
          if (detected) {
            setLocation(detected);
          }
          setIsDetecting(false);
        }
      } catch {
        setIsDetecting(false);
      }
    };

    autoFetch();

    const handleLocationChange = (e: any) => {
      if (e.detail) setLocation(e.detail);
    };

    window.addEventListener('easyfarm-location-changed', handleLocationChange);
    return () => window.removeEventListener('easyfarm-location-changed', handleLocationChange);
  }, []);

  let displayLocationText = 'Near Pocharam & Ghatkesar';
  if (location) {
    const raw = location.nearText || location.community || location.area || '';
    if (raw) {
      displayLocationText = formatNearText(raw, sanitizePlaceName(location.area, 'Pocharam & Ghatkesar'));
    }
  }

  if (variant === 'bar') {
    return (
      <>
        <button
          onClick={() => setOpen(true)}
          className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100/90 border border-emerald-200/90 text-left transition ${className}`}
          aria-label="Change delivery location"
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className={`w-5 h-5 rounded-full bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-2xs ${isDetecting ? 'animate-pulse' : ''}`}>
              <MapPin className="w-3 h-3 text-white" />
            </div>
            <div className="flex items-center gap-1.5 min-w-0 text-xs">
              <span className="text-[10px] font-black text-emerald-800 uppercase tracking-wider shrink-0">
                {isDetecting ? 'Locating...' : 'Deliver to:'}
              </span>
              <span className="font-bold text-slate-900 truncate">
                {displayLocationText}
              </span>
            </div>
          </div>
          <ChevronDown className="w-3.5 h-3.5 text-emerald-800 shrink-0 ml-1.5" />
        </button>

        {open && (
          <LocationPickerModal
            onClose={() => setOpen(false)}
            onSelect={(loc) => { setLocation(loc); setOpen(false); }}
          />
        )}
      </>
    );
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50/90 hover:bg-emerald-100/90 border border-emerald-200/90 text-left transition shrink-0 group ${className}`}
        aria-label="Change delivery location"
      >
        <div className={`w-6 h-6 rounded-full bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-2xs ${isDetecting ? 'animate-pulse' : ''}`}>
          <MapPin className="w-3.5 h-3.5 text-white" />
        </div>
        <div className="flex flex-col min-w-0 pr-0.5">
          <span className="text-[9px] font-black text-emerald-800 uppercase tracking-wider leading-none">
            {isDetecting ? 'Locating...' : 'Deliver to'}
          </span>
          <span className="text-xs font-bold text-slate-800 truncate group-hover:text-emerald-900 leading-tight mt-0.5 max-w-[150px] lg:max-w-[200px] xl:max-w-[260px]">
            {displayLocationText}
          </span>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-slate-500 group-hover:text-emerald-800 shrink-0" />
      </button>

      {open && (
        <LocationPickerModal
          onClose={() => setOpen(false)}
          onSelect={(loc) => { setLocation(loc); setOpen(false); }}
        />
      )}
    </>
  );
}
