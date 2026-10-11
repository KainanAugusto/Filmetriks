/**
 * The ids holding the highest value of one metric in a comparison. Ties
 * share the lead; a movie with no value (e.g. no score — not eligible)
 * doesn't compete; fewer than two values means there is no lead to mark.
 */
export function leadersBy<T extends { id: number }>(
  movies: readonly T[],
  value: (movie: T) => number | null | undefined,
): number[] {
  const valued = movies.flatMap((movie) => {
    const v = value(movie);
    return v === null || v === undefined ? [] : [{ id: movie.id, v }];
  });
  if (valued.length < 2) return [];
  const max = Math.max(...valued.map((m) => m.v));
  return valued.filter((m) => m.v === max).map((m) => m.id);
}
