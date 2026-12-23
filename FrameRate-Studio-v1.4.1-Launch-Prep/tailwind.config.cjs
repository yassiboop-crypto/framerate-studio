module.exports = {
      content: ['./index.html', './taste-lab.html', './js/**/*.js'],
      darkMode: 'class',
      theme: {
        extend: {
          colors: {
            noir: '#111219',
            surface: '#191b24',
            card: '#22232e',
            border: '#323541',
            frOrange: '#367cdd',
            frAmber: '#6698ed',
            frBlueLight: '#88b9f0',
            frBlueDark: '#46506c',
            lbGreen: '#00e054'
          },
          fontFamily: {
            sans: ['Manrope Variable', 'Alexandria Variable', 'sans-serif'],
            mono: ['JetBrains Mono', 'monospace']
          }
        }
      }
    };
