/**
 * The site's logo: Kenya's outline (from the same boundary data as the map) with
 * Nairobi marked. The favicon, app icons and social image in public/ use the same
 * shape: ink square, paper-coloured outline, red dot.
 */
export default function KenyaMark({ className = '', dotStroke = '#EEF0EF' }: { className?: string; dotStroke?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M6.4 0.7L7.6 0.9L7.5 2.1L8.0 2.8L10.1 2.9L12.4 4.6L15.5 4.9L18.1 3.1L19.0 3.9L20.5 3.8L18.6 6.3L18.6 14.1L19.8 15.9L19.2 16.6L18.1 16.5L18.4 17.1L17.4 17.7L16.8 18.1L17.0 18.7L15.5 21.8L14.7 22.3L11.3 19.9L11.2 18.7L3.5 14.5L3.4 12.1L5.3 9.6L5.8 8.2L4.6 4.5L3.6 3.3L6.4 0.7Z"
        fill="currentColor"
        strokeLinejoin="round"
      />
      {/* Nairobi, where most cases are recorded */}
      <circle cx="9.6" cy="15.1" r="2.1" fill="#C0262D" stroke={dotStroke} strokeWidth="1" />
    </svg>
  );
}
