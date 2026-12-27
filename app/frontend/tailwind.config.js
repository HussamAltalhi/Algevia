// Every colour is a token of src/index.css (docs/DESIGN_SYSTEM.md).
const TOKENS =
  'bg surface muted line control ink sub accent accent-ink bar bar-ink bar-sub success success-soft warning warning-soft danger danger-soft info info-soft' +
  ' mark-1 mark-2 mark-3 mark-4 mark-5 mark-6 mark-7 mark-8 mark-9';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: Object.fromEntries(TOKENS.split(' ').map((t) => [t, `rgb(var(--${t}) / <alpha-value>)`])),
      borderRadius: { md: 'var(--radius-control)', lg: 'var(--radius-card)' },
      // H09: one step above body text for page titles; it follows the learner's own text size
      fontSize: { title: ['1.5rem', { lineHeight: '2rem' }] },
      boxShadow: { card: 'var(--shadow-card)', pop: 'var(--shadow-pop)' },
    },
  },
  plugins: [],
};
