/** The site's sections, in header order. Labels are `nav.<key>` messages. */
export const NAV_ITEMS = [
  { key: 'discover', href: '/discover' },
  { key: 'analytics', href: '/analytics' },
  { key: 'map', href: '/map' },
  { key: 'compare', href: '/compare' },
  { key: 'method', href: '/method' },
] as const;

export type NavKey = (typeof NAV_ITEMS)[number]['key'];
