import type { CityLocation } from '../types/fajr';

export const GLOBAL_CITIES: CityLocation[] = [
  { id: 'makkah', name: 'Makkah', country: 'Saudi Arabia', latitude: 21.4225, longitude: 39.8262, timeZone: 'Asia/Riyadh' },
  { id: 'madinah', name: 'Madinah', country: 'Saudi Arabia', latitude: 24.4672, longitude: 39.6111, timeZone: 'Asia/Riyadh' },
  { id: 'london', name: 'London', country: 'United Kingdom', latitude: 51.5074, longitude: -0.1278, timeZone: 'Europe/London' },
  { id: 'new-york', name: 'New York', country: 'United States', latitude: 40.7128, longitude: -74.006, timeZone: 'America/New_York' },
  { id: 'san-francisco', name: 'San Francisco', country: 'United States', latitude: 37.7749, longitude: -122.4194, timeZone: 'America/Los_Angeles' },
  { id: 'chicago', name: 'Chicago', country: 'United States', latitude: 41.8781, longitude: -87.6298, timeZone: 'America/Chicago' },
  { id: 'toronto', name: 'Toronto', country: 'Canada', latitude: 43.6532, longitude: -79.3832, timeZone: 'America/Toronto' },
  { id: 'cairo', name: 'Cairo', country: 'Egypt', latitude: 30.0444, longitude: 31.2357, timeZone: 'Africa/Cairo' },
  { id: 'istanbul', name: 'Istanbul', country: 'Turkey', latitude: 41.0082, longitude: 28.9784, timeZone: 'Europe/Istanbul' },
  { id: 'dubai', name: 'Dubai', country: 'United Arab Emirates', latitude: 25.2048, longitude: 55.2708, timeZone: 'Asia/Dubai' },
  { id: 'doha', name: 'Doha', country: 'Qatar', latitude: 25.2854, longitude: 51.531, timeZone: 'Asia/Qatar' },
  { id: 'riyadh', name: 'Riyadh', country: 'Saudi Arabia', latitude: 24.7136, longitude: 46.6753, timeZone: 'Asia/Riyadh' },
  { id: 'jerusalem', name: 'Jerusalem', country: 'Palestine', latitude: 31.7767, longitude: 35.2345, timeZone: 'Asia/Jerusalem' },
  { id: 'amman', name: 'Amman', country: 'Jordan', latitude: 31.9454, longitude: 35.9284, timeZone: 'Asia/Amman' },
  { id: 'beirut', name: 'Beirut', country: 'Lebanon', latitude: 33.8938, longitude: 35.5018, timeZone: 'Asia/Beirut' },
  { id: 'casablanca', name: 'Casablanca', country: 'Morocco', latitude: 33.5731, longitude: -7.5898, timeZone: 'Africa/Casablanca' },
  { id: 'paris', name: 'Paris', country: 'France', latitude: 48.8566, longitude: 2.3522, timeZone: 'Europe/Paris' },
  { id: 'berlin', name: 'Berlin', country: 'Germany', latitude: 52.52, longitude: 13.405, timeZone: 'Europe/Berlin' },
  { id: 'amsterdam', name: 'Amsterdam', country: 'Netherlands', latitude: 52.3676, longitude: 4.9041, timeZone: 'Europe/Amsterdam' },
  { id: 'karachi', name: 'Karachi', country: 'Pakistan', latitude: 24.8607, longitude: 67.0011, timeZone: 'Asia/Karachi' },
  { id: 'lahore', name: 'Lahore', country: 'Pakistan', latitude: 31.5204, longitude: 74.3587, timeZone: 'Asia/Karachi' },
  { id: 'islamabad', name: 'Islamabad', country: 'Pakistan', latitude: 33.6844, longitude: 73.0479, timeZone: 'Asia/Karachi' },
  { id: 'dhaka', name: 'Dhaka', country: 'Bangladesh', latitude: 23.8103, longitude: 90.4125, timeZone: 'Asia/Dhaka' },
  { id: 'delhi', name: 'New Delhi', country: 'India', latitude: 28.6139, longitude: 77.209, timeZone: 'Asia/Kolkata' },
  { id: 'mumbai', name: 'Mumbai', country: 'India', latitude: 19.076, longitude: 72.8777, timeZone: 'Asia/Kolkata' },
  { id: 'kuala-lumpur', name: 'Kuala Lumpur', country: 'Malaysia', latitude: 3.139, longitude: 101.6869, timeZone: 'Asia/Kuala_Lumpur' },
  { id: 'jakarta', name: 'Jakarta', country: 'Indonesia', latitude: -6.2088, longitude: 106.8456, timeZone: 'Asia/Jakarta' },
  { id: 'singapore', name: 'Singapore', country: 'Singapore', latitude: 1.3521, longitude: 103.8198, timeZone: 'Asia/Singapore' },
  { id: 'tokyo', name: 'Tokyo', country: 'Japan', latitude: 35.6762, longitude: 139.6503, timeZone: 'Asia/Tokyo' },
  { id: 'sydney', name: 'Sydney', country: 'Australia', latitude: -33.8688, longitude: 151.2093, timeZone: 'Australia/Sydney' },
  { id: 'melbourne', name: 'Melbourne', country: 'Australia', latitude: -37.8136, longitude: 144.9631, timeZone: 'Australia/Melbourne' },
  { id: 'lagos', name: 'Lagos', country: 'Nigeria', latitude: 6.5244, longitude: 3.3792, timeZone: 'Africa/Lagos' },
  { id: 'nairobi', name: 'Nairobi', country: 'Kenya', latitude: -1.2921, longitude: 36.8219, timeZone: 'Africa/Nairobi' },
  { id: 'johannesburg', name: 'Johannesburg', country: 'South Africa', latitude: -26.2041, longitude: 28.0473, timeZone: 'Africa/Johannesburg' },
  { id: 'houston', name: 'Houston', country: 'United States', latitude: 29.7604, longitude: -95.3698, timeZone: 'America/Chicago' },
  { id: 'los-angeles', name: 'Los Angeles', country: 'United States', latitude: 34.0522, longitude: -118.2437, timeZone: 'America/Los_Angeles' },
  { id: 'dearborn', name: 'Dearborn', country: 'United States', latitude: 42.3223, longitude: -83.1763, timeZone: 'America/Detroit' },
];

export const DEFAULT_CITY = GLOBAL_CITIES[3]; // New York

export function searchCities(query: string): CityLocation[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return GLOBAL_CITIES;
  return GLOBAL_CITIES.filter(
    (city) =>
      city.name.toLowerCase().includes(trimmed) ||
      city.country.toLowerCase().includes(trimmed)
  );
}

export function findNearestCity(latitude: number, longitude: number): CityLocation {
  let closest = GLOBAL_CITIES[0];
  let bestDist = Infinity;
  for (const city of GLOBAL_CITIES) {
    const dLat = city.latitude - latitude;
    const dLon = city.longitude - longitude;
    const dist = dLat * dLat + dLon * dLon;
    if (dist < bestDist) {
      bestDist = dist;
      closest = city;
    }
  }
  return closest;
}
