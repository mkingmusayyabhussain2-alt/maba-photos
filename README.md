# MABA Photos

Every kind of picture — search, download, completely free. English UI,
dark theme, red accent. Photos come from three free sources: **Openverse**,
**Pexels** and **Pixabay**.

Live site: deployed on Vercel (deploy steps below).

## What it does

- **Search:** type any word — 28 category chips too: Nature, Mountains,
  Beach, Ocean, Forest, Sunset, Animals, Dogs, Cats, Birds, Cars, Bikes,
  Food, City, Architecture, People, Technology, Space, Sports, Travel,
  Flowers, Love, Music, Art, Fashion, Business, Winter, Wallpapers.
- **Fresh photos on every refresh:** the first load picks a random category
  and a random page (1–5), so the photos change every time you open the site.
- **Three sources:** server route `/api/search` searches Openverse + Pexels +
  Pixabay together, merges results round-robin and dedupes by image URL.
  24 photos per page, "Show more" loads the next page.
- **Preview + Download 4K:** click a photo — large preview, photographer
  name, source badge, license note and dimensions (width × height). The big
  **Download 4K** button downloads the original full-size image in the
  highest quality available via `/api/download`. If a file is very large
  (25 MB+) or the upstream host doesn't respond, the original image URL
  opens in a new tab instead.
- **No fake photos:** if a search finds nothing, a clear English empty state
  is shown.
- **Keys optional:** Openverse needs no key. If a Pexels or Pixabay key is
  missing, that source is skipped automatically — the site keeps working.

## Local run

```bash
cd maba-photos-live
npm install
cp .env.example .env.local   # optional — only for Pexels/Pixabay keys
npm run dev                  # http://localhost:3000
```

Production check:

```bash
npm run build
npm start
```

## Vercel deploy

1. Push this folder to a GitHub repo.
2. In Vercel: **Add New → Project → import repo**.
3. Environment Variables (optional, Production):
   - `PEXELS_API_KEY` — free key: https://www.pexels.com/api/
   - `PIXABAY_API_KEY` — free key: https://pixabay.com/api/docs/
   - The site works without both — photos will come from Openverse only.
4. Deploy. No database, no auth.

## API routes

- `GET /api/search?q=...&page=...` → `{ photos, sources, hasMore }`
- `GET /api/download?url=...` → image file (attachment) or redirect to the original URL

## License note

Photos come from Openverse, Pexels and Pixabay — free-license photos.
Some photos require crediting the photographer, which is written on each
photo. Photos cannot be resold.
