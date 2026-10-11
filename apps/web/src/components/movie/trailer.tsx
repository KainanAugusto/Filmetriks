'use client';

import { PlayIcon } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import type { Trailer as TrailerData } from 'shared';

/**
 * A YouTube facade: the thumbnail and a play button until the visitor asks
 * for the video — no third-party iframe, cookie or script loads before
 * that. The player then comes from youtube-nocookie.com.
 */
export function Trailer({
  trailer,
  playLabel,
  privacyNote,
}: {
  trailer: TrailerData;
  playLabel: string;
  privacyNote: string;
}) {
  const [playing, setPlaying] = useState(false);

  return (
    <figure>
      <div className="relative aspect-video overflow-hidden rounded-xl bg-black ring-1 ring-border">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${trailer.key}?autoplay=1&rel=0`}
            title={trailer.name}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="absolute inset-0 size-full"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={playLabel}
            className="group absolute inset-0 size-full"
          >
            <Image
              src={`https://i.ytimg.com/vi/${trailer.key}/hqdefault.jpg`}
              alt=""
              fill
              sizes="(min-width: 1024px) 60vw, 100vw"
              className="object-cover opacity-80 transition-opacity group-hover:opacity-100"
            />
            <span className="absolute inset-0 m-auto flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform group-hover:scale-105 motion-reduce:transition-none">
              <PlayIcon className="ml-1 size-7" aria-hidden />
            </span>
          </button>
        )}
      </div>
      <figcaption className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
        <span>{trailer.name}</span>
        <span>{privacyNote}</span>
      </figcaption>
    </figure>
  );
}
