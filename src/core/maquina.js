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

// Lado: de quem olha no sentido de lingotamento, a partir do molde (confirmado por Sá).
// Cilindros de ajuste do gap e o sensor do Roll Gap Checker que representa cada um.
const CILINDROS = [
  { cilindro: 1, posicao: 'entrada', lado: 'esquerdo', sensor: 2 },
  { cilindro: 2, posicao: 'entrada', lado: 'direito', sensor: 5 },
  { cilindro: 3, posicao: 'saida', lado: 'esquerdo', sensor: 2 },
  { cilindro: 4, posicao: 'saida', lado: 'direito', sensor: 5 },
];

const LIMITES_PADRAO = {
  toleranciaGap: 0.3, // mm, ±
  diferencaMaxima: 0.3, // mm, entre dois cilindros quaisquer do mesmo equipamento
  toleranciaAlinhamento: 0.5, // mm, ±
  limiteTravamento: 80, // %
};

// Acréscimo de campo, em mm (definido por Sá): aumenta o valor a ajustar nestes rolos, no mesmo sinal do erro.
// Entra só no valor mostrado para o ajuste, e não no cálculo do gap.
const ACRESCIMO_CAMPO = { 63: 0.22, 69: 0.23, 70: 2.45, 76: 0.36 };

// Sensores usados no gap, em ordem crescente.
const SENSORES_GAP = [...new Set(CILINDROS.map((c) => c.sensor))].sort((a, b) => a - b);

// Os quatro cilindros são comparados entre si: entrada com saída, esquerdo com direito e diagonais.
const PARES_GAP = [[1, 3], [2, 4], [1, 2], [3, 4], [1, 4], [2, 3]];

module.exports = { EQUIPAMENTOS, CILINDROS, PARES_GAP, SENSORES_GAP, ACRESCIMO_CAMPO, LIMITES_PADRAO };
