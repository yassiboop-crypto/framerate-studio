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
            frOrange: '#7762db',
            frAmber: '#9279e5',
            frBlueLight: '#a3c6bd',
            frBlueDark: '#46506c',
            lbGreen: '#00e054'
          },
          fontFamily: {
            sans: ['Plus Jakarta Sans', 'Alexandria', 'sans-serif'],
            mono: ['JetBrains Mono', 'monospace']
          }
        }
      }
    };
