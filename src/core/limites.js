'use strict';

const { LIMITES_PADRAO } = require('./maquina');

const MAXIMOS = {
  toleranciaGap: 10,
  diferencaEntradaSaida: 10,
  toleranciaAlinhamento: 10,
  limiteTravamento: 100,
};

// Aceita só números entre 0 (exclusive) e o máximo; o que faltar ou for inválido volta ao padrão.
function normalizarLimites(entrada) {
  const saida = {};
  for (const [chave, padrao] of Object.entries(LIMITES_PADRAO)) {
    const v = entrada?.[chave];
    saida[chave] = typeof v === 'number' && v > 0 && v <= MAXIMOS[chave] ? v : padrao;
  }
  return saida;
}

module.exports = { normalizarLimites };
