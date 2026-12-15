/**
 * Filters out Google Plus Codes (Open Location Codes like "CM37+3X7", "9JQH+79V", "CM373"),
 * bare grid/road codes, postal codes, and generic placeholders so the UI always displays
 * the user's actual nearby area, colony, neighborhood, or locality name.
 */

const PLUS_CODE_RE = /\b[23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{0,5}\b/i;
const GENERIC_PLUS_RE = /^[A-Z0-9]{2,8}\+[A-Z0-9]{0,5}$/i;
const ALPHANUMERIC_CODE_RE = /^(?=.*\d)[A-Z0-9-]{2,12}$/i;
const GENERIC_PLACE_RE =
  /^(unnamed road|pinned location|selected location|target location|unknown location|current location|telangana|india)$/i;

export function isBadPlaceLabel(raw?: string | null): boolean {
  if (!raw) return true;
  const cleaned = raw.replace(/^Near\s+/i, '').trim();
  if (cleaned.length < 2) return true;
  if (PLUS_CODE_RE.test(cleaned) || GENERIC_PLUS_RE.test(cleaned)) return true;
  if (cleaned.includes('+')) return true;
  if (ALPHANUMERIC_CODE_RE.test(cleaned)) return true;
  if (GENERIC_PLACE_RE.test(cleaned)) return true;
  return false;
}

export function stripPlusCodesFromParts(parts: string[]): string[] {
  return parts
    .map((p) => p.trim())
    .filter((p) => {
      if (!p) return false;
      if (PLUS_CODE_RE.test(p) || GENERIC_PLUS_RE.test(p) || p.includes('+')) return false;
      if (ALPHANUMERIC_CODE_RE.test(p) && !/^\d{6}$/.test(p)) return false;
      if (/^unnamed road$/i.test(p)) return false;
      return true;
    });
}

export function sanitizePlaceName(candidate?: string | null, fallback = 'Current Area'): string {
  if (!candidate) return fallback;
  const segments = candidate
    .replace(/^Near\s+/i, '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    if (!isBadPlaceLabel(seg)) {
      return seg;
    }
  }
  return fallback;
}

export function formatNearText(candidate?: string | null, fallback = 'Current Area'): string {
  const clean = sanitizePlaceName(candidate, fallback);
  return clean.startsWith('Near ') ? clean : `Near ${clean}`;
}

export interface GoogleGeocoderComponent {
  long_name: string;
  types: string[];
}

export interface GoogleGeocoderResultLike {
  formatted_address?: string;
  address_components?: GoogleGeocoderComponent[];
}

export function extractGooglePlaceInfo(results: GoogleGeocoderResultLike[]): {
  placeName: string;
  mandal: string;
  pincode: string;
  shortName: string;
  fullAddress: string;
} {
  let specific = ''; // neighborhood, sublocality_level_3, premise, point_of_interest
  let sublocal2 = ''; // sublocality_level_2
  let sublocal1 = ''; // sublocality_level_1
  let route = ''; // named street / colony road
  let locality = ''; // town / city / mandal
  let district = ''; // administrative_area_level_3 / 2
  let pincode = '';

  for (const res of results) {
    for (const c of res.address_components || []) {
      const types = c.types || [];
      if (types.includes('plus_code')) continue;
      if (types.includes('postal_code') && !pincode) {
        pincode = c.long_name;
      }
      if (isBadPlaceLabel(c.long_name)) continue;

      if (
        (types.includes('neighborhood') ||
          types.includes('sublocality_level_3') ||
          types.includes('premise') ||
          types.includes('point_of_interest')) &&
        !specific
      ) {
        specific = c.long_name;
      }
      if (types.includes('sublocality_level_2') && !sublocal2) {
        sublocal2 = c.long_name;
      }
      if (types.includes('sublocality_level_1') && !sublocal1) {
        sublocal1 = c.long_name;
      }
      if (types.includes('route') && !route) {
        route = c.long_name;
      }
      if (types.includes('locality') && !locality) {
        locality = c.long_name;
      }
      if ((types.includes('administrative_area_level_3') || types.includes('administrative_area_level_2')) && !district) {
        district = c.long_name;
      }
    }
  }

  const firstFormatted = results[0]?.formatted_address || '';
  const cleanParts = stripPlusCodesFromParts(firstFormatted.split(',')).filter(
    (p) => !/^\d{6}$/.test(p) && !/^(telangana|india)$/i.test(p)
  );

  // Pick the most exact human-readable nearby place name first:
  // e.g. Colony/Neighborhood/Society -> Sublocality -> Named Road -> Clean formatted part -> City
  const bestCandidate =
    specific ||
    sublocal2 ||
    sublocal1 ||
    route ||
    cleanParts.find((p) => !isBadPlaceLabel(p)) ||
    locality ||
    district;

  const mandalCandidate = sublocal1 || locality || district || cleanParts[1] || '';

  const shortParts = stripPlusCodesFromParts(firstFormatted.split(','));
  const shortName = shortParts.slice(0, 3).join(', ') || bestCandidate || '';

  return {
    placeName: bestCandidate || '',
    mandal: mandalCandidate || '',
    pincode,
    shortName,
    fullAddress: shortParts.join(', ') || firstFormatted,
  };
}
