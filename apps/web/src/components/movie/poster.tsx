import Image from 'next/image';

import { cn } from '@/lib/utils';
import { posterUrl, type PosterSize } from '@/lib/tmdb-image';

/**
 * A 2:3 poster, or — when TMDB has none — a title card in the house face
 * with the film's catalogue number, never a broken image
 * (docs/06-PAGINAS-E-UX.md, "Sem pôster").
 */
export function Poster({
  path,
  title,
  id,
  size = 'w342',
  sizes = '(min-width: 1024px) 220px, (min-width: 640px) 30vw, 45vw',
  priority = false,
  className,
}: {
  path: string | null;
  title: string;
  id?: number;
  size?: PosterSize;
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('relative aspect-2/3 overflow-hidden rounded-md bg-muted ring-1 ring-border', className)}>
      {path ? (
        <Image
          src={posterUrl(path, size)}
          alt={title}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
        />
      ) : (
        <div className="flex h-full flex-col justify-between p-3">
          {id !== undefined && (
            <span className="font-mono text-[0.625rem] text-muted-foreground">Nº {id}</span>
          )}
          <span className="font-cartela text-lg leading-tight text-balance">{title}</span>
        </div>
      )}
    </div>
  );
}
