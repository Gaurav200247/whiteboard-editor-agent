import { BASE_URL } from "./BASE_URL";

export interface ImageStatus {
  available: boolean;
  provider: string;
}

export type PictureResult = { found: false } | { found: true; dataUrl: string; mimeType: string; title: string };

export async function fetchImageStatus(): Promise<ImageStatus> {
  const res = await fetch(`${BASE_URL}/images/status`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Server returned ${res.status}`);
  return res.json() as Promise<ImageStatus>;
}

/** The best picture for a query, downloaded by the backend so the browser never sees the provider's key. */
export async function fetchPicture(query: string): Promise<PictureResult> {
  const res = await fetch(`${BASE_URL}/images/search?q=${encodeURIComponent(query)}`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error("The picture service could not be reached.");
  return res.json() as Promise<PictureResult>;
}
