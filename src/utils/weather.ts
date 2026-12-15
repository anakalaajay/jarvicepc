import type { CustomLocation } from '../types/jarvis';
import { formatGeoPlaceName } from './jarvisLogic';

export async function searchCities(query: string): Promise<CustomLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    trimmed
  )}&count=6&language=en&format=json`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Could not search cities right now.');
  }

  const data = (await response.json()) as {
    results?: Array<{
      name?: string;
      admin1?: string;
      country?: string;
      latitude: number;
      longitude: number;
    }>;
  };

  if (!Array.isArray(data.results)) return [];

  return data.results.map((item) => ({
    label: formatGeoPlaceName({
      name: item.name,
      admin1: item.admin1,
      country: item.country,
    }),
    lat: item.latitude,
    lon: item.longitude,
  }));
}

export async function reverseGeocodeCoords(lat: number, lon: number): Promise<string> {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
      lat
    )}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;
    const response = await fetch(url);
    if (!response.ok) {
      return `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
    }
    const data = (await response.json()) as {
      city?: string;
      locality?: string;
      principalSubdivision?: string;
      countryName?: string;
    };
    const name = data.city || data.locality;
    return formatGeoPlaceName({
      name,
      admin1: data.principalSubdivision,
      country: data.countryName,
    });
  } catch {
    return `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
  }
}
