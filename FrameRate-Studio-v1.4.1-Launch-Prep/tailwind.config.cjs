module.exports = {
      content: ['./index.html', './taste-lab.html', './js/**/*.js'],
      darkMode: 'class',
      theme: {
        extend: {
          colors: {
            noir: '#07080a',
            surface: '#0f1217',
            card: '#151922',
            border: '#232b38',
            frOrange: '#ff5522',
            frAmber: '#ff8000',
            frBlueLight: '#40bcf4',
            frBlueDark: '#365d7e',
            lbGreen: '#00e054'
          },
          fontFamily: {
            sans: ['Plus Jakarta Sans', 'Alexandria', 'sans-serif'],
            mono: ['JetBrains Mono', 'monospace']
          }
        }
      }
    };
