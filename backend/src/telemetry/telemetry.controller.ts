import { Controller, Get } from '@nestjs/common';
import { TelemetryService } from './telemetry.service';

/** Read-only summaries of the recorded telemetry. */
@Controller('telemetry')
export class TelemetryController {
  constructor(private readonly telemetry: TelemetryService) {}

  @Get('tools')
  tools(): Promise<object> {
    return this.telemetry.toolSummary();
  }

  @Get('runs')
  runs(): Promise<object> {
    return this.telemetry.runSummary();
  }
}
