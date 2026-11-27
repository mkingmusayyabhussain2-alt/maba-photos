"use client";

import { useCallback, useEffect, useState } from "react";
import type { Photo } from "@/lib/photos";

const CATEGORIES = [
  "Nature",
  "Cars",
  "Animals",
  "Bikes",
  "Food",
  "City",
  "People",
  "Technology",
  "Sports",
  "Travel",
  "Flowers",
  "Wallpapers",
];

const DEFAULT_QUERY = "nature";

interface SearchResponse {
  photos: Photo[];
  sources: { openverse: boolean; pexels: boolean; pixabay: boolean };
  hasMore: boolean;
  error?: string;
}

const SOURCE_LABEL: Record<string, string> = {
  Openverse: "Openverse",
  Pexels: "Pexels",
  Pixabay: "Pixabay",
};

export default function Home() {
  const [input, setInput] = useState(DEFAULT_QUERY);
  const [activeQuery, setActiveQuery] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [sources, setSources] = useState<SearchResponse["sources"] | null>(null);
  const [selected, setSelected] = useState<Photo | null>(null);

  const runSearch = useCallback(async (q: string, p: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&page=${p}`);
      const data = (await res.json()) as SearchResponse;
      if (!res.ok) {
        setError(data.error || "Kuch masla ho gaya — dobara try karo.");
        if (!append) setPhotos([]);
        return;
      }
      setSources(data.sources);
      setHasMore(data.hasMore);
      setPhotos((prev) => {
        if (!append) return data.photos;
        // Agle page mein kabhi kabhi pehle wali photo dobara aa jati hai
        // (source ki pagination stable nahi hoti) — duplicate hata do.
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...data.photos.filter((p) => !seen.has(p.id))];
      });
    } catch {
      setError("Internet ya server se jawab nahi mila — dobara try karo.");
      if (!append) setPhotos([]);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  const search = useCallback(
    (q: string) => {
      const query = q.trim();
      if (!query) return;
      setActiveQuery(query);
      setPage(1);
      setSearched(true);
      void runSearch(query, 1, false);
    },
    [runSearch],
  );

  // Pehli dafa khulte hi popular photos dikhao — koi fake photo nahi, live search hai.
  // setTimeout is liye ke effect ke andar synchronous setState na ho (React lint rule).
  useEffect(() => {
    const t = setTimeout(() => search(DEFAULT_QUERY), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadMore = () => {
    const next = page + 1;
    setPage(next);
    void runSearch(activeQuery, next, true);
  };

  // Modal mein ESC se band karo.
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  return (
    <div className="flex flex-col flex-1">
      {/* Header */}
      <header className="border-b border-line bg-ink">
        <div className="mx-auto w-full max-w-6xl px-4 py-5 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              MABA <span className="text-accent">Photos</span>
            </h1>
            <p className="text-sm text-zinc-400 mt-0.5">
              Har kisam ki pictures — search karo, download karo, bilkul free.
            </p>
          </div>
          <span className="hidden sm:inline-block rounded-full border border-line bg-panel px-3 py-1 text-xs text-zinc-300">
            Openverse · Pexels · Pixabay
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-16 flex-1">
        {/* Search */}
        <form
          className="mt-8 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            search(input);
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Kya dhoond rahe ho? jaise: car, cat, mountains..."
            className="flex-1 min-w-0 rounded-full border border-line bg-panel px-5 py-3.5 text-base text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-accent"
            aria-label="Photo search"
          />
          <button
            type="submit"
            className="shrink-0 rounded-full bg-accent px-6 py-3.5 text-base font-bold text-white hover:brightness-110 active:scale-95 transition"
          >
            Dhoondo
          </button>
        </form>

        {/* Categories */}
        <div className="mt-4 flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setInput(c);
                search(c);
              }}
              className={`rounded-full border px-4 py-1.5 text-sm transition active:scale-95 ${
                activeQuery.toLowerCase() === c.toLowerCase()
                  ? "border-accent bg-accent text-white font-bold"
                  : "border-line bg-panel text-zinc-300 hover:border-accent hover:text-white"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Active sources — imaandari se dikhata hai kaun se sources chal rahe hain */}
        {sources && (
          <p className="mt-4 text-xs text-zinc-500">
            Sources: Openverse {sources.openverse ? "✓" : "—"} · Pexels{" "}
            {sources.pexels ? "✓" : "— key nahi lagi"} · Pixabay{" "}
            {sources.pixabay ? "✓" : "— key nahi lagi"}
          </p>
        )}

        {/* Loading */}
        {loading && (
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-[4/3] rounded-2xl bg-panel animate-pulse" />
            ))}
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div className="mt-10 rounded-2xl border border-line bg-panel p-8 text-center">
            <p className="text-lg font-bold">Arre, kuch masla ho gaya</p>
            <p className="text-zinc-400 mt-1">{error}</p>
            <button
              type="button"
              onClick={() => search(activeQuery || input)}
              className="mt-4 rounded-full bg-accent px-5 py-2 text-sm font-bold text-white hover:brightness-110"
            >
              Dobara try karo
            </button>
          </div>
        )}

        {/* Empty state — koi fake photo nahi */}
        {!loading && !error && searched && photos.length === 0 && (
          <div className="mt-10 rounded-2xl border border-line bg-panel p-8 text-center">
            <p className="text-2xl">🔍</p>
            <p className="text-lg font-bold mt-2">Kuch nahi mila</p>
            <p className="text-zinc-400 mt-1">
              &ldquo;{activeQuery}&rdquo; ke liye koi photo nahi mili. Koi aur lafz try karo —
              jaise &ldquo;dog&rdquo;, &ldquo;car&rdquo; ya &ldquo;mountains&rdquo;.
            </p>
          </div>
        )}

        {/* Results grid */}
        {!loading && photos.length > 0 && (
          <>
            <p className="mt-8 mb-3 text-sm text-zinc-400">
              &ldquo;{activeQuery}&rdquo; — {photos.length} photos mili
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {photos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setSelected(photo)}
                  className="fade-up group text-left rounded-2xl overflow-hidden border border-line bg-panel hover:border-accent transition"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-zinc-900">
                    <img
                      src={photo.thumbUrl}
                      alt={photo.title}
                      loading="lazy"
                      className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                    />
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-semibold truncate" title={photo.title}>
                      {photo.title}
                    </p>
                    <p className="text-xs text-zinc-400 truncate mt-0.5">
                      📷 {photo.creator}
                    </p>
                    <div className="flex items-center justify-between mt-2">
                      <span className="rounded-full bg-accent/15 border border-accent/40 text-accent px-2 py-0.5 text-[11px] font-bold">
                        {SOURCE_LABEL[photo.source] ?? photo.source}
                      </span>
                      <span className="text-[11px] text-zinc-500 truncate max-w-[55%]">
                        {photo.license}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {hasMore && (
              <div className="mt-8 text-center">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="rounded-full border border-accent bg-accent/10 px-8 py-3 font-bold text-white hover:bg-accent disabled:opacity-50 transition"
                >
                  {loadingMore ? "Load ho raha hai..." : "Aur dikhao"}
                </button>
              </div>
            )}
          </>
        )}

        {/* Kaise kaam karta hai */}
        <section className="mt-14 rounded-2xl border border-line bg-panel p-6">
          <h2 className="text-lg font-bold">Kaise kaam karta hai?</h2>
          <ol className="mt-3 space-y-2 text-sm text-zinc-300 list-decimal list-inside">
            <li>
              <b className="text-white">Search karo</b> — jo photo chahiye wo likho, ya upar
              se koi category chuno.
            </li>
            <li>
              <b className="text-white">Photo chuno</b> — photo par click kar ke bari preview
              dekho, photographer aur license bhi dikhega.
            </li>
            <li>
              <b className="text-white">Download karo</b> — bara laal Download button dabao,
              photo seedha tumhare phone/computer mein save ho jayegi.
            </li>
          </ol>
          <p className="mt-4 text-xs text-zinc-500 leading-relaxed">
            Free license note: Photos Openverse, Pexels aur Pixabay se aati hain — ye
            free-license photos hain. Kuch photos par photographer ko credit dena parta hai,
            wo har photo par likha hota hai. Photos ko dobara becha nahi ja sakta.
          </p>
        </section>
      </main>

      <footer className="border-t border-line py-4 text-center text-xs text-zinc-500">
        MABA Photos — Openverse · Pexels · Pixabay se free photos
      </footer>

      {/* Preview modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 p-0 sm:p-6"
          onClick={() => setSelected(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Photo preview"
        >
          <div
            className="fade-up w-full max-w-3xl rounded-t-3xl sm:rounded-3xl overflow-hidden border border-line bg-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="max-h-[65vh] overflow-hidden bg-black flex items-center justify-center">
              <img
                src={selected.url}
                alt={selected.title}
                className="max-h-[65vh] w-auto max-w-full object-contain"
              />
            </div>
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-bold text-lg truncate">{selected.title}</h3>
                  <p className="text-sm text-zinc-400 mt-0.5">
                    📷 {selected.creator} · {SOURCE_LABEL[selected.source] ?? selected.source}
                  </p>
                  <p className="text-xs text-zinc-500 mt-1">{selected.license}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="shrink-0 rounded-full border border-line px-3 py-1.5 text-sm text-zinc-300 hover:border-accent hover:text-white"
                  aria-label="Band karo"
                >
                  ✕
                </button>
              </div>
              <div className="mt-4 flex flex-col sm:flex-row gap-2">
                <a
                  href={`/api/download?url=${encodeURIComponent(selected.url)}`}
                  className="flex-1 text-center rounded-full bg-accent px-6 py-3.5 font-bold text-white hover:brightness-110 active:scale-95 transition"
                >
                  ⬇ Download karo
                </a>
                <a
                  href={selected.pageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 text-center rounded-full border border-line px-6 py-3.5 font-bold text-zinc-200 hover:border-accent transition"
                >
                  Original kholo ↗
                </a>
              </div>
              <p className="mt-3 text-[11px] text-zinc-500 text-center">
                Agar download seedha na ho to &ldquo;Original kholo&rdquo; se photo khol kar wahan
                se save kar lo.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
