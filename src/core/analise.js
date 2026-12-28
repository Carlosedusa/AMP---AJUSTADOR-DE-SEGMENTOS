'use strict';

const { EQUIPAMENTOS, CILINDROS, PARES_GAP, SENSORES_GAP, ACRESCIMO_CAMPO, LIMITES_PADRAO } = require('./maquina');

// Folga para arredondamento de ponto flutuante: um valor igual ao limite é aceito.
const EPS = 1e-9;
const excede = (valor, limite) => Math.abs(valor) > limite + EPS;
const valorEm = (secao, rolo, coluna) => secao.get(rolo)?.[coluna] ?? null;

/**
 * Ajuste de gap de um equipamento.
 * Erro positivo = gap maior que o nominal = o cilindro precisa fechar (ajuste negativo).
 *
 * 1. Cilindro com erro fora da tolerância volta ao gap nominal.
 * 2. Entre dois cilindros quaisquer do mesmo equipamento, os erros que sobram não podem
 *    diferir mais que o limite. Enquanto algum par passar do
 *    limite, volta ao nominal o cilindro de maior erro entre os pares que passam.
 *    A comparação usa o erro, e não o gap medido, porque o gap nominal varia de um rolo
 *    para outro (conicidade).
 */
function analisarGap(medicao, eq, limites) {
  const cilindros = CILINDROS.map(({ cilindro, posicao, lado, sensor }) => {
    const rolo = eq[posicao];
    const erro = valorEm(medicao.erroGap, rolo, sensor - 1);
    const corrigir = erro !== null && excede(erro, limites.toleranciaGap);
    return {
      cilindro,
      posicao,
      lado,
      sensor,
      rolo,
      medido: valorEm(medicao.gap, rolo, sensor - 1),
      erro,
      motivo: corrigir ? 'tolerancia' : null,
    };
  });

  const residual = (c) => (c.motivo ? 0 : c.erro);
  const pares = PARES_GAP.map((par) => par.map((n) => cilindros[n - 1]))
    .filter((par) => par.every((c) => c.erro !== null));
  const diferenca = ([a, b]) => Math.abs(residual(a) - residual(b));
  const antes = new Map(pares.map((par) => [par, Math.abs(par[0].erro - par[1].erro)]));
  for (;;) {
    const candidatos = pares
      .filter((par) => excede(diferenca(par), limites.diferencaMaxima))
      .flatMap(([a, b]) => [[a, b], [b, a]])
      .filter(([c]) => !c.motivo)
      .sort(([a], [b]) => Math.abs(b.erro) - Math.abs(a.erro));
    if (!candidatos.length) break;
    const [c, outro] = candidatos[0];
    c.comparado = { cilindro: outro.cilindro, corrigido: outro.motivo !== null };
    c.motivo = 'diferenca';
  }
  const diferencas = PARES_GAP.map(([a, b]) => {
    const par = pares.find(([x, y]) => x.cilindro === a && y.cilindro === b);
    return { cilindros: [a, b], antes: par ? antes.get(par) : null, depois: par ? diferenca(par) : null };
  });

  for (const c of cilindros) {
    c.ajuste = c.erro === null ? null : c.motivo ? -c.erro : 0;
    // Valor para o ajuste em campo: o erro medido mais o acréscimo do rolo, que segue o sinal do erro.
    c.acrescimo = Math.sign(c.erro ?? 0) * (ACRESCIMO_CAMPO[c.rolo] ?? 0);
    c.campo = c.motivo ? c.erro + c.acrescimo : null;
  }
  return { cilindros, diferencas };
}

// Erro de passo positivo = rolo baixo; negativo = rolo alto (manual do SCM, tela de alinhamento).
function analisarAlinhamento(medicao, eq, limites) {
  const pontos = [];
  for (const posicao of ['entrada', 'saida']) {
    for (const [lado, secao] of [['esquerdo', 'passoEsquerdo'], ['direito', 'passoDireito']]) {
      const erro = valorEm(medicao[secao], eq[posicao], 0);
      pontos.push({
        posicao,
        lado,
        rolo: eq[posicao],
        erro,
        fora: erro !== null && excede(erro, limites.toleranciaAlinhamento),
      });
    }
  }
  return pontos;
}

