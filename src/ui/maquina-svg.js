'use strict';

// Perfil esquemático do veio (sem escala): Bender na vertical, segmentos curvos e
// segmentos horizontais. Ângulos aproximados de entrada e saída de cada equipamento.
const ANGULOS = [
  [90, 84], [84, 71], [71, 59], [59, 47], [47, 35], [35, 23.5], [23.5, 11.5], [11.5, 1],
  ...Array(9).fill([0, 0]),
];
const NS = 'http://www.w3.org/2000/svg';

function el(nome, atributos, ...filhos) {
  const e = document.createElementNS(NS, nome);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  e.append(...filhos);
  return e;
}

// Pontos ao longo do equipamento, deslocados "d" para o lado externo do raio.
function tracado(pontos, d) {
  return pontos
    .map(({ x, y, a }, i) => {
      const px = x - Math.sin(a) * d;
      const py = y + Math.cos(a) * d;
      return `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`;
    })
    .join('');
}

const PERFIL = (() => {
  let x = 46;
  let y = 14;
  return ANGULOS.map(([a0, a1], i) => {
    const comprimento = i === 0 ? 74 : i < 8 ? 58 : 91;
    const n = 12;
    const pontos = [];
    for (let k = 0; k <= n; k++) {
      const a = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180;
      pontos.push({ x, y, a });
      if (k < n) {
        x += (Math.cos(a) * comprimento) / n;
        y += (Math.sin(a) * comprimento) / n;
      }
    }
    return pontos;
  });
})();

function desenharMaquina(svg, equipamentos, selecionado, aoSelecionar) {
  const fim = PERFIL.at(-1).at(-1).x;
  svg.replaceChildren(
    el('defs', {},
      el('linearGradient', { id: 'veio', gradientUnits: 'userSpaceOnUse', x1: 46, y1: 14, x2: fim, y2: 14 },
        el('stop', { offset: '0', 'stop-color': '#ffc247' }),
        el('stop', { offset: '.3', 'stop-color': '#f0762b' }),
        el('stop', { offset: '1', 'stop-color': '#a8321c' }))),
    el('path', { d: PERFIL.map((p) => tracado(p, 0)).join('').replace(/(?!^)M/g, 'L'), class: 'veio' }),
  );
  PERFIL.forEach((pontos, i) => {
    const eq = equipamentos[i];
    // O recorte nas pontas deixa visível a divisão entre equipamentos.
    const miolo = pontos.slice(1, -1);
    const meio = pontos[6];
    const lx = meio.x - Math.sin(meio.a) * 33;
    const ly = meio.y + Math.cos(meio.a) * 33;
    const g = el('g', {
      class: `eq ${eq.situacao}${i === selecionado ? ' selecionado' : ''}`,
      role: 'button',
      tabindex: '0',
      'data-id': i,
      'aria-label': `${eq.nome}: ${eq.descricao}`,
      'aria-pressed': String(i === selecionado),
    },
    el('title', {}, `${eq.nome}: ${eq.descricao}`),
    el('path', { d: tracado(pontos, 8), class: 'alvo' }),
    el('path', { d: tracado(miolo, -13), class: 'quadro' }),
    el('path', { d: tracado(miolo, 13), class: 'quadro' }),
    el('circle', { cx: lx, cy: ly, r: 12, class: 'marca' }),
    el('text', { x: lx, y: ly + 5, class: 'numero' }, i === 0 ? 'B' : String(i)));
    g.addEventListener('click', () => aoSelecionar(i));
    g.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        aoSelecionar(i);
      }
    });
    svg.append(g);
  });
}
