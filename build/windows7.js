'use strict';
// Instalador para Windows 7: o Electron 22 é o último que funciona nele.
// Em 32 bits (ia32), serve para Windows de 32 e de 64 bits.
const { build } = require('../package.json');

module.exports = {
  ...build,
  electronVersion: '22.3.27',
  nsis: { ...build.nsis, artifactName: 'Instalador-Ajustador-de-Segmentos-${version}-Windows7.${ext}' },
};
