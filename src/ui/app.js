'use strict';

/* global desenharMaquina, ajustador */

const $ = (id) => document.getElementById(id);
const POSICAO = { entrada: 'Entrada', saida: 'Saída' };
const LADO = { esquerdo: 'Lado esquerdo', direito: 'Lado direito' };

const estado = { dados: null, aba: 'gap', selecionado: 0 };

// ---------- formatação ----------
const fmt = (v, casas) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const semLeitura = 'Sem leitura';
function desvio(v, casas = 3) {
  if (v === null) return semLeitura;
  const n = fmt(Math.abs(v), casas);
  const zero = !/[1-9]/.test(n);
  return `${zero ? '' : v > 0 ? '+' : '−'}${n}`;
}
const pct = (v) => (v === null ? '–' : `${fmt(v, 0)}%`);

const erroGap = (c) => (c.erro === null ? semLeitura : `${desvio(c.erro, 2)} mm`);
const LEGENDA_GAP = 'Em vermelho, o erro de gap medido nos cilindros a corrigir: positivo é gap acima do nominal, negativo é abaixo.';
const classeGap = (c) => (c.motivo ? 'fora' : c.erro === null ? 'sem-leitura' : 'ok');

const contar = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// ---------- DOM ----------
function h(nome, atributos = {}, ...filhos) {
  const e = document.createElement(nome);
  for (const [k, v] of Object.entries(atributos)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  e.append(...filhos.flat(Infinity).filter((f) => f !== null));
  return e;
}

const tabela = (colunas, linhas) =>
  h('table', {},
    h('thead', {}, h('tr', {}, colunas.map((c) => h('th', { scope: 'col' }, c)))),
    h('tbody', {}, linhas));

// ---------- verificações ----------
const VERIFICACOES = {
  gap: {
    nome: 'Gap',
    resumo: (eqs) => {
      const n = eqs.filter((e) => e.situacao.gap === 'fora').length;
      return n ? contar(n, 'equipamento para ajustar', 'equipamentos para ajustar') : 'sem ajustes';
    },
    descrever: (e) => {
      const n = e.gap.cilindros.filter((c) => c.motivo).length;
      if (n) return `${contar(n, 'cilindro', 'cilindros')} para ajustar`;
      return e.situacao.gap === 'ok' ? 'sem ajuste' : 'com posição sem leitura';
    },
    detalhe: detalheGap,
    lista: listaGap,
  },
  alinhamento: {
    nome: 'Alinhamento',
    resumo: (eqs) => {
      const n = eqs.flatMap((e) => e.alinhamento).filter((p) => p.fora).length;
      return n ? contar(n, 'ponto fora', 'pontos fora') : 'dentro da tolerância';
    },
    descrever: (e) => {
      const n = e.alinhamento.filter((p) => p.fora).length;
      if (n) return contar(n, 'ponto fora da tolerância', 'pontos fora da tolerância');
      return e.situacao.alinhamento === 'ok' ? 'dentro da tolerância' : 'com posição sem leitura';
    },
    detalhe: detalheAlinhamento,
    lista: listaAlinhamento,
  },
  travamento: {
    nome: 'Travamento de rolo',
    resumo: (eqs) => {
      const n = eqs.flatMap((e) => e.travamento).filter((r) => r.verificar).length;
      return n ? contar(n, 'rolo para verificar', 'rolos para verificar') : 'nenhum rolo acima do limite';
    },
    descrever: (e) => {
      const n = e.travamento.filter((r) => r.verificar).length;
      if (n) return `${contar(n, 'rolo', 'rolos')} para verificar em campo`;
      return e.situacao.travamento === 'ok' ? 'nenhum rolo acima do limite' : 'com rolo sem leitura';
    },
    detalhe: detalheTravamento,
    lista: listaTravamento,
  },
};

const titulo = (e, complemento) =>
  h('h2', {}, e.nome, h('small', {}, `Rolos ${e.entrada} a ${e.saida}. ${complemento}`));

function motivoTexto(c, limites) {
  if (c.motivo === 'tolerancia') return `Erro fora de ±${fmt(limites.toleranciaGap, 1)} mm`;
  if (c.motivo === 'diferenca') return `Diferença acima de ${fmt(limites.diferencaEntradaSaida, 1)} mm`;
  return c.erro === null ? 'Verificar em campo' : 'Dentro da tolerância';
}

function detalheGap(e, limites) {
  const [s6, s1] = e.gap.diferencas;
  const celula = (c) =>
    h('div', { class: `ponto ${classeGap(c)}` },
      h('span', { class: 'local' }, `Cilindro ${c.cilindro}`),
      h('strong', {}, erroGap(c)),
      h('span', {}, motivoTexto(c, limites)),
      h('span', { class: 'leitura' },
        `Sensor ${c.sensor}: `,
        c.erro === null ? semLeitura.toLowerCase() : `gap medido ${fmt(c.medido, 2)}, nominal ${fmt(c.medido - c.erro, 2)}`));
  const dif = (d) =>
    h('div', { class: `ligacao${d.excedida ? ' excedida' : ''}` },
      d.antes === null
        ? 'Diferença entrada/saída não calculada'
        : `Diferença entrada/saída ${fmt(d.antes, 3)} mm${d.excedida ? `, após ajuste ${fmt(d.depois, 3)}` : ''}`);
  const [c1, c2, c3, c4] = e.gap.cilindros;
  return [
    titulo(e, VERIFICACOES.gap.descrever(e)[0].toUpperCase() + VERIFICACOES.gap.descrever(e).slice(1) + '.'),
    h('div', { class: 'quadrante' },
      h('span', { class: 'lado' }, `Entrada\nrolo ${e.entrada}`), celula(c1), celula(c2),
      h('span'), dif(s6), dif(s1),
      h('span', { class: 'lado' }, `Saída\nrolo ${e.saida}`), celula(c3), celula(c4)),
  ];
}

const sentido = (p) => (p.erro === null ? 'Valor ausente na medição' : !p.fora ? 'Dentro da tolerância' : p.erro > 0 ? 'Rolo baixo' : 'Rolo alto');

function detalheAlinhamento(e) {
  const celula = (p) =>
    h('div', { class: `ponto ${p.fora ? 'fora' : p.erro === null ? 'sem-leitura' : 'ok'}` },
      h('span', { class: 'local' }, LADO[p.lado]),
      h('strong', {}, p.erro === null ? semLeitura : `${desvio(p.erro)} mm`),
      h('span', {}, sentido(p)));
  const [ee, ed, se, sd] = e.alinhamento;
  // O erro de passo depende dos dois rolos vizinhos, e as pontas da máquina só têm um.
  const extremidade = e.alinhamento.some((p) => p.erro === null)
    ? h('p', { class: 'nota' }, 'O erro de passo compara o rolo com os dois vizinhos. O primeiro e o último rolo da máquina não têm esse valor na medição.')
    : null;
  return [
    titulo(e, 'Erro de passo em relação aos rolos vizinhos.'),
    h('div', { class: 'quadrante' },
      h('span', { class: 'lado' }, `Entrada\nrolo ${e.entrada}`), celula(ee), celula(ed),
      h('span', { class: 'lado' }, `Saída\nrolo ${e.saida}`), celula(se), celula(sd)),
    extremidade,
  ];
}

function detalheTravamento(e, limites) {
  const rolos = [];
  for (let r = e.entrada; r <= e.saida; r++) rolos.push(r);
  const linha = (posicao, nome) =>
    h('tr', {}, h('th', { scope: 'row' }, nome),
      rolos.map((r) => {
        const x = e.travamento.find((t) => t.rolo === r && t.posicao === posicao);
        return h('td', { class: x.verificar ? 'fora' : '' }, pct(x.maximo));
      }));
  const verificar = e.travamento.filter((r) => r.verificar);
  return [
    titulo(e, `Maior leitura dos 3 sensores. 0% gira livre, 100% está travado.`),
    h('table', { class: 'rolos' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Rolo'), rolos.map((r) => h('th', { scope: 'col' }, String(r))))),
      h('tbody', {}, linha('superior', 'Superior'), linha('inferior', 'Inferior'))),
    h('p', { class: verificar.length ? 'nota fora' : 'nota' },
      verificar.length
        ? `Verificar em campo: ${verificar.map((r) => `rolo ${r.rolo} ${r.posicao}`).join(', ')}.`
        : `Nenhum rolo acima de ${fmt(limites.limiteTravamento, 0)}%.`),
  ];
}

// ---------- listas ----------
function linhaDaLista(e, celulas, comSelecao) {
  const nome = comSelecao ? h('button', { class: 'nome', 'data-id': e.id, onclick: () => selecionar(e.id) }, e.nome) : e.nome;
  return h('tr', { class: comSelecao && e.id === estado.selecionado ? 'selecionado' : '' },
    h('th', { scope: 'row' }, nome), celulas);
}

// Só entram na tabela os equipamentos a ajustar. Posições sem leitura não geram ajuste,
// por isso são citadas à parte para não passarem despercebidas.
function listaGap(eqs, limites, comSelecao) {
  const ajustar = eqs.filter((e) => e.situacao.gap === 'fora');
  const semValor = eqs.flatMap((e) =>
    e.gap.cilindros.filter((c) => c.erro === null).map((c) => `${e.nome}, cilindro ${c.cilindro}`));
  return h('div', {},
    ajustar.length
      ? [
          h('p', { class: 'legenda' }, LEGENDA_GAP),
          tabela(
            ['Equipamento', 'Cilindro 1 (entrada)', 'Cilindro 2 (entrada)', 'Cilindro 3 (saída)', 'Cilindro 4 (saída)'],
            ajustar.map((e) => linhaDaLista(e, e.gap.cilindros.map((c) =>
              h('td', { class: classeGap(c) }, h('b', {}, classeGap(c) === 'ok' ? '✓ OK' : erroGap(c)))), comSelecao))),
        ]
      : h('p', { class: 'legenda' }, 'Nenhum equipamento precisa de ajuste de gap.'),
    semValor.length ? h('p', { class: 'legenda' }, `Sem leitura, verificar em campo: ${semValor.join('; ')}.`) : null);
}

function listaAlinhamento(eqs, limites, comSelecao) {
  return tabela(
    ['Equipamento', 'Entrada, lado esquerdo', 'Entrada, lado direito', 'Saída, lado esquerdo', 'Saída, lado direito'],
    eqs.map((e) => linhaDaLista(e, e.alinhamento.map((p) =>
      h('td', { class: p.fora ? 'fora' : p.erro === null ? 'sem-leitura' : '' },
        h('b', {}, desvio(p.erro)), p.fora ? h('small', {}, sentido(p).toLowerCase()) : null)), comSelecao)));
}

function listaTravamento(eqs, limites, comSelecao) {
  const maior = (e, posicao) => {
    const lidos = e.travamento.filter((r) => r.posicao === posicao && r.maximo !== null);
    if (!lidos.length) return h('td', { class: 'sem-leitura' }, semLeitura);
    const m = lidos.reduce((a, b) => (b.maximo > a.maximo ? b : a));
    return h('td', { class: m.verificar ? 'fora' : '' }, h('b', {}, pct(m.maximo)), h('small', {}, m.maximo ? `rolo ${m.rolo}` : ''));
  };
  return tabela(
    ['Equipamento', 'Maior leitura, rolos superiores', 'Maior leitura, rolos inferiores', 'Verificar em campo'],
    eqs.map((e) => {
      const v = e.travamento.filter((r) => r.verificar);
      return linhaDaLista(e, [
        maior(e, 'superior'), maior(e, 'inferior'),
        h('td', { class: v.length ? 'fora' : '' }, v.length ? v.map((r) => `${r.rolo} ${r.posicao}`).join(', ') : 'Nenhum'),
      ], comSelecao);
    }));
}

// ---------- tela ----------
function descricaoDaMedicao() {
  const { arquivo, cabecalho: c } = estado.dados;
  const partes = [arquivo];
  if (c.realizada) partes.push(`medida em ${dataDaMedicao(c.realizada)}`);
  if (c.veio) partes.push(`veio ${c.veio}`);
  if (c.espessura) partes.push(`espessura ${c.espessura} mm`);
  return partes.join(', ');
}

function dataDaMedicao(texto) {
  const m = /^(\d{1,2}):(\d{2})(am|pm) (\d{1,2}) (\w+) (\d{4})$/i.exec(texto);
  const mes = m && ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[5].slice(0, 3).toLowerCase());
  if (!m || mes < 0) return texto;
  const hora = (Number(m[1]) % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0);
  const dd = (n) => String(n).padStart(2, '0');
  return `${dd(m[4])}/${dd(mes + 1)}/${m[6]} às ${dd(hora)}:${m[2]}`;
}

function desenhar() {
  const { dados, aba, selecionado } = estado;
  const eqs = dados?.equipamentos;
  const v = VERIFICACOES[aba];

  $('btn-pdf').disabled = !eqs;
  $('medicao').textContent = eqs ? descricaoDaMedicao() : 'Nenhuma medição aberta';
  $('abas').hidden = !eqs;
  $('abas').replaceChildren(...Object.entries(VERIFICACOES).map(([chave, x]) =>
    h('button', { role: 'tab', 'aria-selected': String(chave === aba), onclick: () => { estado.aba = chave; desenhar(); } },
      x.nome, eqs ? h('small', {}, x.resumo(eqs)) : null)));

  desenharMaquina(
    $('maquina'),
    eqs
      ? eqs.map((e) => ({ nome: e.nome, situacao: e.situacao[aba], descricao: v.descrever(e) }))
      : Array.from({ length: 17 }, (_, i) => ({ nome: i ? `Segmento ${i}` : 'Bender', situacao: 'vazio', descricao: 'sem medição' })),
    eqs ? selecionado : -1,
    eqs ? selecionar : () => {},
  );

  $('detalhe').replaceChildren(...(eqs
    ? v.detalhe(eqs[selecionado], dados.limites).filter(Boolean)
    : [
        h('h2', {}, 'Abra a medição do Roll Gap Checker'),
        h('p', {}, 'Escolha o arquivo CSV exportado pelo software do SCM ou arraste-o para esta janela. O programa mostra os ajustes de gap, o alinhamento e os rolos com travamento.'),
        h('button', { class: 'principal', onclick: abrir }, 'Abrir medição'),
      ]));
  $('lista').replaceChildren(...(eqs ? [v.lista(eqs, dados.limites, true)] : []));
}

function selecionar(id) {
  const naMaquina = document.activeElement?.closest?.('.eq');
  const naLista = document.activeElement?.classList.contains('nome');
  estado.selecionado = id;
  desenhar();
  // O redesenho recria os elementos; devolve o foco a quem usa o teclado.
  if (naMaquina) document.querySelector(`.eq[data-id="${id}"]`).focus();
  if (naLista) document.querySelector(`.nome[data-id="${id}"]`).focus();
}

function avisar(texto, erro = false) {
  $('aviso').hidden = !texto;
  $('aviso').textContent = texto;
  $('aviso').className = erro ? 'erro' : '';
}

function receber(r) {
  if (!r) return; // cancelado
  if (r.erro) return avisar(r.erro, true);
  avisar('');
  estado.dados = r;
  desenhar();
}

const primeiroParaAjustar = (r) => r.equipamentos.find((e) => e.situacao.gap === 'fora')?.id ?? 0;

async function abrir() {
  const r = await ajustador.abrir();
  if (r && !r.erro) estado.selecionado = primeiroParaAjustar(r);
  receber(r);
}

// ---------- relatório ----------
function montarRelatorio() {
  const { equipamentos: eqs, limites, cabecalho } = estado.dados;
  const secao = (chave, regra) =>
    h('section', {}, h('h2', {}, `${VERIFICACOES[chave].nome}: ${VERIFICACOES[chave].resumo(eqs)}`),
      h('p', {}, regra), VERIFICACOES[chave].lista(eqs, limites, false));
  $('relatorio').replaceChildren(
    h('h1', {}, 'Ajuste de segmentos'),
    h('p', {}, descricaoDaMedicao(), cabecalho.comentarios ? `. Comentário: ${cabecalho.comentarios}` : ''),
    secao('gap', `Tolerância de ±${fmt(limites.toleranciaGap, 2)} mm e diferença máxima de ${fmt(limites.diferencaEntradaSaida, 2)} mm entre entrada e saída. Cilindros 1 e 3 usam o sensor 6; cilindros 2 e 4 usam o sensor 1.`),
    secao('alinhamento', `Erro de passo em mm, com tolerância de ±${fmt(limites.toleranciaAlinhamento, 2)} mm. Valor positivo indica rolo baixo; negativo, rolo alto.`),
    secao('travamento', `Verificar em campo os rolos acima de ${fmt(limites.limiteTravamento, 0)}%.`),
  );
}

$('btn-abrir').addEventListener('click', abrir);
$('btn-pdf').addEventListener('click', async () => {
  montarRelatorio();
  const r = await ajustador.salvarPdf();
  if (r) avisar(r.erro ?? `Relatório salvo: ${r.salvo}`, Boolean(r.erro));
});

document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', async (e) => {
  e.preventDefault();
  const arquivo = e.dataTransfer.files[0];
  if (!arquivo) return;
  const r = await ajustador.abrirSolto(arquivo);
  if (!r.erro) estado.selecionado = primeiroParaAjustar(r);
  receber(r);
});

// ---------- limites ----------
const dlg = $('dlg-limites');
const form = dlg.querySelector('form');
const PADRAO = { toleranciaGap: 0.5, diferencaEntradaSaida: 0.4, toleranciaAlinhamento: 0.5, limiteTravamento: 80 };
const preencher = (limites) => {
  for (const [k, v] of Object.entries(limites)) form.elements[k].value = v.toLocaleString('pt-BR');
  $('erro-limites').textContent = '';
};

$('btn-limites').addEventListener('click', () => {
  preencher(estado.dados.limites);
  dlg.showModal();
});
$('limites-padrao').addEventListener('click', () => preencher(PADRAO));
$('limites-cancelar').addEventListener('click', () => dlg.close());
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const novos = {};
  for (const k of Object.keys(PADRAO)) {
    const v = Number(form.elements[k].value.trim().replace(',', '.'));
    const maximo = k === 'limiteTravamento' ? 100 : 10;
    if (!(v > 0 && v <= maximo)) {
      $('erro-limites').textContent = `Digite um número maior que 0 e até ${maximo}.`;
      form.elements[k].focus();
      return;
    }
    novos[k] = v;
  }
  receber(await ajustador.definirLimites(novos));
  dlg.close();
});

ajustador.estado().then(receber);
