// Shared photo type for MABA Photos.
// Har photo ek hi shape mein hoti hai, chahe wo kisi bhi source se aayi ho.

export type PhotoSource = "Openverse" | "Pexels" | "Pixabay";

export interface Photo {
  id: string;
  /** Direct image file URL (download / dikhane ke liye). */
  url: string;
  /** Chhoti preview image (grid ke liye). */
  thumbUrl: string;
  /** Source site par photo ka page (credit / original). */
  pageUrl: string;
  title: string;
  creator: string;
  source: PhotoSource;
  /** Chhoti license note, Roman Urdu mein. */
  license: string;
  width?: number;
  height?: number;
}

/** Har page par kitni photos dikhani hain. */
export const PAGE_SIZE = 24;
