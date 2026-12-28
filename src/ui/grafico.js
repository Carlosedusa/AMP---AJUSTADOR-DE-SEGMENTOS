'use strict';
// Gráficos de erro (mm) ao longo dos rolos, no formato do software do SCM.
const CORES_LADO = { direito: '#3987e5', esquerdo: '#d95926' };

// Erro de gap na linha dos cilindros, só nos rolos de entrada e de saída: uma bola para cada cilindro.
function desenharGraficoGap(cartao, equipamentos, tolerancia, aoAbrir) {
  // Na simulação do pós-ajuste, a medição original aparece em bolas vazadas para comparação.
  const simulado = equipamentos[0].errosGap[0].leituras[0].antes !== undefined;
  const nomeDaLinha = (cilindros) => `${cilindros.length > 1 ? 'Cilindros' : 'Cilindro'} ${cilindros.map((c) => c.cilindro).join(' e ')}, lado ${cilindros[0].lado}`;
  desenharGrafico(cartao, equipamentos, {
    titulo: `Erro de gap na entrada e na saída${simulado ? ' depois do ajuste (simulado)' : ''}, na linha dos cilindros`,
    eixo: 'Erro de gap (mm)',
    eixoRolos: 'Rolo de entrada e rolo de saída de cada equipamento',
    soBolas: true,
    tolerancia,
    altura: 380,
    linhas: equipamentos[0].errosGap[0].leituras.map(({ sensor }) => {
      const cilindros = equipamentos[0].gap.cilindros.filter((c) => c.sensor === sensor);
      return {
        cor: CORES_LADO[cilindros[0].lado],
        nome: nomeDaLinha(cilindros),
        nomeNoRolo: (p) => nomeDaLinha(p.equipamento.gap.cilindros.filter((c) => c.sensor === sensor && c.rolo === p.rolo)),
      };
    }),
    pontos: equipamentos.flatMap((e) => e.errosGap.filter((p) => p.rolo === e.entrada || p.rolo === e.saida).map((p) => ({
      rolo: p.rolo,
      equipamento: e,
      erros: p.leituras.map((l) => l.erro),
      antes: simulado ? p.leituras.map((l) => l.antes) : null,
    }))),
  }, aoAbrir);
}

// Erro de passo de um lado da máquina. Os dois lados usam a mesma escala, para comparação.
function desenharGraficoPasso(cartao, equipamentos, lado, tolerancia, aoAbrir) {
  const pontos = equipamentos.flatMap((e) => e.passos.map((p) => ({ rolo: p.rolo, equipamento: e, erros: [p[lado]] })));
  const maiorDosLados = Math.max(...equipamentos.flatMap((e) => e.passos.flatMap((p) => [p.esquerdo, p.direito])).map((v) => Math.abs(v ?? 0)));
  desenharGrafico(cartao, equipamentos, {
    titulo: `Erro de passo por rolo, lado ${lado}`,
    eixo: 'Erro de passo (mm)',
    tolerancia,
    altura: 300,
    escalaMinima: maiorDosLados,
    marcarFora: true,
    linhas: [{ cor: CORES_LADO[lado], nome: `Lado ${lado}` }],
    pontos,
  }, aoAbrir);
}

// Sensores de rotação do Roll Gap Checker, da esquerda para a direita, com o número que têm no SCM.
const SENSORES_ROTACAO = [
  { posicao: 'superior', indice: 0, sensor: 37, cor: '#3987e5' },
  { posicao: 'superior', indice: 1, sensor: 38, cor: '#d95926' },
  { posicao: 'superior', indice: 2, sensor: 39, cor: '#199e70' },
  { posicao: 'inferior', indice: 0, sensor: 34, cor: '#c98500' },
  { posicao: 'inferior', indice: 1, sensor: 35, cor: '#d55181' },
  { posicao: 'inferior', indice: 2, sensor: 36, cor: '#9085e9' },
];

