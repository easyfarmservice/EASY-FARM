import { NextRequest, NextResponse } from 'next/server';
import { SERVICEABLE_COMMUNITIES } from '@/lib/constants';
import {
  extractGooglePlaceInfo,
  formatNearText,
  isBadPlaceLabel,
  sanitizePlaceName,
  stripPlusCodesFromParts,
} from '@/lib/location/sanitize-place';

interface GeoCacheEntry {
  placeName: string;
  locality: string;
  mandal: string;
  pincode: string;
  fullAddress: string;
  shortName: string;
  nearText: string;
  timestamp: number;
}

// In-memory cache for fast reverse geocoding (stores up to 200 recent locations)
const geocodeCache = new Map<string, GeoCacheEntry>();

function getNearestKnownCommunity(lat: number, lng: number) {
  let closest = SERVICEABLE_COMMUNITIES[0];
  let minDistance = Infinity;

  for (const c of SERVICEABLE_COMMUNITIES) {
    const dLat = c.lat - lat;
    const dLng = c.lng - lng;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < minDistance) {
      minDistance = distSq;
      closest = c;
    }
  }

  // Tight threshold: roughly within ~250-300m (0.00008 distSq) to confirm door is inside this exact gated complex
  const isClose = minDistance < 0.00008;
  return { community: closest, isClose, distMeters: Math.round(Math.sqrt(minDistance) * 111000) };
}

