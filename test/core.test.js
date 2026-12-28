'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lerMedicao, ErroDeMedicao } = require('../src/core/medicao');
const { analisar } = require('../src/core/analise');
const { normalizarLimites, limitesParaGravar, lerGravados } = require('../src/core/limites');
const { EQUIPAMENTOS, LIMITES_PADRAO } = require('../src/core/maquina');

const csv = fs.readFileSync(path.join(__dirname, 'dados', 'medicao-ficticia.CSV'), 'utf8');

// Medição sintética: tudo zerado, com os valores indicados por seção/rolo.
function medicao(alteracoes = {}) {
  const colunas = { gap: 6, erroGap: 6, passoEsquerdo: 1, passoDireito: 1, rotacaoExterna: 3, rotacaoInterna: 3 };
  const m = {};
  for (const [secao, n] of Object.entries(colunas)) {
    m[secao] = new Map();
    for (let r = 3; r <= 132; r++) m[secao].set(r, Array(n).fill(0));
    for (const [r, v] of Object.entries(alteracoes[secao] ?? {})) m[secao].set(Number(r), v);
  }
  return m;
}
// Cilindros 1 e 3 (esquerdo) usam o sensor 2; cilindros 2 e 4 (direito), o sensor 5.
const erros = (direito, esquerdo) => [9, esquerdo, 9, 9, direito, 9]; // os outros sensores não entram no cálculo
const ajustes = (eq) => eq.gap.cilindros.map((c) => c.ajuste);
const quase = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} != ${b}`));

test('os equipamentos cobrem os rolos 3 a 132 sem falha nem sobreposição', () => {
  assert.equal(EQUIPAMENTOS.length, 17);
  let proximo = 3;
  for (const e of EQUIPAMENTOS) {
    assert.equal(e.entrada, proximo);
    proximo = e.saida + 1;
  }
  assert.equal(proximo, 133);
});

test('lê cabeçalho, seções e leituras ausentes', () => {
  const m = lerMedicao(csv);
  assert.equal(m.cabecalho.realizada, '3:14pm 16 July 2026');
  assert.equal(m.cabecalho.veio, 'St1');
  assert.equal(m.erroGap.get(77)[4], -0.56);
  assert.equal(m.gap.get(77)[4], 260.94);
  assert.equal(m.erroGap.get(103)[4], null);
  assert.deepEqual(m.passoEsquerdo.get(19), [0.74]);
  assert.deepEqual(m.passoDireito.get(26), [-0.63]);
  assert.deepEqual(m.passoEsquerdo.get(132), [null]);
  assert.equal(m.rotacaoExterna.get(49)[1], 85);
  assert.equal(m.rotacaoInterna.get(61)[2], 92);
  for (const s of ['gap', 'erroGap', 'passoEsquerdo', 'passoDireito', 'rotacaoExterna', 'rotacaoInterna']) {
    assert.equal(m[s].size, 132, s);
  }
});

test('o gráfico recebe os sensores 2 e 5 dos rolos 3 a 132, com falha onde não há leitura', () => {
  const pontos = analisar(lerMedicao(csv)).flatMap((e) => e.errosGap);
  assert.deepEqual(pontos.map((p) => p.rolo), Array.from({ length: 130 }, (_, i) => i + 3));
  assert.ok(pontos.every((p) => p.leituras.map((l) => l.sensor).join() === '2,5'));
  assert.equal(pontos.find((p) => p.rolo === 77).leituras[1].erro, -0.56);
  assert.equal(pontos.find((p) => p.rolo === 103).leituras[1].erro, null);
});

test('CSV regravado pelo Excel em português dá o mesmo resultado', () => {
  const pt = csv.split('\r\n').map((l) => l.replace(/,/g, ';').replace(/(\d)\.(\d)/g, '$1,$2')).join('\r\n');
  assert.deepEqual(analisar(lerMedicao(pt)), analisar(lerMedicao(csv)));
});

test('linhas extras no cabeçalho não deslocam a leitura', () => {
  assert.deepEqual(analisar(lerMedicao('Nota,x\r\nOutra,y\r\n' + csv)), analisar(lerMedicao(csv)));
});

test('recusa arquivo que não é medição e medição incompleta', () => {
  assert.throws(() => lerMedicao('a,b\n1,2'), ErroDeMedicao);
  assert.throws(() => lerMedicao(csv.slice(0, csv.indexOf('OUTER ROLL'))), /OUTER ROLL ROTATION/);
});

test('gap: cilindros usam sensor 2 e sensor 5 na entrada e na saída', () => {
  const [, s1] = analisar(medicao({ erroGap: { 19: erros(0.7, -0.6), 26: erros(0.9, -0.8) } }));
  quase(ajustes(s1), [0.6, -0.7, 0.8, -0.9]);
  assert.deepEqual(s1.gap.cilindros.map((c) => [c.cilindro, c.rolo, c.sensor]),
    [[1, 19, 2], [2, 19, 5], [3, 26, 2], [4, 26, 5]]);
});

test('gap: valor exatamente na tolerância é aceito', () => {
  const [, s1] = analisar(medicao({ erroGap: { 19: erros(0.3, 0.3), 26: erros(0.3, 0.3) } }));
  quase(ajustes(s1), [0, 0, 0, 0]);
  assert.equal(s1.situacao.gap, 'ok');
});

test('gap: diferença entre entrada e saída acima de 0,30 mm corrige o cilindro de maior erro', () => {
  const [, s1] = analisar(medicao({ erroGap: { 19: erros(0.2, 0), 26: erros(-0.15, 0) } }));
  quase(ajustes(s1), [0, -0.2, 0, 0]);
  assert.equal(s1.gap.cilindros[1].motivo, 'diferenca');
  assert.deepEqual(s1.gap.cilindros[1].comparado, { cilindro: 4, corrigido: false });
});

test('gap: diferença entre esquerdo e direito acima de 0,30 mm também corrige', () => {
  const [, s1] = analisar(medicao({ erroGap: { 19: erros(0.1, 0.1), 26: erros(-0.1, 0.24) } }));
  quase(ajustes(s1), [0, 0, -0.24, 0]);
  assert.deepEqual(s1.gap.cilindros[2].comparado, { cilindro: 4, corrigido: false });
});

test('gap: diferença nas diagonais acima de 0,30 mm também corrige', () => {
  const [, s1, s2] = analisar(medicao({
    erroGap: { 19: erros(0, 0.2), 26: erros(-0.15, 0), 27: erros(-0.2, 0), 34: erros(0, 0.15) },
  }));
  quase(ajustes(s1), [-0.2, 0, 0, 0]);
  assert.deepEqual(s1.gap.cilindros[0].comparado, { cilindro: 4, corrigido: false });
  quase(ajustes(s2), [0, 0.2, 0, 0]);
  assert.deepEqual(s2.gap.cilindros[1].comparado, { cilindro: 3, corrigido: false });
});

test('gap: diferença exatamente no limite é aceita, e erro igual nos quatro cilindros não gera ajuste', () => {
  const [, s1, s2] = analisar(medicao({
    erroGap: { 19: erros(0.3, 0), 26: erros(0.3, 0), 27: erros(0.25, 0.25), 34: erros(0.25, 0.25) },
  }));
  quase(ajustes(s1), [0, 0, 0, 0]);
  quase(ajustes(s2), [0, 0, 0, 0]);
});

test('gap: cilindro que volta ao nominal leva junto os vizinhos que ficam a mais de 0,30 mm', () => {
  const [, s1] = analisar(medicao({ erroGap: { 19: erros(0.45, 0.6), 26: erros(0.1, 0.45) } }), { ...LIMITES_PADRAO, toleranciaGap: 0.5 });
  quase(ajustes(s1), [-0.6, -0.45, -0.45, 0]);
  assert.deepEqual(s1.gap.cilindros.map((c) => c.motivo), ['tolerancia', 'diferenca', 'diferenca', null]);
  assert.deepEqual(s1.gap.cilindros[2].comparado, { cilindro: 1, corrigido: true });
});

test('gap: sem leitura não gera ajuste e fica sinalizado', () => {
  const [, s1] = analisar(medicao({ erroGap: { 19: erros(0, null) } }));
  assert.equal(s1.gap.cilindros[0].ajuste, null);
  assert.equal(s1.gap.diferencas[0].antes, null);
  assert.equal(s1.situacao.gap, 'sem-leitura');
});

test('gap: depois dos ajustes a medição de exemplo cumpre os dois limites', () => {
  for (const eq of analisar(lerMedicao(csv))) {
    for (const c of eq.gap.cilindros) assert.ok(Math.abs(c.erro + c.ajuste) <= 0.3 + 1e-9);
    for (const d of eq.gap.diferencas) assert.ok(d.depois === null || d.depois <= 0.3 + 1e-9);
  }
});

test('pós-ajuste: cilindros corrigidos vão ao nominal e a correção varia em linha reta entre os rolos', () => {
  const [, s1] = analisar(medicao({ erroGap: { 19: erros(0.1, -0.7), 22: erros(0.1, 0.2), 26: erros(0.1, 0), 24: erros(null, 0) } }));
  const { gap, errosGap } = s1.posAjuste;
  quase(gap.cilindros.map((c) => c.erro), [0, 0.1, 0, 0.1]);
  assert.equal(gap.cilindros[0].antes, -0.7);
  const s2 = (rolo) => errosGap.find((p) => p.rolo === rolo).leituras[0];
  quase([s2(19).erro, s2(22).erro, s2(26).erro], [0, 0.2 + 0.7 * (4 / 7), 0]);
  assert.equal(s2(22).antes, 0.2);
  assert.equal(errosGap.find((p) => p.rolo === 24).leituras[1].erro, null);
});

test('pós-ajuste: a medição de exemplo cumpre a tolerância e a diferença máxima nos cilindros', () => {
  for (const { posAjuste: { gap } } of analisar(lerMedicao(csv))) {
    for (const c of gap.cilindros) assert.ok(Math.abs(c.erro) <= 0.3 + 1e-9);
    for (const d of gap.diferencas) assert.ok(d.antes <= 0.3 + 1e-9);
  }
});

test('alinhamento: aponta lado e posição, só na entrada e na saída', () => {
  const [, s1] = analisar(medicao({ passoEsquerdo: { 19: [0.51], 22: [3] }, passoDireito: { 26: [-0.7] } }));
  assert.deepEqual(s1.alinhamento.filter((p) => p.fora).map((p) => [p.posicao, p.lado, p.rolo]),
    [['entrada', 'esquerdo', 19], ['saida', 'direito', 26]]);
});

test('os gráficos de alinhamento recebem os dois lados dos rolos 3 a 132', () => {
  const pontos = analisar(lerMedicao(csv)).flatMap((e) => e.passos);
  assert.deepEqual(pontos.map((p) => p.rolo), Array.from({ length: 130 }, (_, i) => i + 3));
  assert.equal(pontos.find((p) => p.rolo === 19).esquerdo, 0.74);
  assert.equal(pontos.find((p) => p.rolo === 26).direito, -0.63);
  assert.equal(pontos.find((p) => p.rolo === 132).esquerdo, null);
});

test('travamento: indica rolo superior ou inferior só acima de 80 %', () => {
  const [, s1] = analisar(medicao({ rotacaoInterna: { 20: [0, 80, 0] }, rotacaoExterna: { 21: [0, null, 80.1] } }));
  assert.deepEqual(s1.travamento.filter((r) => r.verificar).map((r) => [r.rolo, r.posicao]), [[21, 'inferior']]);
});

test('o gráfico de travamento recebe os três sensores dos rolos superiores e inferiores', () => {
  const pontos = analisar(lerMedicao(csv)).flatMap((e) => e.rotacoes);
  assert.deepEqual(pontos.map((p) => p.rolo), Array.from({ length: 130 }, (_, i) => i + 3));
  assert.equal(pontos.find((p) => p.rolo === 49).inferior[1], 85);
  assert.equal(pontos.find((p) => p.rolo === 61).superior[2], 92);
});

test('limite de diferença gravado por versão antiga não vale para a regra nova', () => {
  assert.equal(normalizarLimites({ diferencaEntradaSaida: 0.4 }).diferencaMaxima, 0.3);
});

test('limites gravados: só o que difere do padrão, e os de gap de versões antigas são descartados', () => {
  assert.deepEqual(limitesParaGravar({ ...LIMITES_PADRAO, toleranciaGap: 0.4 }), { formato: 2, toleranciaGap: 0.4 });
  assert.equal(lerGravados({ formato: 2, toleranciaGap: 0.4 }).toleranciaGap, 0.4);
  assert.deepEqual(lerGravados({ toleranciaGap: 0.5, diferencaMaxima: 0.18, toleranciaAlinhamento: 0.5, limiteTravamento: 70 }), { ...LIMITES_PADRAO, limiteTravamento: 70 });
  assert.deepEqual(lerGravados(null), LIMITES_PADRAO);
});

test('limites inválidos voltam ao padrão', () => {
  assert.deepEqual(normalizarLimites(null), LIMITES_PADRAO);
  assert.equal(normalizarLimites({ toleranciaGap: -1 }).toleranciaGap, 0.3);
  assert.equal(normalizarLimites({ limiteTravamento: 60 }).limiteTravamento, 60);
});

test('acréscimo de campo só no valor mostrado dos rolos 63, 69, 70 e 76', () => {
  const eqs = analisar(medicao({ erroGap: { 63: erros(0.1, 0.4), 70: erros(-0.4, 0.74), 77: erros(0, 0.74) } }));
  const [s7, s8, s9] = [7, 8, 9].map((i) => eqs[i].gap.cilindros);
  quase([s7[0].campo, s8[0].campo, s8[1].campo, s9[0].campo], [0.62, 3.19, -2.85, 0.74]);
  assert.equal(s7[1].campo, null); // dentro da tolerância: sem ajuste
  quase([s8[0].erro, s8[0].ajuste, s8[1].ajuste], [0.74, -0.74, 0.4]); // o cálculo não muda
});