// Travamento em %, com uma linha para cada sensor. Rolos inferiores em linha tracejada.
function desenharGraficoTravamento(cartao, equipamentos, limite, aoAbrir) {
  desenharGrafico(cartao, equipamentos, {
    titulo: 'Travamento por rolo',
    eixo: 'Travamento (%)',
    tolerancia: limite,
    altura: 420,
    porcento: true,
    marcarFora: true,
    linhas: SENSORES_ROTACAO.map(({ posicao, indice, sensor, cor }) => ({
      cor,
      nome: `Rolo ${posicao}, ${['esquerda', 'centro', 'direita'][indice]} (sensor ${sensor})`,
      tracejada: posicao === 'inferior',
    })),
    pontos: equipamentos.flatMap((e) => e.rotacoes.map((p) => ({
      rolo: p.rolo,
      equipamento: e,
      erros: SENSORES_ROTACAO.map(({ posicao, indice }) => p[posicao][indice]),
    }))),
  }, aoAbrir);
}

/**
 * linhas: [{ cor, nome, nomeNoRolo?, tracejada? }]; pontos: [{ rolo, equipamento, erros, antes? }], com um erro por linha.
 * soBolas: sem linhas; se duas bolas do mesmo rolo coincidem, a de trás fica maior, para continuar visível.
 * porcento: escala de 0 a 100 %, com limite só acima; senão, erro em mm com escala simétrica.
 */
