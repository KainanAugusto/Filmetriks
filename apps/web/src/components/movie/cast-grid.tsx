import { useTranslations } from 'next-intl';
import Image from 'next/image';
import type { CastMember } from 'shared';

import { Link } from '@/i18n/navigation';
import { initials } from '@/lib/format';
import { profileUrl } from '@/lib/tmdb-image';

/** The credit block as a contact sheet: face, name, role. Initials when TMDB has no photo. */
export function CastGrid({ cast }: { cast: CastMember[] }) {
  const t = useTranslations('movie');

  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-5">
      {cast.map((member) => (
        <li key={`${member.id}-${member.order}`}>
          <Link href={`/people/${member.id}`} className="group flex items-center gap-3">
            <span className="relative size-14 shrink-0 overflow-hidden rounded-full bg-muted ring-1 ring-border transition-[box-shadow] group-hover:ring-tungsten">
              {member.profilePath ? (
                <Image src={profileUrl(member.profilePath)} alt="" fill sizes="56px" className="object-cover" />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center font-mono text-sm text-muted-foreground">
                  {initials(member.name)}
                </span>
              )}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium group-hover:text-tungsten">{member.name}</span>
              {member.character && (
                <span className="block truncate text-xs text-muted-foreground">
                  {t('as', { character: member.character })}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
