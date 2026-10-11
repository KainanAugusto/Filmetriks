import { describe, expect, it } from 'vitest';

import { localizedOverview, localizedTitle, type MovieRecord } from './movie-record';

function record(overrides: Partial<MovieRecord>): MovieRecord {
  return {
    id: 1,
    title: 'Title',
    originalTitle: 'Title',
    originalLanguage: 'en',
    originCountry: [],
    releaseDate: null,
    runtime: null,
    posterPath: null,
    backdropPath: null,
    voteAverage: 7,
    voteCount: 500,
    popularity: 10,
    adult: false,
    video: false,
    genreIds: [],
    text: {
      'en-US': { title: 'Title', overview: 'English synopsis.', tagline: null },
      'pt-BR': { title: null, overview: null, tagline: null },
    },
    cast: [],
    directors: [],
    keywords: [],
    companies: [],
    ...overrides,
  };
}

describe('localizedTitle', () => {
  it('shows the original title for a Brazilian film whose pt-BR title TMDB leaves blank', () => {
    const cityOfGod = record({
      title: 'City of God',
      originalTitle: 'Cidade de Deus',
      originalLanguage: 'pt',
      text: {
        'en-US': { title: 'City of God', overview: null, tagline: null },
        'pt-BR': { title: null, overview: 'Buscapé é um jovem…', tagline: null },
      },
    });
    expect(localizedTitle(cityOfGod, 'pt-BR')).toBe('Cidade de Deus');
    expect(localizedTitle(cityOfGod, 'en-US')).toBe('City of God');
  });

  it('prefers a translated title, then falls back to English', () => {
    const translated = record({
      text: {
        'en-US': { title: 'My Fault', overview: null, tagline: null },
        'pt-BR': { title: 'Minha Culpa', overview: null, tagline: null },
      },
      originalLanguage: 'es',
    });
    expect(localizedTitle(translated, 'pt-BR')).toBe('Minha Culpa');
    expect(localizedTitle(record({ originalLanguage: 'ja' }), 'pt-BR')).toBe('Title');
  });
});

describe('localizedOverview', () => {
  it('never puts the English synopsis in the pt-BR slot, but sends it labelled', () => {
    expect(localizedOverview(record({}), 'pt-BR')).toEqual({
      overview: null,
      fallback: { locale: 'en-US', text: 'English synopsis.' },
    });
  });

  it('sends no fallback when the locale has its own synopsis, or is English', () => {
    expect(localizedOverview(record({}), 'en-US')).toEqual({ overview: 'English synopsis.', fallback: null });
  });
});
