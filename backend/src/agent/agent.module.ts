import { Module } from '@nestjs/common';
import { ImagesModule } from '../images';
import { TelemetryModule } from '../telemetry';
import { AgentService } from './agent.service';
import { LlmService } from './llm.service';
import { SocketService } from './socket.service';

@Module({
  imports: [TelemetryModule, ImagesModule],
  providers: [SocketService, LlmService, AgentService],
})
export class AgentModule {}
