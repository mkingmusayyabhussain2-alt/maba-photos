"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Photo } from "@/lib/photos";

const CATEGORIES = [
  "Nature",
  "Mountains",
  "Beach",
  "Ocean",
  "Forest",
  "Sunset",
  "Animals",
  "Dogs",
  "Cats",
  "Birds",
  "Cars",
  "Bikes",
  "Food",
  "City",
  "Architecture",
  "People",
  "Technology",
  "Space",
  "Sports",
  "Travel",
  "Flowers",
  "Love",
  "Music",
  "Art",
  "Fashion",
  "Business",
  "Winter",
  "Wallpapers",
];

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

/** A photo the user uploaded — stored only in this browser's localStorage. */
interface UploadedPhoto {
  id: string;
  /** JPEG data URL (downscaled before storing). */
  url: string;
  title: string;
  width?: number;
  height?: number;
  createdAt: number;
}

interface ProfileData {
  name: string;
  /** JPEG data URL, or null when no photo was picked. */
  photo: string | null;
}

const PROFILE_KEY = "maba-photos-profile";
const UPLOADS_KEY = "maba-photos-uploads";
const FAVORITES_KEY = "maba-photos-favorites";

/** A saved favorite: API photos store a snapshot; uploads store only the id
    (the image itself already lives in the uploads list). */
type FavoriteEntry =
  | { id: string; kind: "api"; photo: Photo }
  | { id: string; kind: "upload" };

function isUploaded(p: Photo | UploadedPhoto): p is UploadedPhoto {
  return (p as UploadedPhoto).createdAt !== undefined;
}

/** Read an image file and downscale it to a JPEG data URL (max width px). */
function fileToDataUrl(
  file: File,
  maxWidth: number,
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.naturalWidth);
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Canvas not supported"));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(objectUrl);
      resolve({ dataUrl: canvas.toDataURL("image/jpeg", 0.85), width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read that image."));
    };
    img.src = objectUrl;
  });
}

