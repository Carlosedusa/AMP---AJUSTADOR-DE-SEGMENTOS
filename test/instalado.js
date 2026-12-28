'use strict';
// Teste do programa instalado: node test/instalado.js <caminho do executável> [pasta de saída]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { _electron } = require('playwright-core');

(async () => {
  const [executavel, saida = '.'] = process.argv.slice(2);
  const pdf = path.resolve(saida, 'relatorio.pdf');
  const csv = path.join(__dirname, 'dados', 'medicao-ficticia.CSV');
  const app = await _electron.launch({ executablePath: executavel });
  const janela = await app.firstWindow();
  const erros = [];
  janela.on('pageerror', (e) => erros.push(e.message));
  // Os diálogos do Windows não são automatizáveis; responde por eles.
  // process.mainModule: no Electron 22 (Windows 7), o Playwright não entrega o módulo electron.
  await app.evaluate((_electron, [origem, destino]) => {
    const { dialog } = process.mainModule.require('electron');
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [origem] });
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: destino });
  }, [csv, pdf]);
  assert.equal(await janela.textContent('#btn-abrir'), 'Carregar planilha');
  // Arquivo solto na janela.
  const cdp = await janela.context().newCDPSession(janela);
  for (const type of ['dragEnter', 'dragOver', 'drop']) {
    await cdp.send('Input.dispatchDragEvent', { type, x: 400, y: 300, data: { items: [], files: [csv], dragOperationsMask: 1 } });
  }
  await janela.locator('#lista tbody tr').first().waitFor();
  await janela.reload();
  await janela.click('#btn-abrir');
  const segmento9 = janela.locator('#lista tbody tr').filter({ hasText: 'Segmento 9' });
  await segmento9.waitFor();
  assert.match(await segmento9.textContent(), /^Segmento 9✓ OK−0,56 mm\+0,41 mm−0,52 mm$/);
  // Só o Bender e o Segmento 9 têm ajuste de gap na medição fictícia.
  assert.equal(await janela.locator('#lista tbody tr').count(), 2);
  await janela.screenshot({ path: path.resolve(saida, 'tela.png') });
  // Gráfico na linha dos cilindros, só na tela Gap.
  assert.equal(await janela.locator('#grafico-gap .sensor').count(), 2);
  // Só bolas, sem linhas: até uma para cada um dos 68 cilindros.
  assert.equal(await janela.locator('#grafico-gap .sensor path').count(), 0);
  const bolas = await janela.locator('#grafico-gap .sensor circle').count();
  assert.ok(bolas > 60 && bolas <= 68, `bolas: ${bolas}`);
  assert.deepEqual(await janela.locator('#grafico-gap .limite-valor').allTextContents(), ['+0,50', '−0,50']);
  await janela.locator('#grafico-gap svg').focus();
  await janela.keyboard.press('ArrowRight');
  assert.match(await janela.locator('.dica-grafico').textContent(), /^Rolo 3, BenderCilindro 1, lado esquerdo.*Cilindro 2, lado direito/);
  // Tela do equipamento, com ou sem 3D (o computador de teste pode não ter placa de vídeo).
  await segmento9.locator('.nome').click();
  assert.deepEqual(await janela.locator('.quadros').first().locator('b').allTextContents(), ['✓ OK', '−0,56 mm', '+0,41 mm', '−0,52 mm']);
  await janela.screenshot({ path: path.resolve(saida, 'segmento.png') });
  assert.doesNotMatch(await janela.locator('body').textContent(), /rolo (baixo|alto)/i);
  await janela.getByText('Voltar ao painel').click();
  await segmento9.waitFor();
  // Simulação do pós-ajuste: liga, mostra o valor previsto e desliga.
  await janela.click('#btn-pos');
  await janela.locator('#lista').getByText('Gap depois do ajuste (simulado)').waitFor();
  assert.match(await segmento9.textContent(), /^Segmento 9−0,06 mmsem ajuste0,00 mmera −0,56/);
  await janela.click('#btn-pos');
  assert.match(await segmento9.textContent(), /^Segmento 9✓ OK−0,56 mm/);
  // Alinhamento: um gráfico por lado e, na tabela, só as medidas fora do limite.
  await janela.getByRole('button', { name: 'Alinhamento', exact: true }).click();
  assert.equal(await janela.locator('#grafico-passo-esquerdo .sensor, #grafico-passo-direito .sensor').count(), 2);
  assert.match(await janela.locator('#lista tbody tr').nth(1).textContent(), /^Segmento 1\+0,740 mm✓ OK✓ OK−0,630 mm$/);
  await janela.screenshot({ path: path.resolve(saida, 'alinhamento.png') });
  // Travamento: gráfico dos seis sensores no lugar da tabela.
  await janela.getByRole('button', { name: 'Travamento de rolo' }).click();
  assert.equal(await janela.locator('#grafico-travamento .sensor').count(), 6);
  assert.equal(await janela.locator('#tela table').count(), 0);
  assert.match(await janela.locator('#lista .destaque').textContent(), /rolo 49 inferior \(Segmento 5, 85%\).*rolo 61 superior \(Segmento 6, 92%\)/);
  await janela.click('#btn-pdf');
  await janela.locator('#aviso').getByText('Relatório salvo').waitFor();
  assert.ok(fs.statSync(pdf).size > 10000);
  assert.deepEqual(erros, []);
  // Fechar a janela encerra o programa. app.close() do Playwright não funciona com o Electron 22.
  await Promise.all([app.waitForEvent('close'), janela.close()]);
  console.log('Programa instalado: abertura da medição, cálculo e relatório conferidos.');
})().catch((e) => { console.error(e); process.exit(1); });
