/** The prowler of the board, drawn flat. */
export function Prowler() {
  return (
    <svg viewBox="0 0 100 80" aria-hidden="true">
      <g fill="none" stroke="#0b0d11" strokeLinejoin="round" strokeWidth="5">
        <path d="M40 38L18 14L6 76M38 46L24 34L26 78M60 38L82 14L94 76M62 46L76 34L74 78" />
      </g>
      <ellipse cx="50" cy="44" rx="21" ry="17" fill="#14161b" stroke="#2f6682" />
      <circle cx="43" cy="46" r="3.6" fill="#ff4a34" />
      <circle cx="57" cy="46" r="3.6" fill="#ff4a34" />
    </svg>
  );
}
