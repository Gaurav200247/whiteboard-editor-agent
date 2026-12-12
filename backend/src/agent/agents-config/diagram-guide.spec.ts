import { DIAGRAM_GUIDE } from './diagram-guide';
import { CREATE_DIAGRAM } from '../tools';

describe('diagram guide', () => {
  it('does not offer dotted lines for diagram edges: their arrowheads draw as noise', () => {
    expect(DIAGRAM_GUIDE).not.toMatch(/"dotted"/);
    const edge = (
      CREATE_DIAGRAM.function.parameters as {
        properties: {
          edges: { items: { properties: { style: { enum: string[] } } } };
        };
      }
    ).properties.edges.items.properties.style;
    expect(edge.enum).toEqual(['solid', 'dashed']);
  });

  it('caps the arrows into one node and keeps labels to where they add meaning', () => {
    expect(DIAGRAM_GUIDE).toMatch(/at most 3 arrows/i);
    expect(DIAGRAM_GUIDE).toMatch(
      /never label several arrows that enter the same node/i,
    );
  });
});
