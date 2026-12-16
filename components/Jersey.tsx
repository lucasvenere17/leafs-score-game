import { PHOTOS, PLAYERS } from "@/lib/config";

/** A hockey sweater with a number or letter on it. */
export function Jersey({ color, stripe, text, className }: { color: string; stripe: string; text: string; className?: string }) {
  const long = text.length > 2;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
      <path
        d="M30 10 L42 5 Q50 14 58 5 L70 10 L96 30 L84 50 L74 43 L74 95 L26 95 L26 43 L16 50 L4 30 Z"
        fill={color}
        stroke="rgba(255,255,255,.35)"
        strokeWidth="2"
      />
      <path d="M26 76h48v6H26zM8 36l8-5 13 8-4 6zM92 36l-8-5-13 8 4 6z" fill={stripe} />
      <path d="M42 5 Q50 14 58 5 L56 4 Q50 10 44 4Z" fill={stripe} />
      <text x="50" y={long ? 66 : 68} textAnchor="middle" fontFamily="Oswald,Arial" fontWeight="700" fontSize={long ? 24 : 34} fill={stripe}>
        {text}
      </text>
    </svg>
  );
}

/** Lucas, Connie and Marc as little Leafs sweaters. */
export function FamilyAvatar({ id, className }: { id: string; className?: string }) {
  const name = PLAYERS.find((p) => p.id === id)?.name ?? "?";
  const photo = PHOTOS[id];
  if (photo)
    return (
      <svg viewBox="0 0 100 100" className={className} role="img" aria-label={name}>
        <defs>
          <clipPath id={`fam-${id}`}>
            <circle cx="50" cy="50" r="46" />
          </clipPath>
        </defs>
        <circle cx="50" cy="50" r="49" fill="#00205b" />
        <image href={photo} x="4" y="4" width="92" height="92" clipPath={`url(#fam-${id})`} preserveAspectRatio="xMidYMid slice" />
        <circle cx="50" cy="50" r="47" fill="none" stroke="#fff" strokeWidth="3" />
      </svg>
    );
  return <Jersey color="#00205b" stripe="#ffffff" text={name[0]} className={className} />;
}

export const MAPLE_LEAF =
  "M50 98h2l-1-20 21 4-3-8 19-16-6-3 4-13-12 3-2-6-10 11 4-24-7 3-9-17-9 17-7-3 4 24-10-11-2 6-12-3 4 13-6 3 19 16-3 8 21-4z";
