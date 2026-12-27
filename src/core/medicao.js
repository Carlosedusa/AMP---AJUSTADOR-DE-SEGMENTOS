'use strict';

// Lê o CSV exportado pelo software do Roll Gap Checker (Sarclad SCM).
// As seções são localizadas pelo título, e não pelo número da linha, para que
// uma linha a mais no cabeçalho não desloque a leitura.

const SECOES = {
  gap: { titulo: /^GAP \(mm/i, colunas: 6, nome: 'GAP (mm)' },
  erroGap: { titulo: /^GAP ERROR/i, colunas: 6, nome: 'GAP ERROR (mm)' },
  passoEsquerdo: { titulo: /^LEFT STEP ERRORS/i, colunas: 1, nome: 'LEFT STEP ERRORS (mm)' },
  passoDireito: { titulo: /^RIGHT STEP ERRORS/i, colunas: 1, nome: 'RIGHT STEP ERRORS (mm)' },
  rotacaoExterna: { titulo: /^OUTER ROLL ROTATION/i, colunas: 3, nome: 'OUTER ROLL ROTATION RESULTS (%)' },
  rotacaoInterna: { titulo: /^INNER ROLL ROTATION/i, colunas: 3, nome: 'INNER ROLL ROTATION RESULTS (%)' },
};

const CABECALHO = {
  contrato: 'Contract',
  cliente: 'Customer',
  veio: 'Strand',
  espessura: 'Thickness',
  numero: 'Run Number',
  realizada: 'Run Performed',
  comentarios: 'Run Comments',
};

class ErroDeMedicao extends Error {}

function numero(texto, decimalVirgula) {
  const t = (texto ?? '').trim();
  const n = decimalVirgula ? t.replace(',', '.') : t;
  // NO_LOG, X e células vazias significam "sem leitura".
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(n) ? Number(n) : null;
}

function lerMedicao(texto) {
  const linhas = texto.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  // O Excel em português regrava o CSV com ";" e vírgula decimal.
  const excelPt = linhas.some((l) => /^"?ROLLS"?;/i.test(l));
  const separador = excelPt ? ';' : ',';
  const celulas = linhas.map((l) => l.split(separador).map((c) => c.trim().replace(/^"|"$/g, '')));

  const cabecalho = {};
  for (const [chave, rotulo] of Object.entries(CABECALHO)) {
    const linha = celulas.slice(0, 30).find((c) => c[0] === rotulo);
    cabecalho[chave] = linha ? linha.slice(1).join(separador).trim() : '';
  }

  const secoes = {};
  const ausentes = [];
  for (const [chave, { titulo, colunas, nome }] of Object.entries(SECOES)) {
    const inicio = celulas.findIndex((c) => titulo.test(c[0]));
    const rolos = new Map();
    if (inicio >= 0) {
      for (let i = inicio + 1; i < celulas.length; i++) {
        const [primeira, ...valores] = celulas[i];
        if (/^ROLLS$/i.test(primeira)) continue;
        if (!/^\d+$/.test(primeira)) break;
        rolos.set(
          Number(primeira),
          Array.from({ length: colunas }, (_, c) => numero(valores[c], excelPt)),
        );
      }
    }
    if (rolos.size === 0) ausentes.push(nome);
    secoes[chave] = rolos;
  }

  if (ausentes.length === Object.keys(SECOES).length) {
    throw new ErroDeMedicao(
      'Este arquivo não é uma medição do Roll Gap Checker. Carregue a planilha CSV exportada pelo software do SCM.',
    );
  }
  if (ausentes.length > 0) {
    throw new ErroDeMedicao(
      `A medição está incompleta. Faltam no arquivo: ${ausentes.join(', ')}. Exporte o CSV novamente com todos os resultados.`,
    );
  }
  return { cabecalho, ...secoes };
}

module.exports = { lerMedicao, ErroDeMedicao };
