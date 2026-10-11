import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { Locale, PersonDetail, RoleStats } from 'shared';

import { ErrorNotice } from '@/components/error-notice';
import { CareerChart } from '@/components/person/career-chart';
import { Filmography } from '@/components/person/filmography';
import { SectionHeading } from '@/components/section-heading';
import { Link } from '@/i18n/navigation';
import { ApiError, fetchPerson } from '@/lib/api';
import { formatReleaseDate, formatScore, initials } from '@/lib/format';
import { pageMetadata } from '@/lib/metadata';
import { profileUrl } from '@/lib/tmdb-image';

type Params = { params: Promise<{ locale: string; id: string }> };

const MIN_CAREER_POINTS = 3;
const BIOGRAPHY_LEAD_PARAGRAPHS = 2;

/** One fetch per request, shared by generateMetadata and the page. */
const loadPerson = cache(async (id: number, locale: Locale) => fetchPerson(id, locale));

function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return id;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  const person = await loadPerson(parseId(id), locale).catch(() => null);
  if (!person) return {};
  const t = await getTranslations({ locale, namespace: 'person' });
  return pageMetadata({
    locale,
    href: `/people/${person.id}`,
    title: person.name,
    description: t('metaDescription', { name: person.name }),
    image: person.profilePath ? profileUrl(person.profilePath, 'h632') : null,
  });
}

/**
 * One page for actor, director, or both (docs/adr/0006-pagina-unica-para-pessoas.md),
 * read live from TMDB through our API: the stats, the career points and
 * every credit's Filmetriks Score arrive computed (docs/06-PAGINAS-E-UX.md).
 */
