'use strict';

/* global desenharGraficoGap, desenharGraficoPasso, desenharGraficoTravamento, desenharMaquina, Maquina3D, ajustador */

const $ = (id) => document.getElementById(id);
const POSICAO = { entrada: 'entrada', saida: 'saída' };
const LADO = { esquerdo: 'Lado esquerdo', direito: 'Lado direito' };

const estado = { dados: null, aba: 'gap', equipamento: null, pos: false }; // equipamento: null = painel; pos: simulação do pós-ajuste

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

const classeGap = (c) => (c.motivo ? 'fora' : c.erro === null ? 'sem-leitura' : 'ok');
const erroGap = (c) => (c.erro === null ? semLeitura : `${desvio(c.erro, 2)} mm`);
const LEGENDA_GAP = 'Em vermelho, o erro de gap medido nos cilindros a corrigir: positivo é gap acima do nominal, negativo é abaixo.';
// Nos rolos com acréscimo de campo, o valor a ajustar não é o erro medido: os dois são mostrados.
const comAcrescimo = (c) => Boolean(c.motivo && c.acrescimo);
const contaDoAcrescimo = (c) => `erro ${desvio(c.erro, 2)}, acréscimo ${desvio(c.acrescimo, 2)}`;
const LADOS = 'Lados esquerdo e direito de quem olha no sentido de lingotamento.';
// Na simulação do pós-ajuste (c.antes definido) interessa o valor que sobra, e não só o "✓ OK".
const textoGap = (c) => (classeGap(c) === 'ok' && c.antes === undefined ? '✓ OK' : comAcrescimo(c) ? `${desvio(c.campo, 2)} mm` : erroGap(c));
const NOTA_SIMULACAO = 'Valores simulados, não medidos. A estrutura do segmento é considerada rígida: entre os cilindros de entrada e saída, a correção varia em linha reta.';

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
    lista: listaTravamento,
  },
};

function motivoTexto(c, limites) {
  if (c.motivo === 'tolerancia') return `Fora de ±${fmt(limites.toleranciaGap, 2)} mm`;
  if (c.motivo === 'diferenca') return `Mais de ${fmt(limites.diferencaMaxima, 2)} mm de diferença do cilindro ${c.comparado.cilindro}${c.comparado.corrigido ? ' já corrigido' : ''}`;
  return c.erro === null ? 'Verificar em campo' : `Dentro da tolerância, erro de ${desvio(c.erro)} mm`;
}

// Equipamentos como estão na medição ou, na simulação, depois dos ajustes de gap.
const emTela = () => (!estado.pos || !estado.dados?.equipamentos ? estado.dados?.equipamentos : estado.dados.equipamentos.map((e) => ({
  ...e,
  ...e.posAjuste,
  situacao: { ...e.situacao, gap: e.situacao.gap === 'fora' ? (e.gap.cilindros.some((c) => c.erro === null) ? 'sem-leitura' : 'ok') : e.situacao.gap },
})));

const correcao = (c) => (c.ajuste ? `Antes ${desvio(c.antes, 2)} mm, correção de ${desvio(c.ajuste, 2)} mm` : c.ajuste === null ? 'Verificar em campo' : 'Sem ajuste');

const notaAlinhamento = (p, limites) => (p.erro === null ? 'Valor ausente na medição' : p.fora ? `Fora de ±${fmt(limites.toleranciaAlinhamento, 2)} mm` : 'Dentro da tolerância');

// ---------- tela do equipamento ----------
const quadro = (classe, rotulo, valor, ...notas) =>
  h('div', { class: `quadro ${classe}` }, h('small', {}, rotulo), h('b', {}, valor), notas.filter((n) => n !== null).map((n) => h('small', {}, n)));

