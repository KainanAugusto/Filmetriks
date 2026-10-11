import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { cache, Suspense } from 'react';
import type { Locale, MovieDetail } from 'shared';

import { ErrorNotice } from '@/components/error-notice';
import { CastGrid } from '@/components/movie/cast-grid';
import { FichaTecnica } from '@/components/movie/ficha-tecnica';
import { MeasurementPanel } from '@/components/movie/measurement-panel';
import { MovieHero } from '@/components/movie/movie-hero';
import { OutOfCompetition } from '@/components/movie/out-of-competition';
import { Poster } from '@/components/movie/poster';
import { Reviews } from '@/components/movie/reviews';
import { SimilarGrid } from '@/components/movie/similar-grid';
import { Trailer } from '@/components/movie/trailer';
import { WatchProviders } from '@/components/movie/watch-providers';
import { SectionHeading } from '@/components/section-heading';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/navigation';
import { ApiError, fetchMovie, fetchMovieExtras, fetchSimilarMovies } from '@/lib/api';
import { formatCount, formatDecimal, formatReleaseYear, runtimeParts } from '@/lib/format';
import { pageMetadata } from '@/lib/metadata';
import { backdropUrl, posterUrl } from '@/lib/tmdb-image';

type Params = { params: Promise<{ locale: string; id: string }> };

/** One fetch per request, shared by generateMetadata and the page. */
const loadMovie = cache(async (id: number, locale: Locale) => fetchMovie(id, locale));

function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return id;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  const movie = await loadMovie(parseId(id), locale).catch(() => null);
  if (!movie) return {};
  return pageMetadata({
    locale,
    href: `/movies/${movie.id}`,
    title: movie.releaseDate ? `${movie.title} (${formatReleaseYear(movie.releaseDate, locale)})` : movie.title,
    description: movie.overview ?? movie.overviewFallback?.text ?? movie.title,
    image: movie.backdropPath ? backdropUrl(movie.backdropPath, 'w1280') : movie.posterPath ? posterUrl(movie.posterPath, 'w780') : null,
  });
}

/**
 * Spec: docs/06-PAGINAS-E-UX.md. The film and its own number, with the
 * calculation one click away. A film out of competition renders in full —
 * only the score block changes (docs/adr/0008-somente-api-sem-banco.md).
 */
