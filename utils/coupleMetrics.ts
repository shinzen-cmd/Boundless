import { differenceInDays } from 'date-fns';

export type SkyIconKind = 'sunrise' | 'sun' | 'sunset' | 'moon';

export interface PartnerSkyRhythm {
  label: 'Dawn' | 'Morning' | 'Afternoon' | 'Dusk' | 'Evening' | 'Late night';
  icon: SkyIconKind;
}

export function getPartnerSkyRhythm(
  tz?: string | null,
  now: Date = new Date()
): PartnerSkyRhythm {
  let hour = now.getHours();
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      timeZone: tz || 'UTC',
      hour: 'numeric',
      hour12: false,
    }).format(now);
    const parsed = parseInt(formatted, 10);
    if (!Number.isNaN(parsed)) {
      hour = parsed % 24;
    }
  } catch {
    // fallback to device hour
  }

  if (hour >= 5 && hour < 7) return { label: 'Dawn', icon: 'sunrise' };
  if (hour >= 7 && hour < 12) return { label: 'Morning', icon: 'sun' };
  if (hour >= 12 && hour < 17) return { label: 'Afternoon', icon: 'sun' };
  if (hour >= 17 && hour < 20) return { label: 'Dusk', icon: 'sunset' };
  if (hour >= 20 && hour < 23) return { label: 'Evening', icon: 'moon' };
  return { label: 'Late night', icon: 'moon' };
}

const CITY_COORDS: Record<string, [number, number]> = {
  lahore: [31.5204, 74.3587],
  karachi: [24.8607, 67.0011],
  islamabad: [33.6844, 73.0479],
  rawalpindi: [33.5651, 73.0169],
  london: [51.5072, -0.1276],
  manchester: [53.4808, -2.2426],
  birmingham: [52.4862, -1.8904],
  edinburgh: [55.9533, -3.1883],
  dublin: [53.3498, -6.2603],
  'new york': [40.7128, -74.006],
  nyc: [40.7128, -74.006],
  'los angeles': [34.0522, -118.2437],
  chicago: [41.8781, -87.6298],
  'san francisco': [37.7749, -122.4194],
  boston: [42.3601, -71.0589],
  seattle: [47.6062, -122.3321],
  austin: [30.2672, -97.7431],
  miami: [25.7617, -80.1918],
  washington: [38.9072, -77.0369],
  atlanta: [33.749, -84.388],
  dallas: [32.7767, -96.797],
  houston: [29.7604, -95.3698],
  toronto: [43.6532, -79.3832],
  vancouver: [49.2827, -123.1207],
  montreal: [45.5017, -73.5673],
  paris: [48.8566, 2.3522],
  berlin: [52.52, 13.405],
  munich: [48.1351, 11.582],
  amsterdam: [52.3676, 4.9041],
  madrid: [40.4168, -3.7038],
  barcelona: [41.3874, 2.1686],
  rome: [41.9028, 12.4964],
  milan: [45.4642, 9.19],
  zurich: [47.3769, 8.5417],
  vienna: [48.2082, 16.3738],
  stockholm: [59.3293, 18.0686],
  lisbon: [38.7223, -9.1393],
  athens: [37.9838, 23.7275],
  istanbul: [41.0082, 28.9784],
  dubai: [25.2048, 55.2708],
  'abu dhabi': [24.4539, 54.3773],
  riyadh: [24.7136, 46.6753],
  jeddah: [21.4858, 39.1925],
  doha: [25.2854, 51.531],
  cairo: [30.0444, 31.2357],
  johannesburg: [-26.2041, 28.0473],
  mumbai: [19.076, 72.8777],
  delhi: [28.7041, 77.1025],
  'new delhi': [28.6139, 77.209],
  bangalore: [12.9716, 77.5946],
  singapore: [1.3521, 103.8198],
  'kuala lumpur': [3.139, 101.6869],
  tokyo: [35.6762, 139.6503],
  seoul: [37.5665, 126.978],
  'hong kong': [22.3193, 114.1694],
  bangkok: [13.7563, 100.5018],
  jakarta: [-6.2088, 106.8456],
  manila: [14.5995, 120.9842],
  sydney: [-33.8688, 151.2093],
  melbourne: [-37.8136, 144.9631],
  auckland: [-36.8485, 174.7633],
  'sao paulo': [-23.5505, -46.6333],
  'mexico city': [19.4326, -99.1332],
  'buenos aires': [-34.6037, -58.3816],
};

