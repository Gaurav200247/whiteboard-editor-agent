import { ImagesService, type ImageSettings } from './images.service';

const png = Buffer.from('89504e470d0a1a0a', 'hex');

function res(body: unknown, init: { type?: string; ok?: boolean } = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
  return {
    ok: init.ok ?? true,
    status: init.ok === false ? 500 : 200,
    headers: { get: () => init.type ?? 'application/json' },
    arrayBuffer: () =>
      Promise.resolve(
        buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      ),
    json: () => Promise.resolve(body),
  } as unknown as Response;
}

const make = (settings: ImageSettings, fetchFn: jest.Mock) =>
  new ImagesService(settings, fetchFn);

describe('ImagesService', () => {
  it('is unavailable with no provider, or a real provider without a key', () => {
    expect(make({ provider: 'none' }, jest.fn()).status()).toEqual({
      available: false,
      provider: 'none',
    });
    expect(make({ provider: 'giphy' }, jest.fn()).status().available).toBe(
      false,
    );
    expect(
      make({ provider: 'giphy', apiKey: 'k' }, jest.fn()).status().available,
    ).toBe(true);
    expect(make({ provider: 'stub' }, jest.fn()).status().available).toBe(true);
  });

  it('the stub draws a face locally, with no network call', async () => {
    const fetchFn = jest.fn();
    const found = await make({ provider: 'stub' }, fetchFn).search('happy');
    expect(found?.dataUrl).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('searches Giphy for a safe-rated still and returns it as a data url', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(
        res({
          data: [
            {
              title: 'happy dance',
              images: {
                fixed_height_still: {
                  url: 'https://media1.giphy.com/media/x/200_s.gif',
                },
              },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(res(png, { type: 'image/gif' }));
    const found = await make(
      { provider: 'giphy', apiKey: 'secret' },
      fetchFn,
    ).search('happy');
    const searchUrl = String(fetchFn.mock.calls[0][0]);
    expect(searchUrl).toContain('api.giphy.com/v1/gifs/search');
    expect(searchUrl).toContain('rating=g');
    expect(searchUrl).toContain('q=happy');
    expect(found).toMatchObject({
      title: 'happy dance',
      mimeType: 'image/gif',
    });
    expect(found?.dataUrl).toBe(
      `data:image/gif;base64,${png.toString('base64')}`,
    );
  });

  it('searches Klipy and reads the first file url', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(
        res({
          result: true,
          data: {
            data: [
              {
                title: 'sad',
                file: {
                  md: { gif: { url: 'https://static.klipy.com/a.gif' } },
                },
              },
            ],
          },
        }),
      )
      .mockResolvedValueOnce(res(png, { type: 'image/gif' }));
    const found = await make(
      { provider: 'klipy', apiKey: 'k' },
      fetchFn,
    ).search('sad');
    expect(String(fetchFn.mock.calls[0][0])).toContain(
      'api.klipy.com/api/v1/k/gifs/search',
    );
    expect(found?.title).toBe('sad');
  });

  it('returns null when nothing matches', async () => {
    const fetchFn = jest.fn().mockResolvedValueOnce(res({ data: [] }));
    expect(
      await make({ provider: 'giphy', apiKey: 'k' }, fetchFn).search('zzz'),
    ).toBeNull();
  });

  it('refuses an image hosted somewhere unexpected, and one that is too large', async () => {
    const offHost = jest.fn().mockResolvedValueOnce(
      res({
        data: [
          {
            images: {
              fixed_height_still: { url: 'https://evil.example/a.gif' },
            },
          },
        ],
      }),
    );
    expect(
      await make({ provider: 'giphy', apiKey: 'k' }, offHost).search('x'),
    ).toBeNull();
    expect(offHost).toHaveBeenCalledTimes(1);

    const big = jest
      .fn()
      .mockResolvedValueOnce(
        res({
          data: [
            {
              images: {
                fixed_height_still: { url: 'https://media.giphy.com/a.gif' },
              },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        res(Buffer.alloc(3 * 1024 * 1024), { type: 'image/gif' }),
      );
    expect(
      await make({ provider: 'giphy', apiKey: 'k' }, big).search('x'),
    ).toBeNull();
  });

  it('never leaks the api key into an error', async () => {
    const fetchFn = jest.fn().mockResolvedValueOnce(res({}, { ok: false }));
    await expect(
      make({ provider: 'giphy', apiKey: 'topsecret' }, fetchFn).search('x'),
    ).rejects.not.toThrow(/topsecret/);
  });
});
