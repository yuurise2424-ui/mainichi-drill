/* 「ポップ」テーマ：白ベースで明るい色。ダークは青テーマの暗い色を使う */
window.THEMES = Object.assign({
  pop: {
    seed: '#5b4bdb',
    light: {
      'primary': '#5b4bdb', 'on-primary': '#ffffff', 'primary-container': '#e8e4ff', 'on-primary-container': '#21136b',
      'secondary': '#5d5a73', 'on-secondary': '#ffffff', 'secondary-container': '#eeebff', 'on-secondary-container': '#232043',
      'tertiary': '#d63384', 'on-tertiary': '#ffffff', 'tertiary-container': '#ffe0ee', 'on-tertiary-container': '#4a0025',
      'error': '#e5484d', 'on-error': '#ffffff', 'error-container': '#ffe5e5', 'on-error-container': '#5c0b0e',
      'surface': '#ffffff', 'on-surface': '#1d1b26', 'surface-variant': '#efedf6', 'on-surface-variant': '#615e70',
      'outline': '#8f8ca0', 'outline-variant': '#e6e3ef', 'inverse-surface': '#2d2b36', 'inverse-on-surface': '#f4f2fb', 'inverse-primary': '#c7bfff',
      'surface-dim': '#e3e1ea', 'surface-bright': '#ffffff',
      'surface-container-lowest': '#ffffff', 'surface-container-low': '#f8f7fd', 'surface-container': '#f3f1fa', 'surface-container-high': '#edebf6', 'surface-container-highest': '#e7e4f1',
      'scrim': '#000000', 'shadow': '#000000',
      'success': '#14a05a', 'on-success': '#ffffff', 'success-container': '#d6f8e4', 'on-success-container': '#003a1c',
    },
    dark: window.THEMES.blue.dark,
  },
}, window.THEMES);