function cartaoGap(e, limites) {
  const dif = (d) => `${d.cilindros.join(' e ')}: ${d.antes === null ? 'não calculada' : `${fmt(d.antes, 3)} mm`}`;
  const [ee, dd, en, sa, d1, d2] = e.gap.diferencas.map(dif);
  return h('section', { class: 'cartao' },
    h('h2', {}, estado.pos ? 'Gap depois do ajuste (simulado)' : 'Gap'),
    h('div', { class: 'quadros' }, e.gap.cilindros.map((c) =>
      quadro(classeGap(c), `Cilindro ${c.cilindro}, ${POSICAO[c.posicao]}, lado ${c.lado}, rolo ${c.rolo}`, textoGap(c), comAcrescimo(c) ? `Para o campo: ${contaDoAcrescimo(c)}` : null, estado.pos ? correcao(c) : motivoTexto(c, limites),
        c.erro === null ? `Sensor ${c.sensor}` : `Sensor ${c.sensor}: ${estado.pos ? 'previsto' : 'medido'} ${fmt(c.medido, 2)}, nominal ${fmt(c.medido - c.erro, 2)}`))),
    h('p', { class: 'nota' }, `Diferença ${estado.pos ? 'prevista' : 'medida'} entre cilindros (limite de ${fmt(limites.diferencaMaxima, 2)} mm). Entrada com saída: ${ee}; ${dd}. Esquerdo com direito: ${en}; ${sa}. Diagonais: ${d1}; ${d2}.`),
    estado.pos ? h('p', { class: 'nota' }, NOTA_SIMULACAO) : null);
}

function cartaoAlinhamento(e, limites) {
  return h('section', { class: 'cartao' },
    h('h2', {}, 'Alinhamento'),
    h('div', { class: 'quadros' }, e.alinhamento.map((p) =>
      quadro(p.fora ? 'fora' : p.erro === null ? 'sem-leitura' : 'ok', `${p.posicao === 'entrada' ? 'Entrada' : 'Saída'}, lado ${p.lado}, rolo ${p.rolo}`,
        p.erro === null ? semLeitura : `${desvio(p.erro)} mm`, notaAlinhamento(p, limites)))),
    // O erro de passo depende dos dois rolos vizinhos, e as pontas da máquina só têm um.
    e.alinhamento.some((p) => p.erro === null)
      ? h('p', { class: 'nota' }, 'O erro de passo compara o rolo com os dois vizinhos. O primeiro e o último rolo da máquina não têm esse valor na medição.')
      : null);
}

