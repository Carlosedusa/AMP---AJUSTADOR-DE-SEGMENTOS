'use strict';

const { LIMITES_PADRAO } = require('./maquina');

const MAXIMOS = {
  toleranciaGap: 10,
  diferencaMaxima: 10,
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

// Grava só o que difere do padrão, para que uma mudança de regra em versão nova passe a valer.
function limitesParaGravar(limites) {
  const alterados = Object.entries(limites).filter(([chave, v]) => v !== LIMITES_PADRAO[chave]);
  return { formato: 2, ...Object.fromEntries(alterados) };
}

// Até a versão 1.5.0 todos os limites eram gravados: os de gap são das regras antigas e são descartados.
function lerGravados(gravados) {
  if (gravados?.formato === 2) return normalizarLimites(gravados);
  return normalizarLimites({ ...gravados, toleranciaGap: undefined, diferencaMaxima: undefined });
}

module.exports = { normalizarLimites, limitesParaGravar, lerGravados };
