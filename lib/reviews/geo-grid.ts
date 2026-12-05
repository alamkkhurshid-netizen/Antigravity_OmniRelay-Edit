export type GridSize = 3 | 5 | 7;

export interface GeoGridCoord {
  row: number;
  col: number;
  lat: number;
  lng: number;
}

export interface GeoGridPointResult extends GeoGridCoord {
  rank: number | null; // 1..20 or null if not in top 20
  topCompetitor: string | null;
  topCompetitorRating: number | null;
}

export interface GeoGridScanResult {
  points: GeoGridPointResult[];
  avgRank: number | null;
  top3Share: number;
  solvScore: number;
  source: "dataforseo" | "simulation";
}

const KM_PER_DEG_LAT = 111.32;

/**
 * Generates an N x N grid of GPS coordinates centered on (centerLat, centerLng)
 * spanning [-radiusKm, +radiusKm] along both axes.
 */
export function buildGeoGridPoints(
  centerLat: number,
  centerLng: number,
  gridSize: GridSize,
  radiusKm: number
): GeoGridCoord[] {
  const half = Math.floor(gridSize / 2);
  const stepKm = half > 0 ? radiusKm / half : 0;
  const cosLat = Math.max(0.1, Math.cos((centerLat * Math.PI) / 180));
  const points: GeoGridCoord[] = [];

  for (let row = 0; row < gridSize; row++) {
    // Top row is north (+lat), bottom row is south (-lat)
    const northOffsetKm = (half - row) * stepKm;
    const lat = Number((centerLat + northOffsetKm / KM_PER_DEG_LAT).toFixed(6));

    for (let col = 0; col < gridSize; col++) {
      const eastOffsetKm = (col - half) * stepKm;
      const lng = Number((centerLng + eastOffsetKm / (KM_PER_DEG_LAT * cosLat)).toFixed(6));
      points.push({ row, col, lat, lng });
    }
  }

  return points;
}

export function computeGridMetrics(points: GeoGridPointResult[]): {
  avgRank: number | null;
  top3Share: number;
  solvScore: number;
} {
  if (points.length === 0) {
    return { avgRank: null, top3Share: 0, solvScore: 0 };
  }

  let rankSum = 0;
  let top3Count = 0;
  let solvPoints = 0;

  for (const pt of points) {
    const effectiveRank = pt.rank ?? 21;
    rankSum += effectiveRank;
    if (pt.rank !== null && pt.rank <= 3) {
      top3Count += 1;
    }
    if (pt.rank !== null && pt.rank <= 20) {
      // Weighted Share of Local Voice: Rank 1 = 100%, Rank 20 = 5%
      solvPoints += Math.max(5, 105 - pt.rank * 5);
    }
  }

  return {
    avgRank: Number((rankSum / points.length).toFixed(2)),
    top3Share: Math.round((top3Count / points.length) * 100),
    solvScore: Math.round(solvPoints / points.length),
  };
}

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

interface DataForSeoMapsItem {
  type?: string;
  rank_group?: number;
  rank_absolute?: number;
  title?: string;
  place_id?: string;
  rating?: { value?: number };
}

async function queryDataForSeoPoint(params: {
  coord: GeoGridCoord;
  keyword: string;
  businessName: string;
  googlePlaceId: string | null;
  authHeader: string;
}): Promise<GeoGridPointResult> {
  const { coord, keyword, businessName, googlePlaceId, authHeader } = params;
  const resp = await fetch("https://api.dataforseo.com/v3/serp/google/maps/live/advanced", {
    method: "POST",
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      {
        keyword,
        location_coordinate: `${coord.lat},${coord.lng},14z`,
        language_code: "en",
        depth: 20,
      },
    ]),
  });

  if (!resp.ok) {
    throw new Error(`DataForSEO HTTP ${resp.status}`);
  }

  const json = (await resp.json()) as {
    tasks?: Array<{
      status_code?: number;
      status_message?: string;
      result?: Array<{ items?: DataForSeoMapsItem[] }>;
    }>;
  };

  const task = json.tasks?.[0];
  const items = (task?.result?.[0]?.items || []).filter(
    (item) => item.type === "maps_search" || Boolean(item.title)
  );

  const normalizedTarget = normalizeName(businessName);
  let matchedRank: number | null = null;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const itemRank = item.rank_group ?? item.rank_absolute ?? i + 1;
    const placeMatch = googlePlaceId && item.place_id && item.place_id === googlePlaceId;
    const nameMatch =
      normalizedTarget.length >= 3 &&
      item.title &&
      (normalizeName(item.title).includes(normalizedTarget) ||
        normalizedTarget.includes(normalizeName(item.title)));

    if (placeMatch || nameMatch) {
      matchedRank = Math.min(20, Math.max(1, itemRank));
      break;
    }
  }

  const top = items[0];
  return {
    ...coord,
    rank: matchedRank,
    topCompetitor: top?.title || null,
    topCompetitorRating: typeof top?.rating?.value === "number" ? top.rating.value : null,
  };
}

function buildSimulatedPoints(
  coords: GeoGridCoord[],
  gridSize: GridSize,
  keyword: string
): GeoGridPointResult[] {
  const center = Math.floor(gridSize / 2);
  const seed = keyword.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const competitors = [
    "Apollo Specialty Clinic",
    "CarePlus Medical Centre",
    "City Dental & Health",
    "MedLife Diagnostics",
  ];

  return coords.map((coord) => {
    const dist = Math.abs(coord.row - center) + Math.abs(coord.col - center);
    const jitter = ((coord.row * 7 + coord.col * 13 + seed) % 3) - 1;
    const rawRank = 1 + dist * 2 + Math.max(0, jitter);
    const rank = rawRank <= 20 ? rawRank : null;
    const compIdx = (coord.row + coord.col + seed) % competitors.length;

    return {
      ...coord,
      rank,
      topCompetitor: competitors[compIdx],
      topCompetitorRating: Number((4.3 + ((coord.row + coord.col) % 6) * 0.1).toFixed(1)),
    };
  });
}

export async function runGeoGridScan(params: {
  centerLat: number;
  centerLng: number;
  gridSize: GridSize;
  radiusKm: number;
  keyword: string;
  businessName: string;
  googlePlaceId: string | null;
}): Promise<GeoGridScanResult> {
  const coords = buildGeoGridPoints(
    params.centerLat,
    params.centerLng,
    params.gridSize,
    params.radiusKm
  );

  const login = process.env.DATAFORSEO_LOGIN?.trim();
  const password = process.env.DATAFORSEO_PASSWORD?.trim();

  if (!login || !password) {
    const simPoints = buildSimulatedPoints(coords, params.gridSize, params.keyword);
    const metrics = computeGridMetrics(simPoints);
    return {
      points: simPoints,
      ...metrics,
      source: "simulation",
    };
  }

  const authHeader = `Basic ${Buffer.from(`${login}:${password}`).toString("base64")}`;
  const results: GeoGridPointResult[] = [];
  const batchSize = 5;

  for (let i = 0; i < coords.length; i += batchSize) {
    const batch = coords.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map((coord) =>
        queryDataForSeoPoint({
          coord,
          keyword: params.keyword,
          businessName: params.businessName,
          googlePlaceId: params.googlePlaceId,
          authHeader,
        })
      )
    );
    results.push(...batchResults);
  }

  const metrics = computeGridMetrics(results);
  return {
    points: results,
    ...metrics,
    source: "dataforseo",
  };
}