function cartaoTravamento(e, limites) {
  const rolos = [];
  for (let r = e.entrada; r <= e.saida; r++) rolos.push(r);
  const linha = (posicao, nome) =>
    h('tr', {}, h('th', { scope: 'row' }, nome),
      rolos.map((r) => {
        const x = e.travamento.find((t) => t.rolo === r && t.posicao === posicao);
        return h('td', { class: x.verificar ? 'fora' : '' }, pct(x.maximo));
      }));
  const verificar = e.travamento.filter((r) => r.verificar);
  return h('section', { class: 'cartao' },
    h('h2', {}, 'Travamento de rolo'),
    h('table', { class: 'rolos' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Rolo'), rolos.map((r) => h('th', { scope: 'col' }, String(r))))),
      h('tbody', {}, linha('superior', 'Superior'), linha('inferior', 'Inferior'))),
    h('p', { class: verificar.length ? 'nota fora' : 'nota' },
      verificar.length
        ? `Verificar em campo: ${verificar.map((r) => `rolo ${r.rolo} ${r.posicao}`).join(', ')}.`
        : `Nenhum rolo acima de ${fmt(limites.limiteTravamento, 0)}%. 0% gira livre, 100% está travado.`));
}

// ---------- listas ----------
function linhaDaLista(e, celulas, comLink) {
  const nome = comLink ? h('button', { class: 'nome', onclick: () => abrirEquipamento(e.id) }, e.nome) : e.nome;
  return h('tr', {}, h('th', { scope: 'row' }, nome), celulas);
}

const COLUNAS_GAP = ['Equipamento', 'Cilindro 1 (entrada, esquerdo)', 'Cilindro 2 (entrada, direito)', 'Cilindro 3 (saída, esquerdo)', 'Cilindro 4 (saída, direito)'];

// Só entram na tabela os equipamentos a ajustar. Posições sem leitura não geram ajuste,
// por isso são citadas à parte para não passarem despercebidas.
function listaGap(eqs, limites, comLink) {
  const ajustar = eqs.filter((e) => e.situacao.gap === 'fora');
  const semValor = eqs.flatMap((e) =>
    e.gap.cilindros.filter((c) => c.erro === null).map((c) => `${e.nome}, cilindro ${c.cilindro}`));
  const acrescidos = ajustar.flatMap((e) => e.gap.cilindros.filter(comAcrescimo));
  const rolos = [...new Map(acrescidos.map((c) => [c.rolo, Math.abs(c.acrescimo)]))];
  return h('div', {},
    ajustar.length
      ? [
          h('p', { class: 'legenda' }, `${LEGENDA_GAP} ${LADOS}`),
          rolos.length ? h('p', { class: 'legenda' }, `Valores com acréscimo para o campo, no mesmo sinal do erro: ${rolos.map(([rolo, v]) => `rolo ${rolo}, ${fmt(v, 2)} mm`).join('; ')}.`) : null,
          tabela(
            COLUNAS_GAP,
            ajustar.map((e) => linhaDaLista(e, e.gap.cilindros.map((c) =>
              h('td', { class: classeGap(c) }, h('b', {}, textoGap(c)), comAcrescimo(c) ? h('small', {}, `erro ${desvio(c.erro, 2)}`) : null)), comLink))),
        ]
      : h('p', { class: 'legenda' }, 'Nenhum equipamento precisa de ajuste de gap.'),
    semValor.length ? h('p', { class: 'legenda' }, `Sem leitura, verificar em campo: ${semValor.join('; ')}.`) : null);
}

// Resultado previsto: valor que sobra em cada cilindro e rolos que continuam fora da tolerância.
function listaPosAjuste(eqs, limites) {
  const ajustados = eqs.filter((e) => e.gap.cilindros.some((c) => c.ajuste));
  const foraDe = (v) => v !== null && Math.abs(v) > limites.toleranciaGap + 1e-9;
  const rolos = eqs.flatMap((e) => e.errosGap.map((p) => ({ e, ...p })));
  const antes = rolos.filter((p) => p.leituras.some((l) => foraDe(l.antes)));
  const depois = rolos.filter((p) => p.leituras.some((l) => foraDe(l.erro)));
  const porEquipamento = eqs.map((e) => [e, depois.filter((p) => p.e === e)]).filter(([, r]) => r.length);
  return h('div', {},
    h('p', { class: 'destaque' }, `Rolos fora de ±${fmt(limites.toleranciaGap, 2)} mm na linha dos cilindros: ${antes.length} na medição, ${depois.length} depois do ajuste.`),
    porEquipamento.length
      ? h('p', { class: 'legenda' }, `Continuam fora: ${porEquipamento.map(([e, r]) => `${e.nome} (${r.length === 1 ? 'rolo' : 'rolos'} ${r.map((p) => p.rolo).join(', ')})`).join('; ')}. O ajuste dos cilindros não corrige sozinho esses rolos.`)
      : null,
    h('p', { class: 'legenda' }, `${NOTA_SIMULACAO} ${LADOS}`),
    ajustados.length
      ? tabela(COLUNAS_GAP, ajustados.map((e) => linhaDaLista(e, e.gap.cilindros.map((c) =>
          h('td', { class: classeGap(c) }, h('b', {}, erroGap(c)), h('small', {}, c.ajuste ? `era ${desvio(c.antes, 2)}` : 'sem ajuste'))), true)))
      : h('p', { class: 'legenda' }, 'Nenhum equipamento precisa de ajuste de gap.'));
}

function listaAlinhamento(eqs, limites, comLink) {
  return h('div', {}, h('p', { class: 'legenda' }, `${comLink ? 'A tabela mostra só os rolos de entrada e saída de cada equipamento; os gráficos mostram todos. ' : ''}${LADOS}`), tabela(
    ['Equipamento', 'Entrada, lado esquerdo', 'Entrada, lado direito', 'Saída, lado esquerdo', 'Saída, lado direito'],
    eqs.map((e) => linhaDaLista(e, e.alinhamento.map((p) =>
      h('td', { class: p.fora ? 'fora' : p.erro === null ? 'sem-leitura' : 'ok' },
        h('b', {}, p.fora ? `${desvio(p.erro)} mm` : p.erro === null ? semLeitura : '✓ OK'))), comLink))));
}

// Na tela, o gráfico substitui a tabela; os rolos a verificar são citados acima dele.
function rolosAVerificar(eqs) {
  const citar = (filtro, texto) => eqs.flatMap((e) => e.travamento.filter(filtro).map((r) => `rolo ${r.rolo} ${r.posicao} (${texto(r, e)})`)).join('; ');
  const verificar = citar((r) => r.verificar, (r, e) => `${e.nome}, ${pct(r.maximo)}`);
  const semValor = citar((r) => r.maximo === null, (r, e) => e.nome);
  return h('div', {},
    verificar ? h('p', { class: 'destaque' }, `Verificar em campo: ${verificar}.`) : null,
    semValor ? h('p', { class: 'legenda' }, `Sem leitura: ${semValor}.`) : null);
}

// Tabela do relatório PDF.
function listaTravamento(eqs, limites, comLink) {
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
      ], comLink);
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

