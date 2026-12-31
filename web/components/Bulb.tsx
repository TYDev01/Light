/** An electric bulb that is lit while there is power. */
export function Bulb({ lit }: { lit: boolean }) {
  return (
    <div className={`bulb ${lit ? "lit" : ""}`} role="img" aria-label={lit ? "Light is on" : "No light right now"}>
      <svg viewBox="0 0 120 172" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <defs>
          <radialGradient id="bulb-light" cx="60" cy="66" r="58" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFFFF2" />
            <stop offset="0.45" stopColor="#FBFD9C" />
            <stop offset="1" stopColor="#F6F95F" />
          </radialGradient>
        </defs>
        <path className="bulb-glass" d="M43 124C43 104 14 94 14 60a46 46 0 0 1 92 0c0 34-29 44-29 64z" />
        <path className="bulb-light" d="M43 124C43 104 14 94 14 60a46 46 0 0 1 92 0c0 34-29 44-29 64z" fill="url(#bulb-light)" />
        <path className="bulb-filament" d="M52 123 44 72l8 7 8-7 8 7 8-7-8 51" />
        <path className="bulb-shine" d="M28 56a33 33 0 0 1 18-26" />
        <path className="bulb-base" d="M43 132h34M43 142h34M46 152h28" />
        <path className="bulb-tip" d="M53 162h14" />
      </svg>
    </div>
  );
}
