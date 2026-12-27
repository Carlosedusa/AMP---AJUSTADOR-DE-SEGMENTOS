'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('ajustador', {
  estado: () => ipcRenderer.invoke('estado'),
  abrir: () => ipcRenderer.invoke('abrir'),
  abrirSolto: (arquivo) => ipcRenderer.invoke('abrir', webUtils.getPathForFile(arquivo)),
  definirLimites: (limites) => ipcRenderer.invoke('limites', limites),
  salvarPdf: () => ipcRenderer.invoke('salvarPdf'),
});
