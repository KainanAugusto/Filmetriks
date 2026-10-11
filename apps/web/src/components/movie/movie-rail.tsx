import type { Locale, MovieCard as MovieCardData } from 'shared';

import { MovieCard } from './movie-card';

/**
 * A contact-sheet strip: scrolls sideways on narrow screens with snap
 * points, so 20 posters never push the page to a 20-row column on a phone.
 */
export function MovieRail({ movies, locale }: { movies: MovieCardData[]; locale: Locale }) {
  return (
    <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-4 [scrollbar-width:thin] sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:-mx-10 lg:scroll-px-10 lg:px-10">
      {movies.map((movie) => (
        <li key={movie.id} className="w-[38vw] shrink-0 snap-start sm:w-40 lg:w-44">
          <MovieCard movie={movie} locale={locale} />
        </li>
      ))}
    </ul>
  );
}
