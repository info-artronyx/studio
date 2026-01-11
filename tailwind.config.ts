
import type {Config} from 'tailwindcss';

export default {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1400px',
      },
    },
    extend: {
      fontFamily: {
        sans: ['Poppins', 'Anek Bangla', 'sans-serif'],
        body: ['Poppins', 'Anek Bangla', 'sans-serif'],
        headline: ['Anek Bangla', 'sans-serif'],
      },
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        'neon-cyan': 'hsl(var(--neon-cyan))',
        'neon-magenta': 'hsl(var(--neon-magenta))',
        'electric-yellow': 'hsl(var(--electric-yellow))',
        chart: {
          '1': 'hsl(var(--chart-1))',
          '2': 'hsl(var(--chart-2))',
          '3': 'hsl(var(--chart-3))',
          '4': 'hsl(var(--chart-4))',
          '5': 'hsl(var(--chart-5))',
        },
        blue: {
          '500': '#3b82f6',
          '500/30': 'rgba(59, 130, 246, 0.3)',
          '500/20': 'rgba(59, 130, 246, 0.2)',
        },
        teal: {
            '400': '#2dd4bf',
            '500': '#14b8a6',
           '500/30': 'rgba(20, 184, 166, 0.3)',
           '500/20': 'rgba(20, 184, 166, 0.2)',
        }
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      keyframes: {
        'accordion-down': {
          from: {
            height: '0',
          },
          to: {
            height: 'var(--radix-accordion-content-height)',
          },
        },
        'accordion-up': {
          from: {
            height: 'var(--radix-accordion-content-height)',
          },
          to: {
            height: '0',
          },
        },
        'line-draw': {
          '0%': { height: '0' },
          '100%': { height: '100%' },
        },
        'step-appear': {
            '0%': { opacity: '0', transform: 'scale(0.5)' },
            '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'fade-in': {
            '0%': { opacity: '0', transform: 'translateY(10px)' },
            '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'border-beam': {
            '0%': { 'background-position': '0% 50%' },
            '100%': { 'background-position': '100% 50%' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
        'line-draw': 'line-draw 1s ease-out forwards',
        'step-appear': 'step-appear 0.5s ease-out forwards',
        'fade-in': 'fade-in 0.8s ease-out forwards',
        'fade-in-delay': 'fade-in 0.8s ease-out 0.4s forwards',
        'border-beam': 'border-beam 4s linear infinite',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
} satisfies Config;
