
/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx}',
  ],

  theme: {
    extend: {
      colors: {
        // Main CarePoint palette: Warm Mocha
        brand: {
          50: '#F8F3ED',
          100: '#EFE4D7',
          200: '#DFCCB8',
          300: '#CCAF92',
          400: '#BB9673',
          500: '#9D7756',
          600: '#806047',
          700: '#684C38',
          800: '#513B2D',
          900: '#3C2B22',
        },

        // Warm neutral colors
        stone: {
          50: '#FAF8F4',
          100: '#F3EEE7',
          200: '#E7DED3',
          300: '#D6C8B9',
          400: '#B8A797',
          500: '#938170',
          600: '#746353',
          700: '#594A3E',
          800: '#40342C',
          900: '#2E251F',
          950: '#211A15',
        },

        // Soft sage accent for confirmed appointments
        blue: {
          50: '#F0F4EC',
          100: '#E0E9D9',
          200: '#CBD9BF',
          300: '#B2C6A3',
          400: '#92AA80',
          500: '#789467',
          600: '#647D55',
          700: '#506443',
          800: '#405036',
          900: '#303C29',
          950: '#1D2519',
        },
      },

      boxShadow: {
        soft: '0 10px 30px rgba(73, 53, 41, 0.07)',
        'soft-lg': '0 18px 45px rgba(73, 53, 41, 0.10)',
        'warm-glow': '0 8px 24px rgba(128, 96, 71, 0.15)',
      },
    },
  },

  plugins: [],
};