const LV = { fora: 'fora', ok: 'ok', 'sem-leitura': 'vazio' };

// Dados do desenho 3D, com as dicas que aparecem sob o ponteiro.
function dadosDaMaquina() {
  const eqs = emTela();
  if (!eqs) {
    return Array.from({ length: 17 }, (_, i) => ({ lv: 'vazio', tip: i ? `Segmento ${i}` : 'Bender', rolls: Array.from({ length: i ? 7 : 16 }, () => ({ tip: '' })) }));
  }
  const v = VERIFICACOES[estado.aba];
  return eqs.map((e) => ({
    lv: LV[e.situacao[estado.aba]],
    tip: `${e.nome}, rolos ${e.entrada} a ${e.saida}\n${v.nome}: ${v.descrever(e)}`,
    cilindros: e.gap.cilindros.map((c) => ({ lv: LV[classeGap(c)], nome: `CIL. ${c.cilindro} ${c.lado.toUpperCase()}`, texto: textoGap(c), tip: `Cilindro ${c.cilindro}, ${POSICAO[c.posicao]}, lado ${c.lado}\n${estado.pos ? correcao(c) : motivoTexto(c, estado.dados.limites)}` })),
    rolls: Array.from({ length: e.saida - e.entrada + 1 }, (_, k) => {
      const r = e.entrada + k;
      const t = (posicao) => pct(e.travamento.find((x) => x.rolo === r && x.posicao === posicao).maximo);
      return { tip: `Rolo ${r}\nTravamento: superior ${t('superior')}, inferior ${t('inferior')}` };
    }),
  }));
}

function botoesDaVista(vistas) {
  const animar = h('button', { class: 'btn', onclick: () => { Maquina3D.animar(!Maquina3D.animando()); rotular(); } });
  const rotular = () => { animar.textContent = Maquina3D.animando() ? 'Pausar' : 'Animar'; };
  rotular();
  return {
    rotular,
    barra: h('div', { class: 'vistas' },
      Object.entries(vistas).map(([chave, nome]) => h('button', { class: 'btn', onclick: () => Maquina3D.vista(chave) }, nome)),
      animar, h('span', { class: 'nota' }, 'Arraste o desenho para girar.')),
  };
}

const tela3D = () => h('canvas', { id: 'maq', role: 'img', 'aria-label': 'Máquina de lingotamento em 3D. Os mesmos valores estão nos quadros e na tabela.' });

// Faixa desenhada no gráfico, em mm. É só representação: o cálculo usa os limites do programa.
const FAIXA_DO_GRAFICO = 0.5;

function graficos() {
  const cartao = $('grafico-gap');
  if (cartao) desenharGraficoGap(cartao, emTela(), FAIXA_DO_GRAFICO, abrirEquipamento);
  const travamento = $('grafico-travamento');
  if (travamento) desenharGraficoTravamento(travamento, estado.dados.equipamentos, estado.dados.limites.limiteTravamento, abrirEquipamento);
  for (const lado of ['esquerdo', 'direito']) {
    const passo = $(`grafico-passo-${lado}`);
    if (passo) desenharGraficoPasso(passo, estado.dados.equipamentos, lado, estado.dados.limites.toleranciaAlinhamento, abrirEquipamento);
  }
}
window.addEventListener('resize', graficos);

