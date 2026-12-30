import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx}',
    './src/components/**/*.{js,ts,jsx,tsx}',
    './src/layout/**/*.{js,ts,jsx,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        bg: "rgb(var(--bg) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        muted: "rgb(var(--muted) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        "surface-soft": "rgb(var(--surface-soft) / <alpha-value>)",
        "theme-border": "rgb(var(--border) / <alpha-value>)",
        "button-text": "rgb(var(--button-text) / <alpha-value>)",
        "primary-dark": "rgb(var(--primary-dark) / <alpha-value>)",
        brand: "rgb(var(--primary) / <alpha-value>)",
        sage: "rgb(var(--accent-soft) / <alpha-value>)",
        peach: "rgb(var(--warm) / <alpha-value>)",
        primary: "rgb(var(--primary) / <alpha-value>)",
        accent: "rgb(var(--accent) / <alpha-value>)",
        warm: "rgb(var(--warm) / <alpha-value>)",
      },
      borderRadius: {
        xl: 'var(--radius)'
      },
      container: {
        center: true,
        padding: '1rem'
      }
    }
  },
  plugins: []
}

export default config