function desenharGrafico(cartao, equipamentos, { titulo: nomeDoGrafico, eixo, eixoRolos = 'Número do rolo', tolerancia, altura: A, escalaMinima = 0, marcarFora = false, porcento = false, soBolas = false, linhas, pontos }, aoAbrir) {
  const simulado = Boolean(pontos[0].antes);
  const NS_SVG = 'http://www.w3.org/2000/svg';
  const s = (nome, atributos, texto) => {
    const e = document.createElementNS(NS_SVG, nome);
    for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
    if (texto !== undefined) e.textContent = texto;
    return e;
  };
  const d = (nome, classe, texto) => {
    const e = document.createElement(nome);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  };
  const num = (v, casas) => v.toFixed(casas).replace('.', ',').replace('-', '−');
  const comSinal = (v) => (v !== null && porcento ? `${num(v, 0)}%` : v === null ? 'sem leitura' : `${v > 0 ? '+' : ''}${num(v, 2)} mm`);

  const lidos = pontos.flatMap((p) => [...p.erros, ...(p.antes ?? [])]).filter((v) => v !== null);
  // Escala simétrica, com folga, em passos de 0,5 mm (ou 1 mm, se a medição tiver erros grandes).
  const maior = Math.max(tolerancia, 1, escalaMinima, ...lidos.map(Math.abs));
  const passo = porcento ? 10 : maior > 3 ? Math.ceil(maior / 5) : 0.5;
  const topo = porcento ? 100 : Math.ceil((maior * 1.03) / passo) * passo;
  const base = porcento ? 0 : -topo;
  const fora = (v) => v !== null && Math.abs(v) > tolerancia + 1e-9;

  const titulo = d('h2', '', nomeDoGrafico);
  const area = d('div', 'area-grafico');
  const legenda = d('div', 'legenda-sensores');
  cartao.replaceChildren(titulo, legenda, area);
  const L = Math.max(600, area.clientWidth);
  const m = { e: 58, d: 48, t: 26, b: 46 };
  const largura = (L - m.e - m.d) / pontos.length;
  const x = (i) => m.e + (i + 0.5) * largura;
  const y = (v) => m.t + ((topo - v) / (topo - base)) * (A - m.t - m.b);
  const svg = s('svg', {
    viewBox: `0 0 ${L} ${A}`, width: L, height: A, tabindex: 0, role: 'img',
    'aria-label': `${nomeDoGrafico}. Use as setas para percorrer os rolos e Enter para abrir o equipamento.`,
  });

  // Faixas do Bender e dos segmentos
  let inicio = 0;
  equipamentos.forEach((e, k) => {
    const n = pontos.filter((p) => p.equipamento === e).length;
    if (k % 2 === 0) svg.append(s('rect', { class: 'faixa', x: m.e + inicio * largura, y: m.t, width: n * largura, height: A - m.t - m.b }));
    svg.append(s('text', { class: 'faixa-nome', x: m.e + (inicio + n / 2) * largura, y: m.t - 9 }, k ? `S${k}` : 'Bender'));
    inicio += n;
  });

  // Grade e escala
  for (let k = Math.round(base / passo); k <= Math.round(topo / passo); k++) {
    const v = k * passo;
    svg.append(
      s('line', { class: k ? 'grade' : 'zero', x1: m.e, x2: L - m.d, y1: y(v), y2: y(v) }),
      s('text', { class: 'escala', x: m.e - 8, y: y(v) + 4 }, `${v > 0 && !porcento ? '+' : ''}${num(v, Number.isInteger(passo) ? 0 : 1)}`));
  }
  const meio = (m.t + A - m.b) / 2;
  svg.append(
    s('text', { class: 'eixo', transform: `translate(14 ${meio}) rotate(-90)` }, eixo),
    s('text', { class: 'eixo', x: (m.e + L - m.d) / 2, y: A - 5 }, eixoRolos));
  const salto = largura >= 9 ? 1 : 2;
  pontos.forEach((p, i) => {
    if (soBolas) svg.append(s('text', { x: x(i), y: A - m.b + 17 }, p.rolo));
    else if (i % salto === 0) svg.append(s('text', { class: 'rolo', transform: `translate(${x(i) + 3.5} ${A - m.b + 6}) rotate(-90)` }, p.rolo));
  });

  // Área entre as linhas; rolo sem nenhuma leitura interrompe a área.
  const extremos = pontos.map((p) => p.erros.filter((v) => v !== null)).map((v) => (v.length ? [Math.min(...v), Math.max(...v)] : null));
  for (let i = 0; linhas.length === 2 && !soBolas && i < extremos.length; i++) {
    if (!extremos[i]) continue;
    let f = i;
    while (extremos[f + 1]) f++;
    const ida = [];
    const volta = [];
    for (let k = i; k <= f; k++) {
      ida.push(`${x(k)},${y(extremos[k][1])}`);
      volta.unshift(`${x(k)},${y(extremos[k][0])}`);
    }
    svg.append(s('polygon', { class: 'envelope', points: [...ida, ...volta].join(' ') }));
    i = f;
  }

  for (const v of porcento ? [tolerancia] : [tolerancia, -tolerancia]) {
    svg.append(
      s('line', { class: 'limite', x1: m.e, x2: L - m.d, y1: y(v), y2: y(v) }),
      s('text', { class: 'limite-valor', x: L - m.d + 6, y: y(v) + 4 }, porcento ? `${num(v, 0)}%` : `${v > 0 ? '+' : ''}${num(v, 2)}`));
  }

  // Linhas do gráfico. Sem leitura, a linha é interrompida.
  const grupos = linhas.map(({ cor, tracejada }, n) => {
    const g = s('g', { class: tracejada ? 'sensor tracejada' : 'sensor' });
    g.style.setProperty('--cor', cor);
    const caminho = (valores) => valores.map((v, i) => (v === null ? '' : `${i && valores[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)).join('');
    const valores = pontos.map((p) => p.erros[n]);
    if (soBolas) {
      if (simulado) pontos.forEach((p, i) => { if (p.antes[n] !== null) g.append(s('circle', { cx: x(i), cy: y(p.antes[n]), r: 5, class: 'antes' })); });
      valores.forEach((v, i) => {
        if (v === null) return;
        const coberta = pontos[i].erros.slice(n + 1).some((w) => w !== null && Math.abs(y(w) - y(v)) < 4);
        g.append(s('circle', { cx: x(i), cy: y(v), r: coberta ? 9 : 6, class: 'bola' }));
      });
      return g;
    }
    if (simulado) g.append(s('path', { class: 'antes', d: caminho(pontos.map((p) => p.antes[n])) }));
    g.append(s('path', { d: caminho(valores) }));
    valores.forEach((v, i) => { if (v !== null) g.append(s('circle', { cx: x(i), cy: y(v), ...(marcarFora && fora(v) ? { r: 4, class: 'fora' } : { r: 2.4 }) })); });
    return g;
  });
  svg.append(...grupos);

  // Legenda: passar o ponteiro ou o foco em um nome destaca a linha ou as bolas dele.
  legenda.classList.toggle('bolas', soBolas);
  linhas.forEach(({ cor, nome }, n) => {
    const b = d('button', '', nome);
    b.style.setProperty('--cor', cor);
    const destacar = (sim) => grupos.forEach((g, k) => g.classList.toggle('apagado', sim && k !== n));
    b.addEventListener('mouseenter', () => destacar(true));
    b.addEventListener('mouseleave', () => destacar(false));
    b.addEventListener('focus', () => destacar(true));
    b.addEventListener('blur', () => destacar(false));
    legenda.append(b);
  });
  if (simulado) legenda.append(d('span', 'marca-antes', `${soBolas ? 'Bola vazada' : 'Tracejado'}: medição, antes do ajuste`));
  legenda.append(d('span', 'marca-limite', porcento ? `Limite de ${num(tolerancia, 0)}%` : `Tolerância de ±${num(tolerancia, 2)} mm`));

  // Leitura do rolo sob o ponteiro
  const cursor = s('line', { class: 'cursor', y1: m.t, y2: A - m.b, x1: 0, x2: 0 });
  cursor.style.display = 'none';
  svg.append(cursor);
  const dica = d('div', 'dica-grafico');
  dica.hidden = true;
  area.append(svg, dica);
  let atual = null;
  const mostrar = (i) => {
    atual = i;
    cursor.style.display = i === null ? 'none' : '';
    dica.hidden = i === null;
    if (i === null) return;
    const p = pontos[i];
    cursor.setAttribute('x1', x(i));
    cursor.setAttribute('x2', x(i));
    dica.replaceChildren(d('b', '', `Rolo ${p.rolo}, ${p.equipamento.nome}`), ...p.erros.map((v, n) => {
      const linha = d('div', fora(v) ? 'fora' : '');
      const nome = d('span', 'nome-sensor', linhas[n].nomeNoRolo?.(p) ?? linhas[n].nome);
      nome.style.setProperty('--cor', linhas[n].cor);
      linha.append(nome, d('span', 'valor', simulado && v !== null ? `${comSinal(p.antes[n]).replace(' mm', '')} → ${comSinal(v)}` : comSinal(v)));
      return linha;
    }));
    const esquerda = x(i) > L / 2 ? x(i) - dica.offsetWidth - 14 : x(i) + 14;
    dica.style.left = `${esquerda}px`;
    dica.style.top = `${m.t + 8}px`;
  };
  const rolo = (ev) => Math.min(pontos.length - 1, Math.max(0, Math.floor((ev.clientX - svg.getBoundingClientRect().left - m.e) / largura)));
  svg.addEventListener('mousemove', (ev) => mostrar(rolo(ev)));
  svg.addEventListener('mouseleave', () => mostrar(null));
  svg.addEventListener('blur', () => mostrar(null));
  svg.addEventListener('click', (ev) => aoAbrir(pontos[rolo(ev)].equipamento.id));
  svg.addEventListener('keydown', (ev) => {
    const lado = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (lado) {
      ev.preventDefault();
      mostrar(atual === null ? 0 : Math.min(pontos.length - 1, Math.max(0, atual + lado)));
    } else if (ev.key === 'Enter' && atual !== null) aoAbrir(pontos[atual].equipamento.id);
  });
}
