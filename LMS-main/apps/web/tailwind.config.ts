import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/providers/**/*.{js,ts,jsx,tsx,mdx}',
    './src/lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#1c498c',
          700: '#163A70',
          600: '#2156A3',
          500: '#2D65B5',
          50: '#E9EFF8',
          '050': '#E9EFF8',
        },
        accent: {
          DEFAULT: '#D99A2B',
          50: '#FBF3E3',
          '050': '#FBF3E3',
        },
        vbs: {
          bg: '#F4F6FB',
          surface: '#FFFFFF',
          surface2: '#FAFBFD',
          text: '#1A2233',
          muted: '#5A6579',
          faint: '#8A94A6',
          border: '#E4E9F2',
          borderStrong: '#CDD5E4',
        },
        success: {
          DEFAULT: '#1F9D57',
          50: '#E7F6ED',
          '050': '#E7F6ED',
        },
        warning: {
          DEFAULT: '#E0A030',
          50: '#FBF1DD',
          '050': '#FBF1DD',
        },
        danger: {
          DEFAULT: '#D64545',
          50: '#FBEAEA',
          '050': '#FBEAEA',
        },
        info: {
          DEFAULT: '#2563B0',
          50: '#EAF1FB',
          '050': '#EAF1FB',
        },
      },
      spacing: {
        sidebar: '248px',
        topbar: '62px',
      },
      borderRadius: {
        vbs: '12px',
        'vbs-sm': '8px',
      },
      boxShadow: {
        vbs: '0 1px 2px rgba(16,32,64,.04), 0 6px 20px rgba(16,32,64,.06)',
        'vbs-lg': '0 8px 30px rgba(16,32,64,.12)',
      },
      fontFamily: {
        sans: [
          'var(--font-be-vietnam)',
          'Be Vietnam Pro',
          'system-ui',
          'Segoe UI',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};

export default config;
