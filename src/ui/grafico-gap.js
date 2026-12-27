'use strict';
// Erro de gap (mm) dos 6 sensores ao longo dos rolos, no mesmo formato do gráfico do software do SCM.
// Os sensores 1 e 6, que definem os cilindros, têm o traço mais grosso.
const CORES_SENSOR = ['#3987e5', '#199e70', '#c98500', '#d55181', '#9085e9', '#d95926'];

function desenharGraficoGap(cartao, equipamentos, tolerancia, aoAbrir) {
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
  const comSinal = (v) => (v === null ? 'sem leitura' : `${v > 0 ? '+' : ''}${num(v, 2)} mm`);

  const pontos = equipamentos.flatMap((e) => e.errosGap.map((p) => ({ ...p, equipamento: e })));
  const lidos = pontos.flatMap((p) => p.sensores).filter((v) => v !== null);
  // Escala simétrica, com folga, em passos de 0,5 mm (ou 1 mm, se a medição tiver erros grandes).
  const maior = Math.max(tolerancia, 1, ...lidos.map(Math.abs));
  const passo = maior > 3 ? Math.ceil(maior / 5) : 0.5;
  const topo = Math.ceil((maior * 1.03) / passo) * passo;

  const titulo = d('h2', '', 'Erro de gap por rolo, 6 sensores');
  const area = d('div', 'area-grafico');
  const legenda = d('div', 'legenda-sensores');
  cartao.replaceChildren(titulo, legenda, area);
  const L = Math.max(600, area.clientWidth);
  const A = 380;
  const m = { e: 58, d: 48, t: 26, b: 46 };
  const largura = (L - m.e - m.d) / pontos.length;
  const x = (i) => m.e + (i + 0.5) * largura;
  const y = (v) => m.t + ((topo - v) / (2 * topo)) * (A - m.t - m.b);
  const svg = s('svg', {
    viewBox: `0 0 ${L} ${A}`, width: L, height: A, tabindex: 0, role: 'img',
    'aria-label': 'Erro de gap dos 6 sensores em cada rolo. Use as setas para percorrer os rolos e Enter para abrir o equipamento.',
  });

  // Faixas do Bender e dos segmentos
  let inicio = 0;
  equipamentos.forEach((e, k) => {
    const n = e.errosGap.length;
    if (k % 2 === 0) svg.append(s('rect', { class: 'faixa', x: m.e + inicio * largura, y: m.t, width: n * largura, height: A - m.t - m.b }));
    svg.append(s('text', { class: 'faixa-nome', x: m.e + (inicio + n / 2) * largura, y: m.t - 9 }, k ? `S${k}` : 'Bender'));
    inicio += n;
  });

  // Grade e escala
  for (let k = -Math.round(topo / passo); k <= Math.round(topo / passo); k++) {
    const v = k * passo;
    svg.append(
      s('line', { class: k ? 'grade' : 'zero', x1: m.e, x2: L - m.d, y1: y(v), y2: y(v) }),
      s('text', { class: 'escala', x: m.e - 8, y: y(v) + 4 }, `${v > 0 ? '+' : ''}${num(v, Number.isInteger(passo) ? 0 : 1)}`));
  }
  const meio = (m.t + A - m.b) / 2;
  svg.append(
    s('text', { class: 'eixo', transform: `translate(14 ${meio}) rotate(-90)` }, 'Erro de gap (mm)'),
    s('text', { class: 'eixo', x: (m.e + L - m.d) / 2, y: A - 5 }, 'Número do rolo'));
  const salto = largura >= 9 ? 1 : 2;
  pontos.forEach((p, i) => {
    if (i % salto === 0) svg.append(s('text', { class: 'rolo', transform: `translate(${x(i) + 3.5} ${A - m.b + 6}) rotate(-90)` }, p.rolo));
  });

  // Área entre o menor e o maior sensor; rolo sem nenhuma leitura interrompe a área.
  const extremos = pontos.map((p) => p.sensores.filter((v) => v !== null)).map((v) => (v.length ? [Math.min(...v), Math.max(...v)] : null));
  for (let i = 0; i < extremos.length; i++) {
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

  for (const v of [tolerancia, -tolerancia]) {
    svg.append(
      s('line', { class: 'limite', x1: m.e, x2: L - m.d, y1: y(v), y2: y(v) }),
      s('text', { class: 'limite-valor', x: L - m.d + 6, y: y(v) + 4 }, `${v > 0 ? '+' : ''}${num(v, 2).replace(/0$/, '')}`));
  }

  // Uma linha por sensor. Sem leitura, a linha é interrompida.
  const grupos = CORES_SENSOR.map((cor, n) => {
    const g = s('g', { class: n === 0 || n === 5 ? 'sensor principal' : 'sensor' });
    g.style.setProperty('--cor', cor);
    let caminho = '';
    let ligado = false;
    pontos.forEach((p, i) => {
      const v = p.sensores[n];
      if (v !== null) {
        caminho += `${ligado ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
        g.append(s('circle', { cx: x(i), cy: y(v), r: n === 0 || n === 5 ? 2.4 : 1.8 }));
      }
      ligado = v !== null;
    });
    g.prepend(s('path', { d: caminho }));
    return g;
  });
  svg.append(...[1, 2, 3, 4, 0, 5].map((n) => grupos[n]));

  // Legenda: passar o ponteiro ou o foco em um sensor destaca a linha dele.
  CORES_SENSOR.forEach((cor, n) => {
    const b = d('button', '', `Sensor ${n + 1}${n === 0 ? ' (cilindros 2 e 4, direito)' : n === 5 ? ' (cilindros 1 e 3, esquerdo)' : ''}`);
    b.style.setProperty('--cor', cor);
    const destacar = (sim) => grupos.forEach((g, k) => g.classList.toggle('apagado', sim && k !== n));
    b.addEventListener('mouseenter', () => destacar(true));
    b.addEventListener('mouseleave', () => destacar(false));
    b.addEventListener('focus', () => destacar(true));
    b.addEventListener('blur', () => destacar(false));
    legenda.append(b);
  });
  legenda.append(d('span', 'marca-limite', `Tolerância de ±${num(tolerancia, 2).replace(/0$/, '')} mm`));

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
    dica.replaceChildren(d('b', '', `Rolo ${p.rolo}, ${p.equipamento.nome}`), ...p.sensores.map((v, n) => {
      const linha = d('div', v !== null && Math.abs(v) > tolerancia + 1e-9 ? 'fora' : '');
      const nome = d('span', 'nome-sensor', `Sensor ${n + 1}`);
      nome.style.setProperty('--cor', CORES_SENSOR[n]);
      linha.append(nome, d('span', 'valor', comSinal(v)));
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
