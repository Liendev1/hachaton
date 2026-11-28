/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        arena: {
          bg: '#090d16',
          panel: '#111827',
          border: '#1f2937',
          red: '#ef4444',
          blue: '#3b82f6',
          gold: '#f59e0b',
          elixir: '#c026d3',
          solana: '#14f195',
        },
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
