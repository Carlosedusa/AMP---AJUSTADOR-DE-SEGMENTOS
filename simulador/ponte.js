'use strict';
// Faz no navegador o papel de src/main.js e src/preload.js: mesmas telas e mesmos cálculos, sem Electron.
// A planilha e os limites ficam só neste navegador (localStorage).
/* global Nucleo, VERSAO, estado, receber */
(() => {
  const guardar = (chave, valor) => { try { localStorage.setItem(chave, valor); } catch { /* sem armazenamento, vale só nesta visita */ } };
  const lembrar = (chave) => { try { return localStorage.getItem(chave); } catch { return null; } };
  const { lerMedicao, ErroDeMedicao } = Nucleo('./medicao');
  const { analisar } = Nucleo('./analise');
  const { normalizarLimites } = Nucleo('./limites');

  let limites = normalizarLimites(null);
  let atual = null;
  const resultado = () => (atual
    ? { limites, arquivo: atual.arquivo, cabecalho: atual.medicao.cabecalho, equipamentos: analisar(atual.medicao, limites) }
    : { limites });

  function carregar(arquivo, texto) {
    try {
      atual = { arquivo, medicao: lerMedicao(texto) };
    } catch (e) {
      if (e instanceof ErroDeMedicao) return { erro: e.message };
      throw e;
    }
    guardar('planilha', JSON.stringify({ arquivo, texto }));
    return resultado();
  }
  const lerArquivo = async (f) => carregar(f.name, new TextDecoder('windows-1252').decode(await f.arrayBuffer()));

  try {
    // Limites guardados até a versão 1.4.0 ('limites') trazem a diferença máxima antiga, que é descartada.
    limites = normalizarLimites(JSON.parse(lembrar('limites-1.5')) ?? { ...JSON.parse(lembrar('limites')), diferencaMaxima: undefined });
    const p = JSON.parse(lembrar('planilha'));
    if (p) carregar(p.arquivo, p.texto);
  } catch { /* dados de uma versão antiga: começa sem planilha */ }

  const previa = document.getElementById('previa-css');
  const mostrarPrevia = (sim) => { previa.disabled = !sim; document.body.classList.toggle('previa', sim); scrollTo(0, 0); };

  window.ajustador = {
    estado: async () => resultado(),
    abrir: () => new Promise((resolve) => {
      const campo = document.createElement('input');
      campo.type = 'file';
      campo.accept = '.csv';
      campo.addEventListener('change', () => resolve(campo.files[0] ? lerArquivo(campo.files[0]) : null));
      campo.addEventListener('cancel', () => resolve(null));
      campo.click();
    }),
    abrirSolto: lerArquivo,
    definirLimites: async (novos) => {
      limites = normalizarLimites(novos);
      guardar('limites-1.5', JSON.stringify(limites));
      return resultado();
    },
    // A página não pode gravar arquivos: mostra o relatório como ele sai no PDF.
    salvarPdf: async () => { mostrarPrevia(true); return null; },
  };

  document.getElementById('sim-versao').textContent = `Simulador da versão ${VERSAO}`;
  document.getElementById('sim-fechar').addEventListener('click', () => mostrarPrevia(false));
  document.getElementById('sim-exemplo').addEventListener('click', async () => {
    const r = await fetch('exemplo.csv');
    estado.equipamento = null;
    estado.pos = false;
    receber(carregar('Exemplo fictício.CSV', await r.text()));
  });
})();
