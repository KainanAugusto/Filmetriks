/**
 * image.tmdb.org is the one host the frontend reads from directly — a
 * public CDN with no credential (docs/01-ARQUITETURA.md). Every other byte
 * of TMDB data goes through our own API.
 */
const BASE = 'https://image.tmdb.org/t/p';

export type PosterSize = 'w185' | 'w342' | 'w500' | 'w780';
export type BackdropSize = 'w780' | 'w1280' | 'original';
export type ProfileSize = 'w185' | 'h632';
export type LogoSize = 'w92' | 'w154';

export function posterUrl(path: string, size: PosterSize = 'w342'): string {
  return `${BASE}/${size}${path}`;
}

export function backdropUrl(path: string, size: BackdropSize = 'w1280'): string {
  return `${BASE}/${size}${path}`;
}

export function profileUrl(path: string, size: ProfileSize = 'w185'): string {
  return `${BASE}/${size}${path}`;
}

export function logoUrl(path: string, size: LogoSize = 'w92'): string {
  return `${BASE}/${size}${path}`;
}
