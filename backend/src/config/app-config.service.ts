import { Injectable } from '@nestjs/common';
import type { Env } from './env.schema';

/** Typed access to the parsed environment; nothing else reads process.env. */
@Injectable()
export class AppConfigService {
  constructor(private readonly env: Env) {}

  get port(): number {
    return this.env.port;
  }
  get corsOrigins(): string[] {
    return this.env.corsOrigins;
  }
  get openrouterApiKey(): string | undefined {
    return this.env.openrouterApiKey;
  }
  get inceptionApiKey(): string | undefined {
    return this.env.inceptionApiKey;
  }
  get inceptionModel(): string {
    return this.env.inceptionModel;
  }
  get inceptionMaxTokens(): number {
    return this.env.inceptionMaxTokens;
  }
  get jevModel(): string {
    return this.env.jevModel;
  }
  get gifProvider(): Env['gifProvider'] {
    return this.env.gifProvider;
  }
  get gifApiKey(): string | undefined {
    return this.env.gifApiKey;
  }
  get telemetryEnabled(): boolean {
    return this.env.telemetryEnabled;
  }
}
