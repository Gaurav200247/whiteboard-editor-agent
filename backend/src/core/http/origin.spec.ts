import { isAllowedOrigin } from './origin';

describe('isAllowedOrigin', () => {
  const allowed = ['http://localhost:5174'];

  it('lets the app through', () => {
    expect(isAllowedOrigin('http://localhost:5174', allowed)).toBe(true);
  });

  it('refuses any other web page, including look-alikes', () => {
    expect(isAllowedOrigin('https://evil.example', allowed)).toBe(false);
    expect(isAllowedOrigin('http://localhost:5174.evil.example', allowed)).toBe(
      false,
    );
    expect(isAllowedOrigin('http://localhost:3000', allowed)).toBe(false);
  });

  it('lets non-browser clients through: a web page always sends an Origin', () => {
    expect(isAllowedOrigin(undefined, allowed)).toBe(true);
  });
});
