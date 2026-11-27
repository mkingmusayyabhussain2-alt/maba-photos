import { NextRequest, NextResponse } from "next/server";
import { PAGE_SIZE, type Photo } from "@/lib/photos";

// ---------------------------------------------------------------------------
// Upstream API shapes (sirf woh fields jo humein chahiye)
// ---------------------------------------------------------------------------

interface OpenverseItem {
  id: string;
  title?: string | null;
  url?: string | null;
  thumbnail?: string | null;
  foreign_landing_url?: string | null;
  creator?: string | null;
  license?: string | null;
  license_version?: string | null;
  width?: number | null;
  height?: number | null;
}

interface OpenverseResponse {
  results?: OpenverseItem[];
}

interface PexelsPhoto {
  id: number;
  alt?: string | null;
  url?: string | null;
  photographer?: string | null;
  width?: number | null;
  height?: number | null;
  src?: {
    original?: string;
    large?: string;
    medium?: string;
    small?: string;
  } | null;
}

interface PexelsResponse {
  photos?: PexelsPhoto[];
}

interface PixabayHit {
  id: number;
  largeImageURL?: string | null;
  webformatURL?: string | null;
  previewURL?: string | null;
  pageURL?: string | null;
  user?: string | null;
  tags?: string | null;
  imageWidth?: number | null;
  imageHeight?: number | null;
}

interface PixabayResponse {
  hits?: PixabayHit[];
}

// ---------------------------------------------------------------------------
// Source fetchers
// ---------------------------------------------------------------------------

function openverseLicense(license: string | null | undefined, version: string | null | undefined): string {
  const code = (license || "CC").toUpperCase();
  if (code === "CC0" || code === "PDM") return "Public domain — bilkul free";
  return `${code}${version ? ` ${version}` : ""} — credit dena zaroori`;
}

/** Openverse — free, bina key ke. */
async function fetchOpenverse(q: string, page: number): Promise<Photo[]> {
  // Anonymous requests ki page_size max 20 hoti hai — 21+ par API 401 deti hai.
  const ovPageSize = Math.min(PAGE_SIZE, 20);
  const url =
    `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}` +
    `&page_size=${ovPageSize}&page=${page}`;
  // Anonymous requests kabhi kabhi rate-limit (401/429) kha jati hain —
  // 3 dafa ruk-ruk kar dobara try karo (throttle window aksar 1 minute ki hoti hai).
  const backoffs = [1500, 4000];
  for (let attempt = 0; attempt <= backoffs.length; attempt++) {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(10000),
      headers: { "User-Agent": "MABA-Photos/1.0" },
    });
    if (res.ok) {
      const data = (await res.json()) as OpenverseResponse;
      const results = Array.isArray(data?.results) ? data.results : [];
      return results
        .filter((r) => r?.url)
        .map((r) => ({
          id: `ov-${r.id}`,
          url: r.url as string,
          thumbUrl: r.thumbnail || (r.url as string),
          pageUrl: r.foreign_landing_url || (r.url as string),
          title: r.title || "Bina title",
          creator: r.creator || "Unknown",
          source: "Openverse" as const,
          license: openverseLicense(r.license, r.license_version),
          width: r.width ?? undefined,
          height: r.height ?? undefined,
        }));
    }
    if ((res.status === 401 || res.status === 429) && attempt < backoffs.length) {
      await new Promise((resolve) => setTimeout(resolve, backoffs[attempt]));
      continue;
    }
    throw new Error(`Openverse ${res.status}`);
  }
  throw new Error("Openverse unreachable");
}

