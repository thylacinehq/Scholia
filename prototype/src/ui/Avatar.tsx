import { peopleById } from '../data/store';
import type { ID } from '../data/types';

/** Initials on a quiet warm tint. Hue comes from the id, kept inside the warm band (30-110) so it never fights the source colours. */
function hueFor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 30 + (h % 80);
}

export function Avatar({ id, size = 34 }: { id: ID; size?: number }) {
  const p = peopleById.get(id);
  const name = p?.name.replace(/^(Prof\.|Dr\.)\s+/, '') ?? '?';
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  const h = hueFor(id);
  return (
    <span
      className="inline-grid shrink-0 select-none place-items-center rounded-full font-ui font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: `oklch(0.885 0.045 ${h})`,
        color: `oklch(0.33 0.05 ${h})`,
      }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