// 0 % = rolo girando livre; 100 % = rolo travado. Vale a maior leitura dos 3 sensores.
function analisarTravamento(medicao, eq, limites) {
  const rolos = [];
  for (let rolo = eq.entrada; rolo <= eq.saida; rolo++) {
    // Face externa (lado fixo) = rolo inferior; face interna (lado solto) = rolo superior.
    for (const [posicao, secao] of [['superior', 'rotacaoInterna'], ['inferior', 'rotacaoExterna']]) {
      const lidos = (medicao[secao].get(rolo) ?? []).filter((v) => v !== null);
      const maximo = lidos.length ? Math.max(...lidos) : null;
      rolos.push({
        rolo,
        posicao,
        maximo,
        verificar: maximo !== null && maximo > limites.limiteTravamento + EPS,
      });
    }
  }
  return rolos;
}

// Erro de gap dos sensores usados nos cilindros, em cada par de rolos, para o gráfico; null = sem leitura.
function errosPorRolo(medicao, eq) {
  return Array.from({ length: eq.saida - eq.entrada + 1 }, (_, i) => ({
    rolo: eq.entrada + i,
    leituras: SENSORES_GAP.map((sensor) => ({ sensor, erro: valorEm(medicao.erroGap, eq.entrada + i, sensor - 1) })),
  }));
}

// Erro de passo dos dois lados em cada rolo, para os gráficos; null = sem leitura.
function passosPorRolo(medicao, eq) {
  return Array.from({ length: eq.saida - eq.entrada + 1 }, (_, i) => ({
    rolo: eq.entrada + i,
    esquerdo: valorEm(medicao.passoEsquerdo, eq.entrada + i, 0),
    direito: valorEm(medicao.passoDireito, eq.entrada + i, 0),
  }));
}

// Leituras dos três sensores de rotação em cada rolo, da esquerda para a direita, para o gráfico; null = sem leitura.
function rotacoesPorRolo(medicao, eq) {
  const leituras = (secao, rolo) => [0, 1, 2].map((i) => valorEm(medicao[secao], rolo, i));
  return Array.from({ length: eq.saida - eq.entrada + 1 }, (_, i) => ({
    rolo: eq.entrada + i,
    superior: leituras('rotacaoInterna', eq.entrada + i),
    inferior: leituras('rotacaoExterna', eq.entrada + i),
  }));
}

/**
 * Gap estimado depois dos ajustes, com a mesma forma de { gap, errosGap }.
 * A estrutura superior é tratada como rígida: em cada lado, a correção do erro varia em linha
 * reta do cilindro de entrada ao de saída, com os rolos igualmente espaçados.
 * Cilindro sem leitura fica sem correção.
 */
function simularAjuste(eq, gap, errosGap) {
  const cilindros = gap.cilindros.map((c) => ({
    ...c,
    antes: c.erro,
    erro: c.erro === null ? null : c.erro + c.ajuste,
    medido: c.medido === null ? null : c.medido + (c.ajuste ?? 0),
    motivo: null,
  }));
  const ajusteEm = (sensor, posicao) => gap.cilindros.find((c) => c.sensor === sensor && c.posicao === posicao).ajuste ?? 0;
  return {
    gap: { cilindros, diferencas: gap.diferencas.map((d) => ({ ...d, antes: d.depois })) },
    errosGap: errosGap.map(({ rolo, leituras }) => {
      const t = (rolo - eq.entrada) / (eq.saida - eq.entrada);
      return {
        rolo,
        leituras: leituras.map(({ sensor, erro }) => ({
          sensor,
          antes: erro,
          erro: erro === null ? null : erro + ajusteEm(sensor, 'entrada') * (1 - t) + ajusteEm(sensor, 'saida') * t,
        })),
      };
    }),
  };
}

function situacao(algumFora, algumSemLeitura) {
  if (algumFora) return 'fora';
  return algumSemLeitura ? 'sem-leitura' : 'ok';
}

function analisar(medicao, limites = LIMITES_PADRAO) {
  return EQUIPAMENTOS.map((eq) => {
    const gap = analisarGap(medicao, eq, limites);
    const alinhamento = analisarAlinhamento(medicao, eq, limites);
    const travamento = analisarTravamento(medicao, eq, limites);
    const errosGap = errosPorRolo(medicao, eq);
    return {
      ...eq,
      errosGap,
      gap,
      posAjuste: simularAjuste(eq, gap, errosGap),
      alinhamento,
      passos: passosPorRolo(medicao, eq),
      travamento,
      rotacoes: rotacoesPorRolo(medicao, eq),
      situacao: {
        gap: situacao(gap.cilindros.some((c) => c.motivo), gap.cilindros.some((c) => c.erro === null)),
        alinhamento: situacao(alinhamento.some((p) => p.fora), alinhamento.some((p) => p.erro === null)),
        travamento: situacao(travamento.some((r) => r.verificar), travamento.some((r) => r.maximo === null)),
      },
    };
  });
}

module.exports = { analisar };
