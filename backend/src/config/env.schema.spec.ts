import { parseEnv } from './env.schema';

describe('parseEnv', () => {
  it('applies the documented defaults', () => {
    const env = parseEnv({});
    expect(env.port).toBe(4100);
    expect(env.inceptionModel).toBe('mercury-2');
    expect(env.inceptionMaxTokens).toBe(4096);
    expect(env.jevModel).toBe('typesafe/jev-1.14');
    expect(env.telemetryEnabled).toBe(true);
    expect(env.corsOrigins).toEqual(['http://localhost:5174']);
  });

  it('keeps images off until a provider is chosen, and reads the key', () => {
    expect(parseEnv({}).gifProvider).toBe('none');
    const env = parseEnv({ GIF_PROVIDER: 'klipy', GIF_API_KEY: ' k ' });
    expect(env.gifProvider).toBe('klipy');
    expect(env.gifApiKey).toBe('k');
    expect(() => parseEnv({ GIF_PROVIDER: 'tenor' })).toThrow(/GIF_PROVIDER/);
  });

  it('lets SERVER_PORT override PORT', () => {
    expect(parseEnv({ SERVER_PORT: '5000', PORT: '4100' }).port).toBe(5000);
  });

  it('turns telemetry off with TELEMETRY_ENABLED=false', () => {
    expect(parseEnv({ TELEMETRY_ENABLED: 'false' }).telemetryEnabled).toBe(
      false,
    );
  });

  it('trims pasted api keys and treats blank as unset', () => {
    expect(parseEnv({ INCEPTION_API_KEY: ' abc \r\n' }).inceptionApiKey).toBe(
      'abc',
    );
    expect(
      parseEnv({ OPENROUTER_API_KEY: '  ' }).openrouterApiKey,
    ).toBeUndefined();
  });
});