/** Pexels — key chahiye (PEXELS_API_KEY). */
async function fetchPexels(q: string, page: number, key: string): Promise<Photo[]> {
  const url =
    `https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}` +
    `&per_page=${PAGE_SIZE}&page=${page}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(10000),
    headers: { Authorization: key },
  });
  if (!res.ok) throw new Error(`Pexels ${res.status}`);
  const data = (await res.json()) as PexelsResponse;
  const photos = Array.isArray(data?.photos) ? data.photos : [];
  return photos
    .filter((p) => p?.src?.large)
    .map((p) => ({
      id: `px-${p.id}`,
      url: p.src?.original || (p.src?.large as string),
      thumbUrl: p.src?.medium || (p.src?.large as string),
      pageUrl: p.url || (p.src?.large as string),
      title: p.alt || "Pexels photo",
      creator: p.photographer || "Unknown",
      source: "Pexels" as const,
      license: "Pexels License — free, credit zaroori nahi",
      width: p.width ?? undefined,
      height: p.height ?? undefined,
    }));
}

/** Pixabay — key chahiye (PIXABAY_API_KEY). */
async function fetchPixabay(q: string, page: number, key: string): Promise<Photo[]> {
  const url =
    `https://pixabay.com/api/?key=${encodeURIComponent(key)}` +
    `&q=${encodeURIComponent(q)}&image_type=photo` +
    `&per_page=${PAGE_SIZE}&page=${page}&safesearch=true`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Pixabay ${res.status}`);
  const data = (await res.json()) as PixabayResponse;
  const hits = Array.isArray(data?.hits) ? data.hits : [];
  return hits
    .filter((h) => h?.largeImageURL)
    .map((h) => ({
      id: `pb-${h.id}`,
      url: h.largeImageURL as string,
      thumbUrl: h.webformatURL || h.previewURL || (h.largeImageURL as string),
      pageUrl: h.pageURL || (h.largeImageURL as string),
      title: (h.tags || "Pixabay photo").split(",").slice(0, 3).join(", "),
      creator: h.user || "Unknown",
      source: "Pixabay" as const,
      license: "Pixabay License — free, credit zaroori nahi",
      width: h.imageWidth ?? undefined,
      height: h.imageHeight ?? undefined,
    }));
}

// ---------------------------------------------------------------------------
// Route: GET /api/search?q=...&page=...
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  const page = Math.max(1, parseInt(req.nextUrl.searchParams.get("page") || "1", 10) || 1);
  if (!q) {
    return NextResponse.json({ error: "Search ke liye kuch likho." }, { status: 400 });
  }

  // Har source ki apni "full page" size hoti hai (Openverse anonymous: 20).
  // hasMore usi hisaab se nikalta hai, taake Load More sahi waqt par dikhe.
  const jobs: { pageSize: number; run: Promise<Photo[]> }[] = [
    { pageSize: Math.min(PAGE_SIZE, 20), run: fetchOpenverse(q, page) },
  ];
  const sources = { openverse: true, pexels: false, pixabay: false };

  const pexelsKey = process.env.PEXELS_API_KEY;
  if (pexelsKey) {
    sources.pexels = true;
    jobs.push({ pageSize: PAGE_SIZE, run: fetchPexels(q, page, pexelsKey) });
  }

  const pixabayKey = process.env.PIXABAY_API_KEY;
  if (pixabayKey) {
    sources.pixabay = true;
    jobs.push({ pageSize: PAGE_SIZE, run: fetchPixabay(q, page, pixabayKey) });
  }

  const settled = await Promise.allSettled(jobs.map((j) => j.run));
  for (const r of settled) {
    if (r.status === "rejected") {
      console.error("[search] source failed:", r.reason);
    }
  }
  const lists = settled
    .filter((r): r is PromiseFulfilledResult<Photo[]> => r.status === "fulfilled")
    .map((r) => r.value);

  if (lists.length === 0) {
    return NextResponse.json(
      { error: "Abhi photo sources se jawab nahi mila — thodi der baad dobara try karo." },
      { status: 502 },
    );
  }

  // Round-robin merge taake koi ek source poora page na bhar de,
  // aur URL ke hisaab se dedupe.
  const merged: Photo[] = [];
  const seen = new Set<string>();
  let idx = 0;
  let added = true;
  while (added && merged.length < PAGE_SIZE) {
    added = false;
    for (const list of lists) {
      if (merged.length >= PAGE_SIZE) break;
      const photo = list[idx];
      if (photo && !seen.has(photo.url)) {
        seen.add(photo.url);
        merged.push(photo);
        added = true;
      }
    }
    idx++;
  }

  const hasMore = settled.some(
    (r, i) => r.status === "fulfilled" && r.value.length >= jobs[i].pageSize,
  );

  return NextResponse.json({ photos: merged, sources, hasMore });
}
