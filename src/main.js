'use strict';

const { app, BrowserWindow, dialog, ipcMain, Menu, session } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { lerMedicao, ErroDeMedicao } = require('./core/medicao');
const { analisar } = require('./core/analise');
const { normalizarLimites, limitesParaGravar, lerGravados } = require('./core/limites');

const arquivoDeLimites = () => path.join(app.getPath('userData'), 'limites.json');

let janela;
let limites;
let atual = null; // { arquivo, medicao }

async function carregarLimites() {
  try {
    return lerGravados(JSON.parse(await fs.readFile(arquivoDeLimites(), 'utf8')));
  } catch {
    return normalizarLimites(null); // primeira execução ou arquivo ilegível
  }
}

function resultado() {
  if (!atual) return { limites };
  return {
    limites,
    arquivo: path.basename(atual.arquivo),
    cabecalho: atual.medicao.cabecalho,
    equipamentos: analisar(atual.medicao, limites),
  };
}

async function abrirArquivo(arquivo) {
  try {
    atual = { arquivo, medicao: lerMedicao(await fs.readFile(arquivo, 'latin1')) };
    return resultado();
  } catch (e) {
    if (e instanceof ErroDeMedicao) return { erro: e.message };
    return { erro: `Não foi possível ler ${path.basename(arquivo)} (${e.code ?? e.message}). Feche o arquivo em outros programas e tente de novo.` };
  }
}

ipcMain.handle('estado', () => resultado());

ipcMain.handle('abrir', async (_e, arquivo) => {
  if (typeof arquivo === 'string' && arquivo) return abrirArquivo(arquivo);
  const r = await dialog.showOpenDialog(janela, {
    title: 'Carregar planilha',
    filters: [{ name: 'Planilha CSV do Roll Gap Checker', extensions: ['csv'] }],
    properties: ['openFile'],
  });
  return r.canceled ? null : abrirArquivo(r.filePaths[0]);
});

ipcMain.handle('limites', async (_e, novos) => {
  limites = normalizarLimites(novos);
  await fs.writeFile(arquivoDeLimites(), JSON.stringify(limitesParaGravar(limites), null, 2));
  return resultado();
});

ipcMain.handle('salvarPdf', async () => {
  if (!atual) return null;
  const nome = `${path.basename(atual.arquivo, path.extname(atual.arquivo))} - ajustes.pdf`;
  const r = await dialog.showSaveDialog(janela, {
    title: 'Salvar relatório',
    defaultPath: path.join(path.dirname(atual.arquivo), nome),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (r.canceled) return null;
  try {
    const pdf = await janela.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true });
    await fs.writeFile(r.filePath, pdf);
    return { salvo: path.basename(r.filePath) };
  } catch (e) {
    return { erro: `Não foi possível salvar o relatório (${e.code ?? e.message}). Se o PDF estiver aberto, feche-o e tente de novo.` };
  }
});

app.whenReady().then(async () => {
  limites = await carregarLimites();
  Menu.setApplicationMenu(null);
  // Evita baixar dicionários do corretor ortográfico: o programa não usa a rede.
  session.defaultSession.setSpellCheckerLanguages([]);
  session.defaultSession.setSpellCheckerEnabled(false);
  janela = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1080,
    minHeight: 640,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, spellcheck: false },
  });
  janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  janela.webContents.on('will-navigate', (e) => e.preventDefault());
  janela.once('ready-to-show', () => janela.show());
  await janela.loadFile(path.join(__dirname, 'ui', 'index.html'));
});

app.on('window-all-closed', () => app.quit());
