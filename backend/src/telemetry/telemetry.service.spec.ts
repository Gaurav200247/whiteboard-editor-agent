import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AppConfigService } from '../config';
import { TelemetryService, type ToolCallRecord } from './telemetry.service';

const call = (outcome: ToolCallRecord['outcome']): ToolCallRecord => ({
  runId: 'r1',
  agent: 'analyst',
  step: 1,
  tool: 'query_elements',
  outcome,
  durationMs: 10,
  resultChars: 100,
  args: { text: 'secret' },
  board: null,
});

const make = (enabled = true) => {
  const dir = mkdtempSync(join(tmpdir(), 'tele-'));
  const svc = new TelemetryService(
    { telemetryEnabled: enabled } as AppConfigService,
    dir,
  );
  return { svc, dir };
};
const flush = () => new Promise((r) => setTimeout(r, 50));

describe('TelemetryService', () => {
  it('summarises failure rate and lists offered tools that were never called', async () => {
    const { svc } = make();
    svc.registerTools(['query_elements', 'find_text']);
    svc.recordToolCall(call('ok'));
    svc.recordToolCall(call('ok'));
    svc.recordToolCall(call('failed'));
    await flush();
    const summary = (await svc.toolSummary()) as {
      tools: Array<{ tool: string; failureRate: number }>;
      neverCalled: string[];
    };
    expect(summary.tools[0].failureRate).toBeCloseTo(0.333, 2);
    expect(summary.neverCalled).toEqual(['find_text']);
  });

  it('writes redacted args, never the raw text', async () => {
    const { svc, dir } = make();
    svc.recordToolCall(call('ok'));
    await flush();
    const text = readFileSync(join(dir, 'tool-calls.jsonl'), 'utf8');
    expect(text).not.toContain('secret');
    expect(text).toContain('"len":6');
  });

  it('never writes labels that appear inside error messages', async () => {
    const { svc, dir } = make();
    const errors = [
      '"API" is ambiguous: el_1a2b3c4d (API, frame Payments), el_5e6f7a8b (API)',
      'No element "Auth svc". Close: Auth Service, Auth DB.',
      'Not on the board: Secret Box, el_1a2b3c4d. Look the elements up again.',
      'No arrow between "Auth" and "Billing DB".',
    ];
    for (const error of errors)
      svc.recordToolCall({ ...call('failed'), error });
    await flush();
    const text = readFileSync(join(dir, 'tool-calls.jsonl'), 'utf8');
    for (const secret of [
      'Payments',
      'Auth svc',
      'Auth Service',
      'Auth DB',
      'Secret Box',
      'Billing DB',
    ]) {
      expect(text).not.toContain(secret);
    }
    const summary = JSON.stringify(await svc.toolSummary());
    expect(summary).not.toContain('Payments');
    expect(summary).not.toContain('Secret Box');
    expect(text).toContain('el_1a2b3c4d');
  });

  it('writes nothing when disabled', async () => {
    const { svc, dir } = make(false);
    svc.recordToolCall(call('ok'));
    await flush();
    expect(() => readFileSync(join(dir, 'tool-calls.jsonl'), 'utf8')).toThrow();
  });

  it('hashes the board and keeps only counts', () => {
    const { svc } = make();
    const shape = svc.boardShape({
      boardId: 'abc',
      counts: { rectangle: 3, arrow: 2 },
      frames: [{ id: 'el_1' }],
    });
    expect(shape).toEqual({
      boardHash: expect.stringMatching(/^[0-9a-f]{12}$/) as string,
      counts: { rectangle: 3, arrow: 2 },
      frames: 1,
    });
    expect(svc.boardShape('nope')).toBeNull();
  });
});