function painel() {
  const { dados, aba } = estado;
  const eqs = emTela();
  const simulado = estado.pos && aba === 'gap';
  const legenda = eqs && h('div', { class: 'legenda-maq' },
    h('span', { class: 'fora' }, { gap: 'Ajustar', alinhamento: 'Fora da tolerância', travamento: 'Verificar em campo' }[aba]),
    h('span', { class: 'ok' }, 'Normal'),
    eqs.some((e) => e.situacao[aba] === 'sem-leitura') ? h('span', { class: 'vazio' }, 'Com posição sem leitura') : null);
  const comeco = eqs ? null : h('div', { class: 'comeco' },
    h('h2', {}, 'Nenhuma planilha carregada'),
    h('p', {}, 'Escolha a planilha CSV exportada pelo software do Roll Gap Checker ou arraste-a para esta janela.'),
    h('button', { class: 'btn primario', onclick: abrir }, 'Carregar planilha'));
  const com3D = Maquina3D.disponivel();
  const botoes = com3D ? botoesDaVista({ inicial: 'Vista 3D', lateral: 'Lateral' }) : null;
  const svg = com3D ? null : document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  $('tela').replaceChildren(
    h('section', { class: 'cartao maquina' }, botoes?.barra ?? null, simulado ? h('p', { class: 'simulado' }, 'Simulação do pós-ajuste') : null, legenda ?? null, comeco, com3D ? tela3D() : svg),
    ...(eqs && aba === 'gap' ? [h('section', { class: 'cartao', id: 'grafico-gap' })] : []),
    ...(eqs && aba === 'alinhamento' ? ['esquerdo', 'direito'].map((lado) => h('section', { class: 'cartao', id: `grafico-passo-${lado}` })) : []),
    ...(eqs ? [h('section', { class: 'cartao', id: 'lista' },
      h('h2', {}, simulado ? 'Gap depois do ajuste (simulado)' : `${VERIFICACOES[aba].nome}: ${VERIFICACOES[aba].resumo(eqs)}`),
      aba === 'travamento' ? rolosAVerificar(eqs) : simulado ? listaPosAjuste(eqs, dados.limites) : VERIFICACOES[aba].lista(eqs, dados.limites, true))] : []),
    ...(eqs && aba === 'travamento' ? [h('section', { class: 'cartao', id: 'grafico-travamento' })] : []),
  );
  graficos();
  if (com3D) return Maquina3D.mostrar(dadosDaMaquina(), { aoAbrir: (id) => eqs && abrirEquipamento(id), aoPausar: botoes.rotular });
  svg.setAttribute('viewBox', '0 0 1200 400');
  return desenharMaquina(svg, dadosDaMaquina().map((d, i) => ({
    nome: i ? `Segmento ${i}` : 'Bender',
    situacao: eqs ? eqs[i].situacao[aba] : 'vazio',
    descricao: eqs ? VERIFICACOES[aba].descrever(eqs[i]) : 'sem medição',
  })), -1, (id) => eqs && abrirEquipamento(id));
}

function telaDoEquipamento() {
  const { limites } = estado.dados;
  const eqs = emTela();
  const e = eqs[estado.equipamento];
  const escolha = h('select', { 'aria-label': 'Equipamento', onchange: (ev) => abrirEquipamento(Number(ev.target.value)) },
    eqs.map((x) => h('option', { value: x.id }, x.nome)));
  escolha.value = e.id;
  const passo = (id, texto, nome) => {
    const b = h('button', { class: 'btn', 'aria-label': nome, onclick: () => abrirEquipamento(id) }, texto);
    b.disabled = !eqs[id];
    return b;
  };
  const com3D = Maquina3D.disponivel();
  const botoes = com3D ? botoesDaVista({ equip: 'Vista 3D', lateral: 'Lateral', frontal: 'Frontal', superior: 'Superior' }) : null;
  $('tela').replaceChildren(
    h('div', { class: 'navegacao' },
      h('button', { class: 'btn', onclick: () => abrirEquipamento(null) }, '‹ Voltar ao painel'),
      passo(e.id - 1, '‹', 'Equipamento anterior'), escolha, passo(e.id + 1, '›', 'Próximo equipamento'),
      h('span', { class: 'nota' }, `Rolos ${e.entrada} a ${e.saida}. ${LADOS}`)),
    cartaoGap(e, limites),
    ...(com3D ? [h('section', { class: 'cartao maquina' }, h('h2', {}, `Modelo 3D, ${e.nome}`), botoes.barra, tela3D())] : []),
    cartaoAlinhamento(e, limites),
    cartaoTravamento(e, limites),
  );
  if (com3D) Maquina3D.mostrar(dadosDaMaquina(), { unico: e.id, aoPausar: botoes.rotular });
}

