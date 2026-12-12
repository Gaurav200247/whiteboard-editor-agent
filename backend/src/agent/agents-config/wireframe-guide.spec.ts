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

describe('wireframe guide, for several screens', () => {
  it('draws each screen with its own call and title, in a row, without empty frames first', () => {
    expect(WIREFRAME_GUIDE).toMatch(/one create_wireframe call per screen/i);
    expect(WIREFRAME_GUIDE).toMatch(/never create empty frames first/i);
    expect(WIREFRAME_GUIDE).toMatch(/same device and accent/i);
    expect(WIREFRAME_GUIDE).toMatch(/no "near"/i);
  });

  it('keeps every screen of an app full enough to look real, not a header and one button', () => {
    expect(WIREFRAME_GUIDE).toMatch(/at least 6 components/i);
  });
});

describe('editor turns', () => {
  it('has enough turns to draw every screen of an app and fix a mistake or two', () => {
    expect(EDITOR_CONFIG.maxIterations).toBeGreaterThanOrEqual(12);
  });
});
