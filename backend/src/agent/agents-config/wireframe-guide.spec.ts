import { planWrite } from '../tools';
import { EDITOR_CONFIG } from './editor.config';
import { WIREFRAME_EXAMPLES, WIREFRAME_GUIDE } from './wireframe-guide';

describe('wireframe guide', () => {
  it('teaches real content, one main action, and a structure of header, content and nav or footer', () => {
    expect(WIREFRAME_GUIDE).toMatch(/real content/i);
    expect(WIREFRAME_GUIDE).toMatch(/one primary (button|action)/i);
    expect(WIREFRAME_GUIDE).toMatch(/header.*navbar|navbar.*header/is);
    expect(WIREFRAME_GUIDE).toMatch(/accent/i);
    for (const accent of ['indigo', 'blue', 'green', 'orange', 'pink'])
      expect(WIREFRAME_GUIDE).toContain(accent);
  });

  it('shows examples the tool really accepts, for an app and for a website', () => {
    expect(WIREFRAME_EXAMPLES.length).toBeGreaterThanOrEqual(2);
    const devices = new Set<string>();
    for (const ex of WIREFRAME_EXAMPLES) {
      const planned = planWrite('create_wireframe', ex);
      expect(planned.ok).toBe(true);
      devices.add((ex.device as string) ?? 'phone');
    }
    expect(devices.has('phone')).toBe(true);
    expect(devices.has('browser')).toBe(true);
    for (const ex of WIREFRAME_EXAMPLES)
      expect(WIREFRAME_GUIDE).toContain(JSON.stringify(ex));
  });

  it('is part of what the editor reads', () => {
    expect(EDITOR_CONFIG.systemPrompt).toContain(WIREFRAME_GUIDE);
  });
});
