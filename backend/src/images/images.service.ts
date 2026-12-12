import { Injectable, Logger } from '@nestjs/common';

export type ImageProvider = 'none' | 'stub' | 'klipy' | 'giphy';

export interface ImageSettings {
  provider: ImageProvider;
  apiKey?: string;
}

export interface ImageStatus {
  available: boolean;
  provider: ImageProvider;
}

export interface FoundImage {
  dataUrl: string;
  mimeType: string;
  title: string;
}

const MAX_BYTES = 1.5 * 1024 * 1024;
const TIMEOUT_MS = 8000;
/** Only these hosts are ever downloaded from, whatever a provider's response says. */
const ALLOWED_HOSTS = [/(^|\.)giphy\.com$/, /(^|\.)klipy\.(com|co)$/];
const IMAGE_TYPES = /^image\/(gif|png|jpe?g|webp|avif)$/;

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null =>
  v && typeof v === 'object' ? (v as Json) : null;
const url = (v: unknown): string | null => {
  const u = obj(v)?.url;
  return typeof u === 'string' ? u : null;
};

/** First usable image url in a Klipy item, whichever size or format it lists first. */
function klipyUrl(item: Json): string | null {
  const file = obj(item.file);
  if (!file) return null;
  for (const size of ['md', 'sm', 'hd', 'xs']) {
    const formats = obj(file[size]);
    if (!formats) continue;
    for (const fmt of ['gif', 'png', 'jpg', 'webp']) {
      const u = url(formats[fmt]);
      if (u) return u;
    }
  }
  return null;
}

/** A still frame, which is all the board can show: Excalidraw does not animate gifs. */
function giphyUrl(item: Json): string | null {
  const images = obj(item.images);
  return (
    url(images?.fixed_height_still) ??
    url(images?.fixed_height) ??
    url(images?.original_still)
  );
}

const FACES: Record<string, { mouth: string; fill: string }> = {
  happy: { mouth: 'M30 60 Q50 80 70 60', fill: '#FDE68A' },
  sad: { mouth: 'M30 72 Q50 54 70 72', fill: '#BFDBFE' },
  angry: { mouth: 'M32 70 L68 70', fill: '#FCA5A5' },
};

/** A small drawn face for dev and tests, chosen by the mood word in the query. */
function stubFace(query: string): FoundImage {
  const q = query.toLowerCase();
  const key = /sad|cry|unhappy|down/.test(q)
    ? 'sad'
    : /angry|mad|rage|frustrat/.test(q)
      ? 'angry'
      : 'happy';
  const face = FACES[key];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="${face.fill}" stroke="#334155" stroke-width="3"/><circle cx="35" cy="40" r="5" fill="#334155"/><circle cx="65" cy="40" r="5" fill="#334155"/><path d="${face.mouth}" fill="none" stroke="#334155" stroke-width="4" stroke-linecap="round"/></svg>`;
  return {
    dataUrl: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
    mimeType: 'image/svg+xml',
    title: `${key} face`,
  };
}

@Injectable()
export class ImagesService {
  private readonly logger = new Logger(ImagesService.name);

  constructor(
    private readonly settings: ImageSettings,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  status(): ImageStatus {
    const { provider, apiKey } = this.settings;
    const available =
      provider === 'stub' ||
      ((provider === 'klipy' || provider === 'giphy') && !!apiKey);
    return { available, provider };
  }

  /** The best match for a query as an inline image, or null when nothing usable was found. */
  async search(query: string): Promise<FoundImage | null> {
    if (!this.status().available) return null;
    if (this.settings.provider === 'stub') return stubFace(query);

    const hit = await this.firstHit(query);
    if (!hit) return null;
    return this.download(hit.url, hit.title);
  }

  private async firstHit(
    query: string,
  ): Promise<{ url: string; title: string } | null> {
    const { provider, apiKey } = this.settings;
    const q = encodeURIComponent(query.slice(0, 80));
    const endpoint =
      provider === 'giphy'
        ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(apiKey ?? '')}&q=${q}&limit=5&rating=g`
        : `https://api.klipy.com/api/v1/${encodeURIComponent(apiKey ?? '')}/gifs/search?q=${q}&per_page=5&rating=g`;
    const body = await this.getJson(endpoint);
    const list = provider === 'giphy' ? body.data : obj(body.data)?.data;
    if (!Array.isArray(list)) return null;
    for (const raw of list) {
      const item = obj(raw);
      if (!item) continue;
      const u = provider === 'giphy' ? giphyUrl(item) : klipyUrl(item);
      if (u && this.allowed(u)) {
        return {
          url: u,
          title: typeof item.title === 'string' ? item.title : query,
        };
      }
    }
    return null;
  }

  private allowed(raw: string): boolean {
    try {
      const u = new URL(raw);
      return (
        u.protocol === 'https:' && ALLOWED_HOSTS.some((h) => h.test(u.hostname))
      );
    } catch {
      return false;
    }
  }

  /** Errors name the provider and status only: the request url carries the api key. */
  private async getJson(endpoint: string): Promise<Json> {
    const res = await this.guarded(endpoint);
    return obj(await res.json()) ?? {};
  }

  private async download(
    source: string,
    title: string,
  ): Promise<FoundImage | null> {
    const res = await this.guarded(source);
    const mimeType = (res.headers.get('content-type') ?? '')
      .split(';')[0]
      .trim();
    if (!IMAGE_TYPES.test(mimeType)) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_BYTES) {
      this.logger.warn(`image skipped: ${bytes.length} bytes`);
      return null;
    }
    return {
      dataUrl: `data:${mimeType};base64,${bytes.toString('base64')}`,
      mimeType,
      title,
    };
  }

  private async guarded(target: string): Promise<Response> {
    let res: Response;
    try {
      res = await this.fetchFn(target, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new Error(
        `The ${this.settings.provider} image service did not respond.`,
      );
    }
    if (!res.ok) {
      throw new Error(
        `The ${this.settings.provider} image service returned ${res.status}.`,
      );
    }
    return res;
  }
}
