/**
 * A simple drawn person for the coffee shop: skin-tone head with a face that
 * shows the mood, a shirt in the customer's colour with their number on it,
 * arms and legs. The barista variant wears an apron and a cap.
 */
export type Mood = 'happy' | 'neutral' | 'sad' | 'angry';

interface PersonProps {
  color: string;
  /** Printed on the shirt. */
  label?: string;
  mood?: Mood;
  barista?: boolean;
  /** Holds a coffee cup (served customers). */
  cup?: boolean;
  /** Rendered height in px; the width follows. */
  height?: number;
  className?: string;
}

const INK = '#2b2b2b';

function Mouth({ mood }: { mood: Mood }) {
  if (mood === 'happy') return <path d="M16.5 13.5 Q20 16.5 23.5 13.5" fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round" />;
  if (mood === 'neutral') return <line x1="16.5" y1="14.5" x2="23.5" y2="14.5" stroke={INK} strokeWidth="1.3" strokeLinecap="round" />;
  return <path d="M16.5 15.5 Q20 12.5 23.5 15.5" fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round" />;
}

export function Person({ color, label, mood = 'happy', barista = false, cup = false, height = 64, className = '' }: PersonProps) {
  const skin = mood === 'angry' ? '#f4a3a3' : '#ffdcb5';
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 70"
      width={(height * 40) / 70}
      height={height}
      className={`overflow-visible ${className}`}
    >
      {/* legs */}
      <rect x="13" y="44" width="6" height="22" rx="2.5" fill="#4a5568" stroke={INK} strokeWidth="1" />
      <rect x="21" y="44" width="6" height="22" rx="2.5" fill="#4a5568" stroke={INK} strokeWidth="1" />
      <ellipse cx="15" cy="66.5" rx="4.5" ry="2" fill={INK} />
      <ellipse cx="25" cy="66.5" rx="4.5" ry="2" fill={INK} />
      {/* arms */}
      <rect x="4.5" y="22" width="6" height="19" rx="3" fill={color} stroke={INK} strokeWidth="1" />
      <rect x="29.5" y="22" width="6" height="19" rx="3" fill={color} stroke={INK} strokeWidth="1" />
      <circle cx="7.5" cy="41.5" r="2.6" fill={skin} stroke={INK} strokeWidth="0.8" />
      <circle cx="32.5" cy="41.5" r="2.6" fill={skin} stroke={INK} strokeWidth="0.8" />
      {/* body */}
      <path d="M11 22 Q20 18.5 29 22 L29 46 L11 46 Z" fill={color} stroke={INK} strokeWidth="1.2" />
      {barista && <path d="M14 26 L26 26 L27 46 L13 46 Z" fill="#ffffff" stroke={INK} strokeWidth="0.8" />}
      {label && (
        <text
          x="20"
          y={barista ? 39 : 37}
          textAnchor="middle"
          fontFamily="Verdana, sans-serif"
          fontWeight="bold"
          fontSize={label.length > 2 ? 7 : 9}
          fill="#111"
        >
          {label}
        </text>
      )}
      {/* neck + head */}
      <rect x="17.5" y="17" width="5" height="4" fill={skin} />
      <circle cx="20" cy="10.5" r="8" fill={skin} stroke={INK} strokeWidth="1.2" />
      {barista ? (
        <path d="M11.5 8 Q20 -1 28.5 8 L30 9 L10 9 Z" fill="#7b3f00" stroke={INK} strokeWidth="1" />
      ) : (
        <path d="M12.3 8.5 Q14 2 20 2.4 Q26 2 27.7 8.5 Q24 5.5 20 6 Q16 5.5 12.3 8.5 Z" fill="#5b3a1e" />
      )}
      <circle cx="17" cy="10.5" r="1.05" fill={INK} />
      <circle cx="23" cy="10.5" r="1.05" fill={INK} />
      {mood === 'angry' && (
        <g stroke={INK} strokeWidth="1.2" strokeLinecap="round">
          <line x1="15" y1="7.5" x2="18.5" y2="8.8" />
          <line x1="25" y1="7.5" x2="21.5" y2="8.8" />
        </g>
      )}
      <Mouth mood={mood} />
      {cup && (
        <g>
          <rect x="30" y="34" width="7" height="8" rx="1" fill="#ffffff" stroke={INK} strokeWidth="0.9" />
          <rect x="30" y="34" width="7" height="2.2" fill="#7b3f00" />
          <path d="M31.5 32 Q32.5 29.5 31.5 27.5 M34.5 32 Q35.5 29.5 34.5 27.5" fill="none" stroke="#9a9a9a" strokeWidth="0.7" />
        </g>
      )}
    </svg>
  );
}
