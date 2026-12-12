import { describe, expect, it } from 'vitest';
import { parseBoardFile, serializeBoard } from './board-store';

const rect = (id: string, text: string) =>
  ({
    id,
    type: 'rectangle',
    x: 10,
    y: 20,
    width: 100,
    height: 60,
    isDeleted: false,
    version: 1,
    versionNonce: 1,
    seed: 1,
    text,
  }) as never;

describe('board file', () => {
  it('round-trips element ids and the board name', () => {
    const text = serializeBoard(
      [rect('a1', 'Auth'), rect('b2', 'DB')],
      { viewBackgroundColor: '#ffffff' },
      'Checkout service',
    );
    const board = parseBoardFile(text);
    expect(board.name).toBe('Checkout service');
    expect(board.elements.map((e) => e.id)).toEqual(['a1', 'b2']);
    expect(board.appState.viewBackgroundColor).toBe('#ffffff');
  });

  it('writes the standard .excalidraw envelope so other tools can open it', () => {
    const parsed = JSON.parse(serializeBoard([], {}, 'x')) as Record<string, unknown>;
    expect(parsed.type).toBe('excalidraw');
    expect(parsed.version).toBe(2);
  });

  it('refuses a file that is not an excalidraw board', () => {
    expect(() => parseBoardFile('{"nope":1}')).toThrow(/not an Excalidraw board/i);
    expect(() => parseBoardFile('not json')).toThrow(/not an Excalidraw board/i);
  });

  it('drops deleted elements when saving', () => {
    const gone = { ...(rect('c3', 'Gone') as object), isDeleted: true } as never;
    const board = parseBoardFile(serializeBoard([rect('a1', 'A'), gone], {}, 'x'));
    expect(board.elements.map((e) => e.id)).toEqual(['a1']);
  });
});