export default async function MoviePage({ params }: Params) {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  setRequestLocale(locale);
  const movieId = parseId(id);
  const t = await getTranslations('movie');
  const tCommon = await getTranslations('common');

  let movie: MovieDetail;
  try {
    movie = await loadMovie(movieId, locale);
  } catch (error) {
    if (error instanceof ApiError && error.is('movie-not-found')) notFound();
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
        <ErrorNotice title={tCommon('unavailable.title')} body={tCommon('unavailable.body')} retryHref={`/movies/${id}`} />
      </div>
    );
  }

  const year = movie.releaseDate ? formatReleaseYear(movie.releaseDate, locale) : null;
  const runtime = movie.runtime ? runtimeParts(movie.runtime) : null;
  const metaLine = [year, runtime ? t('runtime', runtime) : null, movie.genres.map((g) => g.name).join(', ') || null]
    .filter(Boolean)
    .join(' · ');

  const titleCard = (
    <div className="max-w-4xl text-white">
      {movie.tagline && <p className="font-cartela mb-3 text-lg italic text-white/80 sm:text-2xl">{movie.tagline}</p>}
      <h1 className="font-cartela text-[clamp(2.5rem,7vw,6rem)] leading-[0.92] text-balance">{movie.title}</h1>
      {metaLine && <p className="label-caps mt-4 text-white/80">{metaLine}</p>}
    </div>
  );

  return (
    <article>
      {movie.backdropPath ? (
        <MovieHero
          backdropSrc={backdropUrl(movie.backdropPath, 'w1280')}
          alt={movie.title}
          title={movie.title}
          scrollHint={t('heroScrollHint')}
        >
          {titleCard}
        </MovieHero>
      ) : (
        <header className="border-b border-border bg-card">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-10 [&_*]:text-foreground">{titleCard}</div>
        </header>
      )}

      <div className="mx-auto max-w-7xl space-y-20 px-4 pt-12 sm:px-6 lg:px-10">
        <Link href="/" className="label-caps text-muted-foreground hover:text-foreground">
          ← {t('back')}
        </Link>

        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-10">
            <header className="space-y-4">
              {movie.originalTitle !== movie.title && (
                <p className="text-sm text-muted-foreground">{t('originalTitle', { title: movie.originalTitle })}</p>
              )}
              {movie.directors.length > 0 && (
                <p className="text-sm">
                  <span className="label-caps mr-2 text-muted-foreground">{t('directedBy')}</span>
                  {movie.directors.map((director, index) => (
                    <span key={director.id}>
                      {index > 0 && ', '}
                      <Link href={`/people/${director.id}`} className="underline decoration-tungsten underline-offset-4">
                        {director.name}
                      </Link>
                    </span>
                  ))}
                </p>
              )}
            </header>

            <FichaTecnica movie={movie} locale={locale} />

            <div className="max-w-3xl">
              {movie.overview ? (
                <p className="text-lg leading-relaxed">{movie.overview}</p>
              ) : movie.overviewFallback ? (
                <>
                  <p className="label-caps mb-2 text-tungsten">{t('overviewEnglishOnly')}</p>
                  <p lang="en" className="text-lg leading-relaxed text-muted-foreground">
                    {movie.overviewFallback.text}
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground italic">{t('noOverview')}</p>
              )}
            </div>

            {movie.eligible && movie.score ? (
              <MeasurementPanel score={movie.score} movieId={movie.id} isProvisional={movie.isProvisional} locale={locale} />
            ) : (
              <OutOfCompetition voteCount={movie.voteCount} releaseDate={movie.releaseDate} locale={locale} />
            )}

            <section aria-labelledby="tmdb-raw">
              <h2 id="tmdb-raw" className="label-caps text-muted-foreground">{t('tmdb.title')}</h2>
              <dl className="mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-border bg-border">
                <div className="min-w-0 bg-card p-3 sm:p-4">
                  <dt className="text-xs text-muted-foreground">{t('tmdb.voteAverage')}</dt>
                  <dd className="mt-1 font-mono text-lg tabular sm:text-2xl">{formatDecimal(movie.voteAverage, locale, 1)}</dd>
                </div>
                <div className="min-w-0 bg-card p-3 sm:p-4">
                  <dt className="text-xs text-muted-foreground">{t('tmdb.voteCount')}</dt>
                  <dd className="mt-1 font-mono text-lg tabular sm:text-2xl">{formatCount(movie.voteCount, locale)}</dd>
                </div>
                <div className="min-w-0 bg-card p-3 sm:p-4">
                  <dt className="text-xs text-muted-foreground">{t('tmdb.popularity')}</dt>
                  <dd className="mt-1 font-mono text-lg tabular sm:text-2xl">{formatDecimal(movie.popularity, locale, 1)}</dd>
                </div>
              </dl>
              <p className="mt-2 text-xs text-muted-foreground">{t('tmdb.popularityNote')}</p>
            </section>
          </div>

          <aside className="hidden lg:block">
            <div className="sticky top-24">
              <Poster path={movie.posterPath} title={movie.title} id={movie.id} size="w500" sizes="288px" priority />
            </div>
          </aside>
        </div>

        <Suspense fallback={<Skeleton className="aspect-video w-full max-w-4xl rounded-xl" />}>
          <Extras movieId={movie.id} locale={locale} />
        </Suspense>

        {movie.cast.length > 0 && (
          <section>
            <SectionHeading title={t('cast')} />
            <div className="mt-8">
              <CastGrid cast={movie.cast} />
            </div>
          </section>
        )}

        {movie.eligible && (
          <Suspense fallback={<SimilarSkeleton />}>
            <Similar movieId={movie.id} locale={locale} />
          </Suspense>
        )}
      </div>
    </article>
  );
}

/** Trailer, where to watch and reviews — one cached API call; a failure hides the section, not the page. */
async function Extras({ movieId, locale }: { movieId: number; locale: Locale }) {
  const t = await getTranslations('movie');
  const extras = await fetchMovieExtras(movieId, locale).catch(() => null);
  if (!extras) return null;

  return (
    <>
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {extras.trailer && (
          <section>
            <SectionHeading title={t('trailer.title')} />
            <div className="mt-6">
              <Trailer
                trailer={extras.trailer}
                playLabel={t('trailer.play', { name: extras.trailer.name })}
                privacyNote={t('trailer.privacy')}
              />
            </div>
          </section>
        )}
        <section className={extras.trailer ? undefined : 'lg:col-span-2'}>
          <SectionHeading title={t('watch.title')} />
          <div className="mt-6">
            <WatchProviders movieId={movieId} locale={locale} initial={extras} />
          </div>
        </section>
      </div>

      {extras.reviews.items.length > 0 && (
        <section>
          <SectionHeading title={t('reviews.title')} />
          <div className="mt-6">
            <Reviews reviews={extras.reviews} locale={locale} />
          </div>
        </section>
      )}
    </>
  );
}

/** Omitted — not shown empty — when a film has no measured neighbours (docs/06-PAGINAS-E-UX.md). */
async function Similar({ movieId, locale }: { movieId: number; locale: Locale }) {
  const t = await getTranslations('movie.similar');
  const similar = await fetchSimilarMovies(movieId, locale).catch(() => []);
  if (similar.length === 0) return null;

  return (
    <section>
      <SectionHeading title={t('title')} description={t('subtitle')} />
      <div className="mt-8">
        <SimilarGrid movies={similar} locale={locale} />
      </div>
    </section>
  );
}

function SimilarSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="aspect-2/3 rounded-md" />
      ))}
    </div>
  );
}
