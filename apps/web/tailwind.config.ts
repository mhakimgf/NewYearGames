import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        arcade: {
          bg: '#17152B',
          surface: '#302B4D',
          yellow: '#FFE66D',
          purple: '#A78BFA',
          blue: '#38BDF8',
        },
        danger: {
          bg: '#140509',
          surface: '#2A0B12',
          crimson: '#EF4444',
          blood: '#B91C1C',
          ember: '#FB923C',
        },
      },
      fontFamily: {
        arcade: ['var(--font-arcade)', 'monospace'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'neon-yellow': '0 0 18px rgba(255, 230, 109, 0.35)',
        'neon-purple': '0 0 18px rgba(167, 139, 250, 0.35)',
        'neon-blue': '0 0 18px rgba(56, 189, 248, 0.35)',
        'danger-red': '0 0 22px rgba(239, 68, 68, 0.45)',
      },
    },
  },
  plugins: [],
};

export default config;
