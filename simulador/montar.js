'use strict';
// Monta o simulador (página web) com os mesmos arquivos do programa: npm run simulador -> dist/simulador
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const saida = path.join(raiz, 'dist', 'simulador');
const ler = (...p) => fs.readFileSync(path.join(raiz, ...p), 'utf8');
const gravar = (nome, texto) => fs.writeFileSync(path.join(saida, nome), texto);
// Troca exata: se o trecho mudar no programa, a montagem para em vez de gerar uma página errada.
const trocar = (texto, de, para) => {
  if (texto.split(de).length !== 2) throw new Error(`Trecho não encontrado uma única vez: ${de}`);
  return texto.replace(de, () => para);
};

fs.rmSync(saida, { recursive: true, force: true });
fs.mkdirSync(path.join(saida, 'fonts'), { recursive: true });
for (const f of ['three.js', 'maquina3d.js', 'maquina-svg.js', 'grafico-gap.js', 'app.js', 'estilo.css', 'logo.png', 'fonts/exo2-700.woff2']) {
  fs.copyFileSync(path.join(raiz, 'src', 'ui', f), path.join(saida, f));
}
fs.copyFileSync(path.join(raiz, 'test', 'dados', 'medicao-ficticia.CSV'), path.join(saida, 'exemplo.csv'));
for (const f of ['ponte.js', 'simulador.css']) fs.copyFileSync(path.join(__dirname, f), path.join(saida, f));

// Os módulos de cálculo são CommonJS: cada um vira uma função, sem alterar o código.
const modulos = ['maquina', 'limites', 'medicao', 'analise'].map((m) => `'./${m}': (require, module) => {\n${ler('src', 'core', `${m}.js`)}\n}`);
gravar('nucleo.js', `'use strict';
const VERSAO = ${JSON.stringify(JSON.parse(ler('package.json')).version)};
const Nucleo = (() => {
  const prontos = {};
  const fontes = {
${modulos.join(',\n')}
  };
  return function carregar(nome) {
    if (!prontos[nome]) { prontos[nome] = { exports: {} }; fontes[nome](carregar, prontos[nome]); }
    return prontos[nome].exports;
  };
})();
`);

// A prévia do relatório usa as próprias regras de impressão do programa.
const impressao = /@media print \{\n([\s\S]*?)\n\}\n/.exec(ler('src', 'ui', 'estilo.css'));
if (!impressao) throw new Error('Regras de impressão não encontradas em estilo.css');
gravar('previa.css', impressao[1]);

let html = ler('src', 'ui', 'index.html');
html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n/, '');
html = trocar(html, '<title>Ajustador de Segmentos</title>', `<title>Simulador do Ajustador de Segmentos</title>
<meta name="claude:search" content="Simulador do programa Ajustador de Segmentos, para lingotamento contínuo. Carrega a planilha CSV do Roll Gap Checker e mostra, na máquina em 3D, em gráfico e em tabelas, o ajuste de gap por cilindro, o alinhamento e o travamento de rolos. Tema escuro, com modelo 3D.">
<meta name="viewport" content="width=1080">`);
html = trocar(html, '<link rel="stylesheet" href="estilo.css">', `<link rel="stylesheet" href="estilo.css">
<link rel="stylesheet" href="previa.css" id="previa-css" disabled>
<link rel="stylesheet" href="simulador.css">`);
html = trocar(html, '<body>', `<body>
<div id="simulador">
  <b id="sim-versao"></b>
  <span class="so-tela">A planilha é lida neste navegador e não é enviada a ninguém.</span>
  <span class="so-previa">Prévia do relatório. No programa instalado, o botão salva este conteúdo em PDF.</span>
  <button id="sim-exemplo" class="so-tela">Carregar exemplo fictício</button>
  <button id="sim-fechar" class="so-previa">Voltar às telas</button>
</div>`);
html = trocar(html, '<script src="app.js"></script>', '<script src="nucleo.js"></script>\n<script src="ponte.js"></script>\n<script src="app.js"></script>');
gravar('index.html', html.replace('<!doctype html>', '<!DOCTYPE html>'));
console.log(`Simulador montado em ${saida}`);
