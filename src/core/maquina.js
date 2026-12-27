'use strict';

// Composição da máquina: faixa de rolos do Bender e dos 16 segmentos.
const FAIXAS = [
  [3, 18],
  [19, 26], [27, 34], [35, 41], [42, 48], [49, 55], [56, 62], [63, 69], [70, 76],
  [77, 83], [84, 90], [91, 97], [98, 104], [105, 111], [112, 118], [119, 125], [126, 132],
];

const EQUIPAMENTOS = FAIXAS.map(([entrada, saida], i) => ({
  id: i,
  nome: i === 0 ? 'Bender' : `Segmento ${i}`,
  entrada,
  saida,
}));

// Cilindros de ajuste do gap e o sensor do Roll Gap Checker que representa cada um.
const CILINDROS = [
  { cilindro: 1, posicao: 'entrada', sensor: 6 },
  { cilindro: 2, posicao: 'entrada', sensor: 1 },
  { cilindro: 3, posicao: 'saida', sensor: 6 },
  { cilindro: 4, posicao: 'saida', sensor: 1 },
];

const LIMITES_PADRAO = {
  toleranciaGap: 0.5, // mm, ±
  diferencaEntradaSaida: 0.4, // mm
  toleranciaAlinhamento: 0.5, // mm, ±
  limiteTravamento: 80, // %
};

module.exports = { EQUIPAMENTOS, CILINDROS, LIMITES_PADRAO };
