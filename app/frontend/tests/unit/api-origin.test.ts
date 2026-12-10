// O-09 / CL-003: the build accepts exactly one https origin for the optional Worker API, or none (the default).
import { describe, expect, it } from 'vitest';
import { apiOrigin } from '../../vite.config.ts';

describe('ALGEVIA_API_ORIGIN', () => {
  it('is empty by default (no cloud code, CSP unchanged)', () => {
    expect(apiOrigin('')).toBe('');
  });
  it('accepts an https origin, with or without a port', () => {
    expect(apiOrigin('https://algevia-personal-api.example.workers.dev')).toBe(
      'https://algevia-personal-api.example.workers.dev',
    );
    expect(apiOrigin('https://api.algevia.test:8443')).toBe('https://api.algevia.test:8443');
  });
  it.each([
    'http://api.example.dev', // not https
    'https://api.example.dev/', // trailing slash (a path)
    'https://api.example.dev/v1',
    'https://*.example.dev', // wildcard
    'https://API.example.dev', // not canonical
    'https://api.example.dev:443', // default port is not part of the origin
    "https://api.example.dev; script-src 'unsafe-inline'", // CSP injection
    'https://user@api.example.dev',
    'https://api.example.dev?x=1',
    ' https://api.example.dev',
  ])('rejects %s', (raw) => {
    expect(() => apiOrigin(raw)).toThrow(/ALGEVIA_API_ORIGIN/);
  });
});
