# MABA Photos

Har kisam ki pictures — search karo, download karo, bilkul free. Roman Urdu UI,
dark theme, red accent. Photos teen free sources se aati hain: **Openverse**,
**Pexels** aur **Pixabay**.

Live site: Vercel par deploy hoti hai (neeche deploy steps dekho).

## Kya karta hai

- **Search:** koi bhi lafz likho — Nature, Cars, Animals, Bikes, Food, City,
  People, Technology, Sports, Travel, Flowers, Wallpapers chips bhi hain.
- **Teen sources:** server route `/api/search` Openverse + Pexels + Pixabay ko
  ek saath dhoondta hai, results ko round-robin merge karta hai aur image URL
  se dedupe karta hai. Har page par 24 photos, "Aur dikhao" se Load More.
- **Preview + Download:** photo par click karo — bari preview, photographer ka
  naam, source badge aur license note. Bara **Download** button `/api/download`
  se image proxy kar ke download karwata hai. Agar file bohat bari ho (25 MB+)
  ya upstream jawab na de, to original image URL naye tab mein khul jata hai.
- **Koi fake photo nahi:** agar search mein kuch na mile to saaf Roman Urdu
  empty state dikhta hai.
- **Keys optional:** Openverse ko koi key nahi chahiye. Pexels ya Pixabay ki
  key na ho to wo source khud-ba-khud skip ho jata hai — site nahi rukti.

## Local run

```bash
cd maba-photos-live
npm install
cp .env.example .env.local   # optional — sirf Pexels/Pixabay keys ke liye
npm run dev                  # http://localhost:3000
```

Production check:

```bash
npm run build
npm start
```

## Vercel deploy

1. Is folder ko GitHub repo mein push karo.
2. Vercel mein **Add New → Project → repo import** karo.
3. Environment Variables (optional, Production):
   - `PEXELS_API_KEY` — free key: https://www.pexels.com/api/
   - `PIXABAY_API_KEY` — free key: https://pixabay.com/api/docs/
   - Dono ke bina bhi site chalti hai — sirf Openverse se photos aayengi.
4. Deploy karo. Koi database nahi, koi auth nahi.

## API routes

- `GET /api/search?q=...&page=...` → `{ photos, sources, hasMore }`
- `GET /api/download?url=...` → image file (attachment) ya original URL par redirect

## License note

Photos Openverse, Pexels aur Pixabay se aati hain — free-license photos.
Kuch photos par photographer ko credit dena parta hai, wo har photo par
likha hota hai. Photos ko dobara becha nahi ja sakta.