function desenhar() {
  const { dados, aba, equipamento } = estado;
  const eqs = dados?.equipamentos;
  $('dica').style.display = 'none';
  $('btn-pdf').disabled = !eqs;
  // A simulação só muda o gap: o botão aparece na tela Gap e na tela do equipamento.
  $('btn-pos').hidden = !eqs || (equipamento === null && aba !== 'gap');
  $('btn-pos').setAttribute('aria-pressed', String(estado.pos));
  $('btn-pos').textContent = estado.pos ? 'Voltar à medição' : 'Simular pós-ajuste';
  $('medicao').textContent = eqs ? descricaoDaMedicao() : '';
  $('abas').hidden = !eqs;
  $('abas').replaceChildren(...Object.entries(VERIFICACOES).map(([chave, x]) =>
    h('button', { class: 'btn', 'aria-pressed': String(equipamento === null && chave === aba), onclick: () => { estado.aba = chave; abrirEquipamento(null); } }, x.nome)));
  if (equipamento === null) painel();
  else telaDoEquipamento();
}

function abrirEquipamento(id) {
  estado.equipamento = id;
  desenhar();
  window.scrollTo(0, 0);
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

async function abrir() {
  const r = await ajustador.abrir();
  if (r && !r.erro) { estado.equipamento = null; estado.pos = false; }
  receber(r);
}

// ---------- relatório ----------
function montarRelatorio() {
  const { equipamentos: eqs, limites, cabecalho } = estado.dados;
  const secao = (chave, regra) =>
    h('section', {}, h('h2', {}, `${VERIFICACOES[chave].nome}: ${VERIFICACOES[chave].resumo(eqs)}`),
      h('p', {}, regra), VERIFICACOES[chave].lista(eqs, limites, false));
  $('relatorio').replaceChildren(
    h('div', { class: 'topo' }, h('img', { src: 'logo.png', alt: 'ArcelorMittal' }), h('h1', {}, 'Ajuste de segmentos')),
    h('p', {}, descricaoDaMedicao(), cabecalho.comentarios ? `. Comentário: ${cabecalho.comentarios}` : ''),
    secao('gap', `Tolerância de ±${fmt(limites.toleranciaGap, 2)} mm e diferença máxima de ${fmt(limites.diferencaMaxima, 2)} mm entre os quatro cilindros do mesmo equipamento. Cilindros 1 e 3, lado esquerdo, usam o sensor 2; cilindros 2 e 4, lado direito, usam o sensor 5.`),
    secao('alinhamento', `Erro de passo em mm, com tolerância de ±${fmt(limites.toleranciaAlinhamento, 2)} mm.`),
    secao('travamento', `Verificar em campo os rolos acima de ${fmt(limites.limiteTravamento, 0)}%.`),
  );
}

$('btn-abrir').addEventListener('click', abrir);
$('btn-pos').addEventListener('click', () => {
  estado.pos = !estado.pos;
  desenhar();
});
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
  const r = await ajustador.abrirSolto(arquivo.path ?? arquivo);
  if (!r.erro) { estado.equipamento = null; estado.pos = false; }
  receber(r);
});

// ---------- limites ----------
const dlg = $('dlg-limites');
const form = dlg.querySelector('form');
const PADRAO = { toleranciaGap: 0.3, diferencaMaxima: 0.3, toleranciaAlinhamento: 0.5, limiteTravamento: 80 };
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