export default function Home() {
  const [input, setInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState<Photo | UploadedPhoto | null>(null);

  // Local profile + uploads + favorites (this device only, localStorage).
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [uploads, setUploads] = useState<UploadedPhoto[]>([]);
  const [favorites, setFavorites] = useState<FavoriteEntry[]>([]);
  const [shareNote, setShareNote] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftPhoto, setDraftPhoto] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState("");
  const profilePhotoRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  // Load the local profile + uploads once, on the client.
  useEffect(() => {
    try {
      const p = localStorage.getItem(PROFILE_KEY);
      if (p) setProfile(JSON.parse(p) as ProfileData);
    } catch {
      // Corrupt storage — start fresh.
    }
    try {
      const u = localStorage.getItem(UPLOADS_KEY);
      if (u) setUploads(JSON.parse(u) as UploadedPhoto[]);
    } catch {
      // Corrupt storage — start fresh.
    }
    try {
      const f = localStorage.getItem(FAVORITES_KEY);
      if (f) setFavorites(JSON.parse(f) as FavoriteEntry[]);
    } catch {
      // Corrupt storage — start fresh.
    }
  }, []);

  const runSearch = useCallback(async (q: string, p: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&page=${p}`);
      const data = (await res.json()) as SearchResponse;
      if (!res.ok) {
        setError(data.error || "Something went wrong — try again.");
        if (!append) setPhotos([]);
        return;
      }
      setHasMore(data.hasMore);
      setPhotos((prev) => {
        if (!append) return data.photos;
        // The next page sometimes repeats a photo from the previous page
        // (a source's pagination isn't always stable) — remove duplicates.
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...data.photos.filter((p) => !seen.has(p.id))];
      });
    } catch {
      setError("No response from the internet or server — try again.");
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

  // Shuffle — pick a random category and a random page (1-5) and load it.
  // Used on first load (so every refresh shows different photos) and by the
  // Shuffle button in the bottom bar. No fake photos — live search.
  const shuffle = useCallback(() => {
    const category = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
    const randomPage = 1 + Math.floor(Math.random() * 5);
    setInput(category);
    setActiveQuery(category);
    setPage(randomPage);
    setSearched(true);
    void runSearch(category, randomPage, false);
  }, [runSearch]);

  useEffect(() => {
    shuffle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadMore = () => {
    const next = page + 1;
    setPage(next);
    void runSearch(activeQuery, next, true);
  };

  // Close modals with ESC.
  useEffect(() => {
    if (!selected && !profileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelected(null);
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, profileOpen]);

  const openProfile = () => {
    setDraftName(profile?.name ?? "");
    setDraftPhoto(profile?.photo ?? null);
    setEditingProfile(!profile);
    setUploadError("");
    setProfileOpen(true);
  };

  const saveProfile = () => {
    const name = draftName.trim();
    if (!name) return;
    const data: ProfileData = { name, photo: draftPhoto };
    setProfile(data);
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(data));
    } catch {
      // Storage full — the profile still shows for this session.
    }
    setEditingProfile(false);
  };

  const removeProfile = () => {
    setProfile(null);
    setDraftName("");
    setDraftPhoto(null);
    setEditingProfile(true);
    try {
      localStorage.removeItem(PROFILE_KEY);
    } catch {
      // Ignore.
    }
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError("");
    const next: UploadedPhoto[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) continue;
      try {
        const { dataUrl, width, height } = await fileToDataUrl(file, 1200);
        next.push({
          id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          url: dataUrl,
          title: file.name.replace(/\.[^.]+$/, "") || "My photo",
          width,
          height,
          createdAt: Date.now(),
        });
      } catch {
        setUploadError("One photo could not be read.");
      }
    }
    if (next.length === 0) return;
    const merged = [...next, ...uploads];
    try {
      localStorage.setItem(UPLOADS_KEY, JSON.stringify(merged));
      setUploads(merged);
    } catch {
      setUploadError(
        "Not enough space on this device — delete some uploads first, then try again.",
      );
    }
  };

  const deleteUpload = (id: string) => {
    const merged = uploads.filter((u) => u.id !== id);
    setUploads(merged);
    try {
      localStorage.setItem(UPLOADS_KEY, JSON.stringify(merged));
    } catch {
      // Ignore.
    }
    const favs = favorites.filter((f) => f.id !== id);
    setFavorites(favs);
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favs));
    } catch {
      // Ignore.
    }
    if (selected && isUploaded(selected) && selected.id === id) setSelected(null);
  };

  // Favorites — saved on this device only (localStorage).
  const isFavorite = (id: string) => favorites.some((f) => f.id === id);

  const toggleFavorite = (item: Photo | UploadedPhoto) => {
    const next = isFavorite(item.id)
      ? favorites.filter((f) => f.id !== item.id)
      : [
          ...favorites,
          isUploaded(item)
            ? { id: item.id, kind: "upload" as const }
            : { id: item.id, kind: "api" as const, photo: item },
        ];
    setFavorites(next);
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    } catch {
      // Storage full — the favorite still shows for this session.
    }
  };

  /** Resolve a favorite entry back to a photo (uploads are looked up live). */
  const resolveFavorite = (entry: FavoriteEntry): Photo | UploadedPhoto | null => {
    if (entry.kind === "api") return entry.photo;
    return uploads.find((u) => u.id === entry.id) ?? null;
  };

  // Share — Web Share API first, clipboard link as the fallback.
  const sharePhoto = async () => {
    if (!selected) return;
    const url = isUploaded(selected) ? window.location.href : selected.pageUrl;
    const text = `${selected.title} — MABA Photos`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "MABA Photos", text, url });
        return;
      } catch (e) {
        // The user cancelled the share sheet — do nothing.
        if ((e as Error)?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareNote("Link copied");
    } catch {
      setShareNote("Could not copy the link");
    }
    window.setTimeout(() => setShareNote(""), 2500);
  };

  // Clear the share feedback whenever a different photo is opened.
  useEffect(() => {
    setShareNote("");
  }, [selected]);

  return (
    <div className="flex flex-col flex-1">
      <main className="mx-auto w-full max-w-6xl px-4 pb-32 flex-1">
        {/* Loading — tall masonry skeletons */}
        {loading && (
          <div className="mt-8 columns-2 sm:columns-3 lg:columns-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="mb-4 break-inside-avoid rounded-2xl bg-panel animate-pulse aspect-[3/4]"
              />
            ))}
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div className="mt-10 rounded-2xl border border-line bg-panel p-8 text-center">
            <p className="text-lg font-bold">Oops, something went wrong</p>
            <p className="text-zinc-400 mt-1">{error}</p>
            <button
              type="button"
              onClick={() => search(activeQuery || input)}
              className="mt-4 rounded-full bg-accent px-5 py-2 text-sm font-bold text-white hover:brightness-110"
            >
              Try again
            </button>
          </div>
        )}

        {/* Empty state — no fake photos */}
        {!loading && !error && searched && photos.length === 0 && uploads.length === 0 && (
          <div className="mt-10 rounded-2xl border border-line bg-panel p-8 text-center">
            <p className="text-2xl">🔍</p>
            <p className="text-lg font-bold mt-2">Nothing found</p>
            <p className="text-zinc-400 mt-1">
              No photos found for &ldquo;{activeQuery}&rdquo;. Try another word — like
              &ldquo;dog&rdquo;, &ldquo;car&rdquo; or &ldquo;mountains&rdquo;.
            </p>
          </div>
        )}

        {/* My Uploads — this device only */}
        {uploads.length > 0 && (
          <section className="mt-8">
            <p className="mb-3 text-sm font-bold text-zinc-200">My Uploads</p>
            <div className="columns-2 sm:columns-3 lg:columns-4 gap-4">
              {uploads.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setSelected(u)}
                  aria-label={u.title}
                  className="fade-up group mb-4 block w-full break-inside-avoid rounded-2xl overflow-hidden border border-line bg-panel hover:border-accent transition"
                >
                  <div className="aspect-[3/4] overflow-hidden bg-zinc-900">
                    <img
                      src={u.url}
                      alt={u.title}
                      loading="lazy"
                      className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                    />
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Results grid */}
        {!loading && photos.length > 0 && (
          <>
            <p className="mt-8 mb-3 text-sm text-zinc-400">
              &ldquo;{activeQuery}&rdquo; — {photos.length} photos found
            </p>
            {/* Pinterest-style masonry: CSS columns, every card a tall
                portrait frame (3:4, cropped) — the preview still shows the
                full original photo. */}
            <div className="columns-2 sm:columns-3 lg:columns-4 gap-4">
              {photos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setSelected(photo)}
                  aria-label={photo.title}
                  className="fade-up group mb-4 block w-full break-inside-avoid rounded-2xl overflow-hidden border border-line bg-panel hover:border-accent transition"
                >
                  <div className="aspect-[3/4] overflow-hidden bg-zinc-900">
                    <img
                      src={photo.thumbUrl}
                      alt={photo.title}
                      loading="lazy"
                      className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                    />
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
                  {loadingMore ? "Loading..." : "Show more"}
                </button>
              </div>
            )}
          </>
        )}

        {/* How it works */}
        <section className="mt-14 rounded-2xl border border-line bg-panel p-6">
          <h2 className="text-lg font-bold">How does it work?</h2>
          <ol className="mt-3 space-y-2 text-sm text-zinc-300 list-decimal list-inside">
            <li>
              <b className="text-white">Search</b> — type the photo you want in the
              search bar at the bottom.
            </li>
            <li>
              <b className="text-white">Pick a photo</b> — click a photo to see a large
              preview, along with the photographer and license.
            </li>
            <li>
              <b className="text-white">Download in 4K</b> — press the big red Download 4K
              button and the photo saves in the highest quality available, straight to
              your phone or computer.
            </li>
            <li>
              <b className="text-white">Save favorites</b> — tap the heart on any photo
              to keep it in your profile, and tap Shuffle for a fresh surprise.
            </li>
          </ol>
          <p className="mt-4 text-xs text-zinc-500 leading-relaxed">
            Photos are free-license photos from public libraries. Some photos require
            crediting the photographer, which is written on each photo. Photos cannot be
            resold.
          </p>
        </section>
      </main>

      <footer className="border-t border-line py-4 text-center text-xs text-zinc-500">
        MABA Photos
      </footer>

      {/* Spacer so the fixed bottom bar never covers content */}
      <div className="h-24 shrink-0" aria-hidden="true" />

      {/* Bottom bar — big search + Profile */}
      <div className="fixed bottom-0 inset-x-0 z-40 border-t border-line bg-[#0b0b0b]/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-3">
          <form
            className="flex min-w-0 flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              search(input);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Search photos..."
              className="flex-1 min-w-0 rounded-full border border-line bg-panel px-5 py-3.5 text-base text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-accent"
              aria-label="Search photos"
            />
            <button
              type="submit"
              className="shrink-0 rounded-full bg-accent px-4 sm:px-6 py-3.5 text-base font-bold text-white hover:brightness-110 active:scale-95 transition"
            >
              Search
            </button>
          </form>
          <button
            type="button"
            onClick={() => {
              shuffle();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            aria-label="Shuffle — load random photos"
            title="Shuffle"
            className="flex shrink-0 items-center justify-center rounded-full border border-line bg-panel px-3 py-3.5 text-zinc-100 hover:border-accent transition active:scale-95"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M16 3h5v5" />
              <path d="M4 20 21 3" />
              <path d="M21 16v5h-5" />
              <path d="m15 15 6 6" />
              <path d="M4 4l5 5" />
            </svg>
          </button>
          <button
            type="button"
            onClick={openProfile}
            className="relative flex shrink-0 items-center gap-2 rounded-full border border-line bg-panel px-3 sm:px-4 py-3 text-sm font-bold text-zinc-100 hover:border-accent transition active:scale-95"
          >
            {profile?.photo ? (
              <img
                src={profile.photo}
                alt=""
                className="h-6 w-6 rounded-full object-cover"
              />
            ) : null}
            Profile
            {favorites.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-white">
                {favorites.length > 99 ? "99+" : favorites.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Profile + My Uploads modal — local only, nothing leaves this device */}
      {profileOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 p-0 sm:p-6"
          onClick={() => setProfileOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Profile"
        >
          <div
            className="fade-up w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-line bg-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-bold text-lg">Profile</h3>
                <button
                  type="button"
                  onClick={() => setProfileOpen(false)}
                  className="shrink-0 rounded-full border border-line px-3 py-1.5 text-sm text-zinc-300 hover:border-accent hover:text-white"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>

              {profile && !editingProfile ? (
                <>
                  <div className="mt-4 flex items-center gap-4">
                    {profile.photo ? (
                      <img
                        src={profile.photo}
                        alt={profile.name}
                        className="h-16 w-16 rounded-full object-cover border border-line"
                      />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-accent/20 border border-accent/40 text-2xl font-bold text-accent">
                        {profile.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-bold text-lg truncate">{profile.name}</p>
                      <p className="text-xs text-zinc-500">
                        Your uploads stay on this device
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingProfile(true)}
                      className="rounded-full border border-line px-5 py-2 text-sm font-bold text-zinc-200 hover:border-accent transition"
                    >
                      Edit profile
                    </button>
                    <button
                      type="button"
                      onClick={removeProfile}
                      className="rounded-full border border-line px-5 py-2 text-sm font-bold text-red-400 hover:border-red-400 transition"
                    >
                      Remove profile
                    </button>
                  </div>
                </>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveProfile();
                  }}
                  className="mt-4 space-y-3"
                >
                  <div>
                    <label
                      htmlFor="profile-name"
                      className="text-sm font-bold text-zinc-200"
                    >
                      Display name
                    </label>
                    <input
                      id="profile-name"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder="Your name"
                      required
                      className="mt-1 w-full rounded-full border border-line bg-black/40 px-5 py-3 text-base text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-zinc-200">Profile photo</p>
                    <div className="mt-2 flex items-center gap-3">
                      {draftPhoto ? (
                        <img
                          src={draftPhoto}
                          alt="Profile preview"
                          className="h-14 w-14 rounded-full object-cover border border-line"
                        />
                      ) : null}
                      <button
                        type="button"
                        onClick={() => profilePhotoRef.current?.click()}
                        className="rounded-full border border-line px-4 py-2 text-sm font-bold text-zinc-200 hover:border-accent transition"
                      >
                        Choose photo
                      </button>
                      {draftPhoto ? (
                        <button
                          type="button"
                          onClick={() => setDraftPhoto(null)}
                          className="text-sm text-zinc-400 hover:text-white"
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                    <input
                      ref={profilePhotoRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          try {
                            const r = await fileToDataUrl(f, 512);
                            setDraftPhoto(r.dataUrl);
                          } catch {
                            // Ignore unreadable files.
                          }
                        }
                        e.target.value = "";
                      }}
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="submit"
                      className="rounded-full bg-accent px-6 py-3 text-sm font-bold text-white hover:brightness-110 active:scale-95 transition"
                    >
                      Save profile
                    </button>
                    {profile ? (
                      <button
                        type="button"
                        onClick={() => setEditingProfile(false)}
                        className="rounded-full border border-line px-5 py-3 text-sm font-bold text-zinc-200 hover:border-accent transition"
                      >
                        Cancel
                      </button>
                    ) : null}
                  </div>
                </form>
              )}

              {/* My Uploads */}
              <div className="mt-6 border-t border-line pt-5">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="font-bold">My Uploads</h4>
                  <button
                    type="button"
                    onClick={() => uploadRef.current?.click()}
                    className="rounded-full bg-accent px-4 py-2 text-sm font-bold text-white hover:brightness-110 active:scale-95 transition"
                  >
                    + Upload Photo
                  </button>
                </div>
                <p className="mt-1 text-xs text-zinc-500">
                  Your uploads stay on this device — they are not shared or sent
                  anywhere.
                </p>
                {uploadError ? (
                  <p className="mt-2 text-xs text-red-400">{uploadError}</p>
                ) : null}
                <input
                  ref={uploadRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
                {uploads.length === 0 ? (
                  <p className="mt-3 text-sm text-zinc-500">
                    No uploads yet — tap Upload Photo to add your own pictures.
                  </p>
                ) : (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {uploads.map((u) => (
                      <div key={u.id} className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(u);
                            setProfileOpen(false);
                          }}
                          className="block aspect-square w-full overflow-hidden rounded-xl border border-line hover:border-accent transition"
                        >
                          <img
                            src={u.url}
                            alt={u.title}
                            className="h-full w-full object-cover"
                          />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${u.title}`}
                          onClick={() => deleteUpload(u.id)}
                          className="absolute top-1 right-1 rounded-full bg-black/70 px-2 py-0.5 text-xs font-bold text-white hover:bg-accent"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* My Favorites — saved on this device only */}
              <div className="mt-6 border-t border-line pt-5">
                <h4 className="font-bold">My Favorites</h4>
                <p className="mt-1 text-xs text-zinc-500">
                  Photos you saved with the heart — kept on this device only.
                </p>
                {favorites.length === 0 ? (
                  <p className="mt-3 text-sm text-zinc-500">
                    No favorites yet — tap the heart on any photo to save it here.
                  </p>
                ) : (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {favorites.map((entry) => {
                      const fav = resolveFavorite(entry);
                      if (!fav) return null;
                      return (
                        <div key={entry.id} className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              setSelected(fav);
                              setProfileOpen(false);
                            }}
                            className="block aspect-[3/4] w-full overflow-hidden rounded-xl border border-line hover:border-accent transition"
                          >
                            <img
                              src={isUploaded(fav) ? fav.url : fav.thumbUrl}
                              alt={fav.title}
                              className="h-full w-full object-cover"
                            />
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${fav.title} from favorites`}
                            onClick={() => toggleFavorite(fav)}
                            className="absolute top-1 right-1 rounded-full bg-black/70 px-2 py-0.5 text-xs font-bold text-white hover:bg-accent"
                          >
                            ✕
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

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
                    {isUploaded(selected)
                      ? `${profile?.name ?? "You"} · Your upload`
                      : `${selected.creator} · ${SOURCE_LABEL[selected.source] ?? selected.source}`}
                  </p>
                  <p className="text-xs text-zinc-500 mt-1">
                    {isUploaded(selected) ? (
                      <>
                        Stored on this device only
                        {selected.width && selected.height
                          ? ` · ${selected.width} × ${selected.height}`
                          : ""}
                      </>
                    ) : (
                      <>
                        {selected.license}
                        {selected.width && selected.height
                          ? ` · ${selected.width} × ${selected.height}`
                          : ""}
                      </>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="shrink-0 rounded-full border border-line px-3 py-1.5 text-sm text-zinc-300 hover:border-accent hover:text-white"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
              <div className="mt-4 flex flex-col sm:flex-row gap-2">
                {isUploaded(selected) ? (
                  <a
                    href={selected.url}
                    download={`${selected.title || "photo"}.jpg`}
                    className="flex-1 text-center rounded-full bg-accent px-6 py-3.5 font-bold text-white hover:brightness-110 active:scale-95 transition"
                  >
                    ⬇ Download 4K
                  </a>
                ) : (
                  <a
                    href={`/api/download?url=${encodeURIComponent(selected.url)}`}
                    className="flex-1 text-center rounded-full bg-accent px-6 py-3.5 font-bold text-white hover:brightness-110 active:scale-95 transition"
                  >
                    ⬇ Download 4K
                  </a>
                )}
                {!isUploaded(selected) && (
                  <a
                    href={selected.pageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 text-center rounded-full border border-line px-6 py-3.5 font-bold text-zinc-200 hover:border-accent transition"
                  >
                    Open original ↗
                  </a>
                )}
              </div>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => toggleFavorite(selected)}
                  aria-pressed={isFavorite(selected.id)}
                  className={`flex-1 rounded-full border px-6 py-3 font-bold transition active:scale-95 ${
                    isFavorite(selected.id)
                      ? "border-accent bg-accent text-white"
                      : "border-line text-zinc-200 hover:border-accent"
                  }`}
                >
                  {isFavorite(selected.id) ? "♥ Saved" : "♡ Save to Favorites"}
                </button>
                <button
                  type="button"
                  onClick={() => void sharePhoto()}
                  className="flex-1 rounded-full border border-line px-6 py-3 font-bold text-zinc-200 hover:border-accent transition active:scale-95"
                >
                  ↗ Share
                </button>
              </div>
              {shareNote ? (
                <p className="mt-2 text-center text-xs font-bold text-accent">
                  {shareNote}
                </p>
              ) : null}
              <p className="mt-3 text-[11px] text-zinc-500 text-center">
                If the download doesn&apos;t start, open the photo with &ldquo;Open
                original&rdquo; and save it from there.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