function findCityCoords(city?: string | null): [number, number] | null {
  if (!city) return null;
  const normalized = city.trim().toLowerCase().split(',')[0].trim();
  if (CITY_COORDS[normalized]) return CITY_COORDS[normalized];
  const partialKey = Object.keys(CITY_COORDS).find(
    (k) => normalized.includes(k) || k.includes(normalized)
  );
  return partialKey ? CITY_COORDS[partialKey] : null;
}

export function computeCityDistanceKm(
  cityA?: string | null,
  cityB?: string | null
): number | null {
  const a = findCityCoords(cityA);
  const b = findCityCoords(cityB);
  if (!a || !b) return null;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const km = Math.round(2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
  return km > 15 ? km : null;
}

export function formatDistanceKm(km: number): string {
  return `${km.toLocaleString('en-US')} km apart`;
}

export function computeReunionProgress(
  lastSeenIso?: string | null,
  reunionIso?: string | null,
  now: Date = new Date()
): { percent: number; daysElapsed: number; totalDays: number } | null {
  if (!reunionIso) return null;
  const target = new Date(reunionIso);
  if (Number.isNaN(target.getTime())) return null;

  const daysLeft = Math.max(0, differenceInDays(target, now));
  let start: Date | null = null;
  if (lastSeenIso) {
    const parsedStart = new Date(lastSeenIso);
    if (!Number.isNaN(parsedStart.getTime()) && parsedStart < target) {
      start = parsedStart;
    }
  }

  if (!start) {
    const windowDays = Math.max(30, daysLeft + 14);
    start = new Date(target.getTime() - windowDays * 86400000);
  }

  const totalDays = Math.max(1, differenceInDays(target, start));
  const daysElapsed = Math.max(0, Math.min(totalDays, differenceInDays(now, start)));
  const rawPct = Math.round((daysElapsed / totalDays) * 100);
  const percent = daysLeft === 0 ? 100 : Math.max(5, Math.min(99, rawPct));
  return { percent, daysElapsed, totalDays };
}

const MILESTONES: { days: number; label: string }[] = [
  { days: 30, label: '1 month' },
  { days: 100, label: '100 days' },
  { days: 180, label: '6 months' },
  { days: 365, label: '1 year' },
  { days: 500, label: '500 days' },
  { days: 730, label: '2 years' },
  { days: 1000, label: '1,000 days' },
  { days: 1095, label: '3 years' },
  { days: 1461, label: '4 years' },
  { days: 1826, label: '5 years' },
  { days: 2000, label: '2,000 days' },
  { days: 3652, label: '10 years' },
];

export function getNextMilestone(daysTogether: number): {
  targetDays: number;
  label: string;
  daysRemaining: number;
} {
  const match = MILESTONES.find((m) => m.days > daysTogether);
  if (match) {
    return {
      targetDays: match.days,
      label: match.label,
      daysRemaining: match.days - daysTogether,
    };
  }
  const nextYear = Math.floor(daysTogether / 365) + 1;
  const targetDays = nextYear * 365;
  return {
    targetDays,
    label: `${nextYear} years`,
    daysRemaining: targetDays - daysTogether,
  };
}

export function getDailyRitualInfo(now: Date = new Date()): {
  key: 'morning' | 'midday' | 'night';
  title: string;
  defaultText: string;
  placeholder: string;
} {
  const h = now.getHours();
  if (h < 12) {
    return {
      key: 'morning',
      title: 'Morning check-in',
      defaultText: 'Good morning. Thinking of you as the day begins.',
      placeholder: 'Add a morning line...',
    };
  }
  if (h < 17) {
    return {
      key: 'midday',
      title: 'Midday check-in',
      defaultText: 'Checking in on you. Hope your afternoon is treating you gently.',
      placeholder: 'Add a midday note...',
    };
  }
  return {
    key: 'night',
    title: 'Good night check-in',
    defaultText: 'Good night. Wishing you were right here.',
    placeholder: 'Add a good night line...',
  };
}
