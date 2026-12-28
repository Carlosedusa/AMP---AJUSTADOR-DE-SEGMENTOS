'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

// A versão para Windows 7 usa o Electron 22, que não tem webUtils: nele, a tela envia o caminho (arquivo.path).
const caminhoDe = (arquivo) => (typeof arquivo === 'string' ? arquivo : webUtils.getPathForFile(arquivo));

contextBridge.exposeInMainWorld('ajustador', {
  estado: () => ipcRenderer.invoke('estado'),
  abrir: () => ipcRenderer.invoke('abrir'),
  abrirSolto: (arquivo) => ipcRenderer.invoke('abrir', caminhoDe(arquivo)),
  definirLimites: (limites) => ipcRenderer.invoke('limites', limites),
  salvarPdf: () => ipcRenderer.invoke('salvarPdf'),
});
