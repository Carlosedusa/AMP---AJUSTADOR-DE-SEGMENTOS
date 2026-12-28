# AMP - Ajustador de Segmentos

Programa para Windows que lê a medição do Roll Gap Checker (CSV do software Sarclad SCM) e indica, para o Bender e os 16 segmentos da máquina de lingotamento contínuo:

- o ajuste de gap de cada cilindro hidráulico;
- os pontos de alinhamento fora da tolerância na entrada e na saída;
- os rolos a verificar em campo por travamento.

Funciona sem internet. A medição não sai do computador.

## Telas

O visual e o modelo 3D da máquina seguem o projeto Controle de Desgaste dos Segmentos. O painel mostra a máquina colorida pela verificação escolhida (gap, alinhamento ou travamento) e a tabela correspondente. Na verificação de gap, um gráfico abaixo da máquina mostra em bolas o erro dos quatro cilindros de cada equipamento, nos rolos de entrada e de saída (sensores 2 e 5), com uma faixa fixa de ±0,50 mm, que é só visual e não entra no cálculo; sem leitura, a bola não aparece. Na verificação de alinhamento, dois gráficos mostram o erro de passo de cada rolo, um para cada lado, com os pontos fora do limite em vermelho; a tabela mostra só as medidas fora do limite na entrada e na saída, e "✓ OK" nas demais. Na verificação de travamento, um gráfico de 0 a 100% mostra os seis sensores de rotação em cada rolo, e o texto acima dele cita os rolos a verificar em campo; a tabela por equipamento fica só no relatório. Um clique em um equipamento abre a tela dele, com os quatro cilindros, o alinhamento e os rolos. Em computador sem suporte a 3D, o painel usa um desenho simples e a tela do equipamento aparece sem o modelo.

O botão **Simular pós-ajuste**, na tela Gap e na tela do equipamento, mostra o gap previsto depois das correções. Os cilindros corrigidos vão ao nominal e, nos rolos entre a entrada e a saída, a correção varia em linha reta (estrutura rígida, rolos igualmente espaçados). O relatório PDF continua com os valores medidos.

## Regras de cálculo

**Gap** (seção `GAP ERROR`, linhas 149 a 282)

| Cilindro | Posição | Lado | Sensor |
|---|---|---|---|
| 1 | Entrada | Esquerdo | 2 |
| 2 | Entrada | Direito | 5 |
| 3 | Saída | Esquerdo | 2 |
| 4 | Saída | Direito | 5 |

Esquerdo e direito valem para quem olha no sentido de lingotamento, a partir do molde.

1. Erro fora de ±0,30 mm: o cilindro volta ao gap nominal. A tabela e o relatório listam só os equipamentos que precisam de ajuste. Os cilindros a corrigir mostram em vermelho o erro medido com sinal (positivo é gap acima do nominal; negativo, abaixo), e os demais mostram "✓ OK".
2. No mesmo equipamento, os erros de dois cilindros quaisquer não podem diferir mais de 0,30 mm: entrada com saída (1 e 3, 2 e 4), esquerdo com direito (1 e 2, 3 e 4) e diagonais (1 e 4, 2 e 3), já contando as correções. Enquanto algum par passar do limite, volta ao nominal o cilindro de maior erro entre os pares que passam.

Nos rolos 63, 69, 70 e 76 (segmentos 7 e 8), o valor mostrado para ajustar o cilindro é o erro medido mais um acréscimo de campo de 0,22, 0,23, 2,45 e 0,36 mm, no mesmo sinal do erro (no rolo 70, +0,74 vira +3,19 e −0,40 vira −2,85). O acréscimo não entra no cálculo, na tolerância nem no gráfico, e não aparece em cilindro sem ajuste.

A diferença é calculada com o erro, e não com o gap medido, porque o gap nominal muda ao longo da máquina (conicidade).

**Alinhamento** (seções `LEFT` e `RIGHT STEP ERRORS`, a partir da linha 689): erro de passo dentro de ±0,5 mm, nos lados esquerdo e direito. Positivo indica rolo baixo; negativo, rolo alto. Os rolos 3 e 132 não têm esse valor na medição, porque o erro de passo depende dos dois rolos vizinhos.

**Travamento** (seções `OUTER` e `INNER ROLL ROTATION RESULTS`, linhas 959 a 1227): verificar em campo o rolo com qualquer sensor acima de 80%. 0% é rolo livre e 100% é rolo travado. `OUTER` corresponde ao rolo inferior e `INNER` ao superior.

Os limites podem ser alterados no botão **Limites**. `NO_LOG` aparece como "Sem leitura" e não gera ajuste. As seções são localizadas pelo título, e não pelo número da linha.

## Desenvolvimento

Requer Node.js 22.

```
npm ci
npm start            # abre o programa
npm test             # testes de cálculo
npm run simulador    # monta em dist/simulador a página web com as mesmas telas e cálculos
npm run instalador   # gera dist/Instalador-Ajustador-de-Segmentos-<versão>.exe (Windows 10 ou 11, 64 bits)
npm run instalador:windows7   # gera o instalador para Windows 7, de 32 ou 64 bits
```

`test/dados/medicao-ficticia.CSV` contém valores inventados. O repositório é público: não envie medições reais para ele.

A versão para Windows 7 tem as mesmas telas e cálculos, mas usa o Electron 22, sem correções de segurança desde 2023. Use-a só em computadores com Windows 7. Sem placa de vídeo compatível com 3D, ela usa o desenho simples.

O GitHub Actions gera os dois instaladores no Windows a cada envio, instala, testa o programa instalado e guarda os instaladores em um rascunho da versão, na página Releases.

Componentes de terceiros incluídos: three.js (MIT, em `src/ui/three.js`) e a fonte Exo 2 (c) The Exo 2 Project Authors (SIL Open Font License 1.1).
