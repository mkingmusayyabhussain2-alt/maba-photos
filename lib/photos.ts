// Shared photo type for MABA Photos.
// Every photo has the same shape, whichever source it came from.

export type PhotoSource = "Openverse" | "Pexels" | "Pixabay";

export interface Photo {
  id: string;
  /** Direct image file URL (for download / display). */
  url: string;
  /** Small preview image (for the grid). */
  thumbUrl: string;
  /** The photo's page on the source site (credit / original). */
  pageUrl: string;
  title: string;
  creator: string;
  source: PhotoSource;
  /** Short license note, in English. */
  license: string;
  width?: number;
  height?: number;
}

/** How many photos to show per page. */
export const PAGE_SIZE = 24;