export async function POST(req: NextRequest) {
  try {
    const { latitude, longitude } = await req.json();

    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
      return NextResponse.json(
        { success: false, error: 'Invalid coordinates' },
        { status: 400 }
      );
    }

    const cacheKey = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
    const cached = geocodeCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < 3600000) { // 1 hr cache
      return NextResponse.json({ success: true, ...cached });
    }

    const nearest = getNearestKnownCommunity(latitude, longitude);

    let placeName = nearest.isClose ? nearest.community.name : 'Target Location';
    let mandal = nearest.community.area || 'Ghatkesar mandal';
    let pincode = nearest.community.pincode || '500088';
    let fullAddress = `${placeName}, ${mandal}, ${pincode}`;

    // ── 1. Google Geocoding API (when enabled on Google Cloud) ────────────────
    const googleApiKey = process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (googleApiKey) {
      try {
        const gUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${googleApiKey}`;
        const gRes = await fetch(gUrl, { signal: AbortSignal.timeout(3000) });
        if (gRes.ok) {
          const gData = await gRes.json();
          if (gData.status === 'OK' && Array.isArray(gData.results) && gData.results.length > 0) {
            const gInfo = extractGooglePlaceInfo(gData.results);
            if (!isBadPlaceLabel(gInfo.placeName)) {
              const fallbackLabel = nearest.distMeters <= 1200 ? nearest.community.name : 'Current Area';
              placeName = sanitizePlaceName(gInfo.placeName, fallbackLabel);
              mandal = gInfo.mandal || nearest.community.area || 'Hyderabad';
              pincode = gInfo.pincode || nearest.community.pincode;
              fullAddress = gInfo.fullAddress || `${placeName}, ${mandal}`;

              const resObj: GeoCacheEntry = {
                placeName,
                locality: mandal,
                mandal,
                pincode,
                fullAddress,
                shortName: gInfo.shortName || `${placeName}, ${mandal}`,
                nearText: formatNearText(placeName, fallbackLabel),
                timestamp: Date.now(),
              };
              geocodeCache.set(cacheKey, resObj);
              return NextResponse.json({ success: true, ...resObj });
            }
          }
        }
      } catch (gErr) {
        // Fall back to high-resolution OpenStreetMap / BigDataCloud
      }
    }

    // ── 2. High-Resolution OpenStreetMap Geocoding ────────────────────────────

    let nominatimResolved = false;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);

      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'EasyFarmPlatform/1.0 (contact@easyfarm.in)',
          'Accept-Language': 'en',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        const data = await res.json();
        if (data && data.address) {
          const addr = data.address;

          // 1. Exact local landmark, colony, apartment, society, or neighborhood
          const rawSpecific =
            addr.neighbourhood ||
            addr.quarter ||
            addr.residential ||
            addr.colony ||
            addr.allotments ||
            addr.estate ||
            addr.building ||
            addr.house_name ||
            addr.amenity;
          const specific = !isBadPlaceLabel(rawSpecific) ? rawSpecific : '';

          // 2. Suburb, village, hamlet, or road
          const rawLocality =
            addr.suburb ||
            addr.village ||
            addr.hamlet ||
            addr.town ||
            addr.city_district;
          const localityPart = !isBadPlaceLabel(rawLocality) ? rawLocality : '';
          const roadPart = !isBadPlaceLabel(addr.road) ? addr.road : '';
          const cleanDisplayParts = stripPlusCodesFromParts((data.display_name || '').split(',')).filter(
            (p) => !/^\d{6}$/.test(p) && !/^(telangana|india)$/i.test(p)
          );

          // 3. Pick exact current location's nearby place before broader mandal/city
          let resolvedPlace = '';
          if (specific) {
            resolvedPlace = specific;
          } else if (localityPart && !localityPart.toLowerCase().includes('mandal')) {
            resolvedPlace = localityPart;
          } else if (roadPart) {
            resolvedPlace = roadPart;
          } else if (cleanDisplayParts[0]) {
            resolvedPlace = cleanDisplayParts[0];
          } else if (addr.city && !isBadPlaceLabel(addr.city)) {
            resolvedPlace = addr.city;
          } else if (data.name && !isBadPlaceLabel(data.name)) {
            resolvedPlace = data.name;
          }

          if (resolvedPlace && !isBadPlaceLabel(resolvedPlace)) {
            nominatimResolved = true;
            placeName = resolvedPlace;
          }

          // 4. Broader administrative area (Mandal / District / City)
          const extractedMandal =
            addr.subdistrict ||
            addr.town ||
            addr.city_district ||
            addr.county ||
            addr.city ||
            (nearest.distMeters <= 2500 ? nearest.community.area : 'Hyderabad');

          // 5. Postal code
          let extractedPin = '';
          if (addr.postcode) {
            const clean = String(addr.postcode).replace(/\D/g, '').slice(0, 6);
            if (clean.length === 6 && clean.startsWith('5')) {
              extractedPin = clean;
            }
          }
          if (!extractedPin && data.display_name) {
            const match = data.display_name.match(/\b5\d{5}\b/);
            if (match) extractedPin = match[0];
          }
          if (!extractedPin && nearest.isClose && nearest.community.pincode) {
            extractedPin = nearest.community.pincode;
          }

          mandal = extractedMandal;
          pincode = extractedPin || pincode;
          fullAddress = cleanDisplayParts.join(', ') || data.display_name || `${placeName}, ${mandal}, ${pincode}`;
        }
      }
    } catch (e) {
      console.warn('Nominatim reverse geocode fallback:', e);
    }

    // ── 3. Secondary Cloud Geocoder Fallback (when Google & Nominatim didn't resolve a place) ──
    if (!nominatimResolved || isBadPlaceLabel(placeName)) {
      try {
        const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`;
        const bdcRes = await fetch(bdcUrl, { signal: AbortSignal.timeout(3000) });
        if (bdcRes.ok) {
          const bdc = await bdcRes.json();
          const bdcCandidate = bdc?.locality || bdc?.city || bdc?.principalSubdivision;
          if (!isBadPlaceLabel(bdcCandidate)) {
            placeName = bdcCandidate;
            mandal = bdc?.city || bdc?.principalSubdivision || mandal;
          }
        }
      } catch {
        // Ignore secondary geocoder error
      }
    }

    const fallbackArea = nearest.distMeters <= 1200 ? nearest.community.name : 'Current Area';
    const safePlace = sanitizePlaceName(placeName, fallbackArea);
    const parts = [safePlace, mandal, pincode].filter(Boolean);
    const shortName = parts.join(', ');

    // Format "Near [Exact Location]" (never Plus Codes)
    const nearText = formatNearText(safePlace, fallbackArea);

    const result: GeoCacheEntry = {
      placeName: safePlace,
      locality: mandal,
      mandal,
      pincode,
      fullAddress,
      shortName,
      nearText,
      timestamp: Date.now(),
    };

    if (geocodeCache.size > 200) {
      geocodeCache.clear();
    }
    geocodeCache.set(cacheKey, result);

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    console.error('Error in reverse geocode endpoint:', err);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to reverse geocode',
        placeName: 'Pinned Location',
        locality: 'Ghatkesar & Pocharam Corridor',
        mandal: 'Ghatkesar & Pocharam Corridor',
        pincode: '500088',
        shortName: 'Pinned Location, Ghatkesar & Pocharam, 500088',
        fullAddress: 'Pinned Location, Ghatkesar & Pocharam, 500088',
        nearText: 'Near Singapore Township, Pocharam',
      },
      { status: 500 }
    );
  }
}