export default async function PersonPage({ params }: Params) {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  setRequestLocale(locale);
  const personId = parseId(id);
  const t = await getTranslations('person');
  const tCommon = await getTranslations('common');
  const tDepartments = await getTranslations('departments');

  let person: PersonDetail;
  try {
    person = await loadPerson(personId, locale);
  } catch (error) {
    if (error instanceof ApiError && error.is('person-not-found')) notFound();
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
        <ErrorNotice title={tCommon('unavailable.title')} body={tCommon('unavailable.body')} retryHref={`/people/${id}`} />
      </div>
    );
  }

  const department =
    person.knownForDepartment && tDepartments.has(person.knownForDepartment)
      ? tDepartments(person.knownForDepartment)
      : person.knownForDepartment;

  const lifeLine = [
    person.birthday
      ? person.placeOfBirth
        ? t('bornIn', { date: formatReleaseDate(person.birthday, locale), place: person.placeOfBirth })
        : t('born', { date: formatReleaseDate(person.birthday, locale) })
      : null,
    person.deathday ? t('died', { date: formatReleaseDate(person.deathday, locale) }) : null,
    person.stats.activeYears ? t('activeYears', person.stats.activeYears) : null,
  ].filter((line): line is string => line !== null);

  const biography = person.biography ?? person.biographyFallback?.text ?? null;
  const paragraphs = biography ? biography.split(/\n+/).map((p) => p.trim()).filter(Boolean) : [];
  const lead = paragraphs.slice(0, BIOGRAPHY_LEAD_PARAGRAPHS);
  const rest = paragraphs.slice(BIOGRAPHY_LEAD_PARAGRAPHS);
  const maxGenreCount = Math.max(1, ...person.stats.topGenres.map((g) => g.count));
  // Label the best film of the role the person is known for (stats arrive computed from the API).
  const mainRole = person.knownForDepartment === 'Directing' ? person.stats.asDirector : person.stats.asCast;
  const highlightId = (mainRole ?? person.stats.asDirector ?? person.stats.asCast)?.bestMovie?.id ?? null;

  return (
    <article className="mx-auto max-w-7xl space-y-20 px-4 pt-10 sm:px-6 lg:px-10">
      <Link href="/" className="label-caps text-muted-foreground hover:text-foreground">
        ← {tCommon('back')}
      </Link>

      <header className="grid gap-8 md:grid-cols-[13rem_minmax(0,1fr)] lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-12">
        <div className="relative aspect-2/3 w-40 overflow-hidden rounded-xl bg-muted ring-1 ring-border sm:w-48 md:w-full">
          {person.profilePath ? (
            <Image
              src={profileUrl(person.profilePath, 'h632')}
              alt={person.name}
              fill
              priority
              sizes="(min-width: 1024px) 256px, (min-width: 768px) 208px, 192px"
              className="object-cover"
            />
          ) : (
            <span className="font-cartela flex h-full items-center justify-center text-5xl text-muted-foreground">
              {initials(person.name)}
            </span>
          )}
        </div>

        <div className="min-w-0">
          <p className="label-caps text-tungsten">
            {t('eyebrow')}
            {department && ` · ${department}`}
          </p>
          <h1 className="font-cartela mt-2 text-[clamp(2.75rem,8vw,6rem)] leading-[0.92] text-balance">{person.name}</h1>
          {lifeLine.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
              {lifeLine.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}

          <section aria-labelledby="biography" className="mt-8 max-w-3xl">
            <h2 id="biography" className="label-caps text-muted-foreground">
              {t('biography')}
            </h2>
            {paragraphs.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">{t('noBiography')}</p>
            ) : (
              <div lang={person.biography ? undefined : 'en'} className="mt-3 space-y-4 leading-relaxed text-pretty">
                {person.biographyFallback && !person.biography && (
                  <p className="label-caps text-[0.625rem] text-tungsten">{t('biographyEnglishOnly')}</p>
                )}
                {lead.map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
                {rest.length > 0 && (
                  <details className="group">
                    <summary className="cursor-pointer text-sm text-muted-foreground underline underline-offset-4 select-none hover:text-foreground group-open:hidden">
                      {t('readMore')}
                    </summary>
                    <div className="space-y-4">
                      {rest.map((paragraph, i) => (
                        <p key={i}>{paragraph}</p>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            )}
          </section>
        </div>
      </header>

      {(person.stats.asCast || person.stats.asDirector || person.stats.topGenres.length > 0) && (
        <section aria-labelledby="numbers" className="space-y-8">
          <SectionHeading id="numbers" title={t('byTheNumbers')} />
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {person.stats.asDirector && (
              <RoleCard title={t('asDirector')} stats={person.stats.asDirector} locale={locale} />
            )}
            {person.stats.asCast && <RoleCard title={t('asActor')} stats={person.stats.asCast} locale={locale} />}
            {person.stats.topGenres.length > 0 && (
              <div className="rounded-xl border border-border bg-card p-5">
                <h3 className="label-caps text-muted-foreground">{t('topGenres')}</h3>
                <ul className="mt-4 space-y-3">
                  {person.stats.topGenres.map((genre) => (
                    <li key={genre.id}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-medium">{genre.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {t('genreLine', { count: genre.count, rating: formatScore(genre.averageRating, locale) })}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-series-1"
                          style={{ width: `${(genre.count / maxGenreCount) * 100}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-xs text-muted-foreground">{t('genresNote')}</p>
              </div>
            )}
          </div>
        </section>
      )}

      {person.timeline.length > 0 && (
        <section aria-labelledby="career" className="space-y-6">
          <SectionHeading id="career" title={t('career.title')} description={t('career.subtitle')} />
          {person.careerPoints.length >= MIN_CAREER_POINTS ? (
            <div className="rounded-xl border border-border bg-card p-4 sm:p-6">
              <CareerChart points={person.careerPoints} highlightId={highlightId} locale={locale} />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t('career.tooFew')}</p>
          )}
        </section>
      )}

      <section aria-labelledby="filmography" className="space-y-6 pb-8">
        <SectionHeading
          id="filmography"
          title={t('filmography.title')}
          description={person.timeline.length > 0 ? t('filmography.count', { count: person.timeline.length }) : undefined}
        />
        {person.timeline.length > 0 ? (
          <Filmography entries={person.timeline} locale={locale} />
        ) : (
          <p className="text-sm text-muted-foreground">{t('noCredits')}</p>
        )}
      </section>
    </article>
  );
}

async function RoleCard({ title, stats, locale }: { title: string; stats: RoleStats; locale: Locale }) {
  const t = await getTranslations('person');
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="label-caps text-muted-foreground">{title}</h3>
      <p className="font-cartela mt-2 text-3xl">{t('movieCount', { count: stats.movieCount })}</p>
      <dl className="mt-5 space-y-4 text-sm">
        <div>
          <dt className="text-muted-foreground">{t('averageRating')}</dt>
          <dd className="mt-1">
            {stats.averageRating !== null ? (
              <span className="font-mono text-2xl text-tungsten tabular">{formatScore(stats.averageRating, locale)}</span>
            ) : (
              <span className="font-medium">{t('insufficientSample')}</span>
            )}
            <span className="mt-1 block text-xs text-muted-foreground">
              {stats.averageRating !== null ? t('averageNote') : t('insufficientNote')}
            </span>
          </dd>
        </div>
        {stats.bestMovie && (
          <div>
            <dt className="text-muted-foreground">{t('bestMovie')}</dt>
            <dd className="mt-1 flex items-baseline justify-between gap-3">
              <Link href={`/movies/${stats.bestMovie.id}`} className="truncate font-medium hover:text-tungsten">
                {stats.bestMovie.title}
              </Link>
              <span className="font-mono tabular">{formatScore(stats.bestMovie.voteAverage, locale)}</span>
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
