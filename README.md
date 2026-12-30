# Street Chaves - Fullscreen HD (fan patch)

Patch de fã para rodar o freeware **Street Chaves - O Lutador da Vila v1.5A** em tela cheia sem bordas pretas e em resoluções modernas (1080p, 1440p, 4K, ultrawide) no Windows.

O jogo original é de 2003/2004, feito em Delphi + DelphiX (DirectDraw), e rodava em 400x300. Nesta versão o executável original foi analisado e patchado por engenharia reversa, e o DirectDraw passou a ser intermediado pelo dgVoodoo2 (Direct3D 11).

## Créditos

- **Jogo original:** Cybergamba (2003/2004). Todo o mérito do jogo, personagens, sprites, sons e músicas é do autor. Contatos originais no arquivo [`STREET CHAVES.txt`](STREET%20CHAVES.txt).
- **Personagens:** Chaves / El Chavo del Ocho e demais personagens pertencem a Roberto Gómez Bolaños e Televisa. O jogo original é um fan game freeware, sem fins comerciais.
- **dgVoodoo2:** Dege ([dege.freeweb.hu/dgVoodoo2](https://www.dege.freeweb.hu/dgVoodoo2/)), versão 2.87.8, usado como wrapper de DirectDraw (`DDraw.dll`).
- **Patch, engenharia reversa e configuração:** contribuidores deste repositório (veja o histórico de commits).

O jogo original é freeware e proibido para comercialização, conforme o próprio manual. Este repositório é apenas uma preservação com melhorias de compatibilidade, sem qualquer fim comercial. Se o autor original (Cybergamba) quiser que algo seja removido, basta abrir uma issue ou entrar em contato pelo perfil do GitHub.

## O que mudou

### 1. Menu de resolução com apenas duas opções

O menu original tinha três opções: `400x300`, `TELA CHEIA (1)` e `TELA CHEIA (2)` (esta última quebrada). Agora tem só:

- `400x300` - janela no tamanho original
- `TELA CHEIA` - tela cheia preenchendo o monitor inteiro

### 2. Janela inicial centralizada em qualquer resolução

Antes o jogo abria no canto da tela. Agora, no primeiro tick do timer, o patch lê a resolução do monitor principal (`GetSystemMetrics`) e posiciona a janela no centro exato: `(largura - 400) / 2`, `(altura - 300) / 2`. Funciona em 1080p, 1440p, 4K, ultrawide, sem nenhuma resolução fixa no código.

### 3. Tela cheia sem bordas pretas

O grande problema do jogo em monitores modernos era o DirectDraw antigo, que forçava um modo 4:3 e deixava barras pretas dos lados em telas widescreen. A solução usa o dgVoodoo2 (`DDraw.dll`, versão 2.87.8 x86) com um `dgVoodoo.conf` ajustado:

- `ExtraEnumeratedResolutions = 400x310` - expõe o modo nativo do jogo ao wrapper, para o fullscreen funcionar de verdade
- `Resolution = desktop` - renderiza na resolução atual do desktop, sem valor fixo
- `ScalingMode = stretched_4_3` - estica a imagem para preencher a tela inteira
- `dgVoodooWatermark = false` - sem marca d'água

Resultado: a tela cheia ocupa 100% do monitor, em qualquer resolução e proporção (16:9, 16:10, 21:9, 4:3), detectando a resolução na hora. Como o jogo é 4:3 nativo, a imagem é levemente esticada na horizontal para preencher a tela; é o preço de não ter barras pretas.

### 4. Compatibilidade com Windows moderno

O DirectDraw original não funciona bem em Windows 10/11. O `DDraw.dll` do dgVoodoo2 traduz as chamadas DirectDraw para Direct3D 11, então o jogo roda normalmente em placas e drivers atuais.

### 5. Limpeza

Foram removidos arquivos inúteis que vinham junto (caches `Thumbs.db`, backup do exe, textinho de divulgação e uma DLL de Direct3D que o jogo não usa).

## Screenshots

Menu de resolução com as duas opções:

![Menu de resolução com 400x300 e TELA CHEIA](screenshots/menu.png)

Tela cheia em 2560x1080 (21:9), sem bordas:

![Tela cheia 2560x1080](screenshots/tela-cheia-2560x1080.png)

Tela cheia em 1920x1080 (16:9):

![Tela cheia 1920x1080](screenshots/tela-cheia-1920x1080.png)

Modo janela 400x300:

![Janela 400x300](screenshots/janela-400x300.png)

## Como baixar e jogar

1. Baixe o repositório (Code -> Download ZIP) ou clone.
2. Extraia a pasta em qualquer lugar.
3. Execute `Chaves.exe`.
4. No menu, escolha `400x300` ou `TELA CHEIA` e confirme com `Z`.

Mantenha `DDraw.dll` e `dgVoodoo.conf` sempre na mesma pasta do `Chaves.exe`.

## Controles (do manual original)

- `1` - start no P1
- `2` - start no P2
- `5` - inserir créditos (fichas)
- Setas - movem o personagem
- `Z` - soco fraco, `X` - chute fraco, `C` - soco forte, `V` - chute forte
- `/` e `+` - velocidade do jogo
- `F1` - configurações / `F2` - teclas (durante a apresentação)
- `P` - pausa
- `G` - golpes (durante o jogo)
- P2 usa joystick 1

## Requisitos e observações

- Windows 7 ou superior (o dgVoodoo2 v2.87.8 exige no mínimo Windows Vista/7)
- Placa de vídeo com suporte a DirectX feature level 10.0 ou superior (11.0 recomendado)
- A tela cheia abre sempre no monitor principal e usa a resolução atual dele
- A janela só é centralizada na abertura; se mudar a resolução com o jogo aberto, ela não se recentraliza sozinha
- O jogo continua sendo 4:3 esticado para preencher a tela; em 16:9 a distorção é bem mais suave do que em 21:9

## Engenharia reversa

O executável original é um PE32 (x86) Delphi com DelphiX, com 1.897.984 bytes. O patch foi feito com análise estática: dump de PE, desmontagem com iced-x86, localização dos trechos do menu de resolução e do timer principal, criação de uma code cave e escrita dos bytes via script Node.js.

Resumo das alterações no binário:

- Bloco que desenha a opção `TELA CHEIA (2)` sobrescrito com NOPs (`0x49eebd`, 38 bytes)
- Limite de seleção do menu reduzido de 3 para 2 opções (`0x49f15a` e `0x49f164`)
- Texto `TELA CHEIA (1)` renomeado para `TELA CHEIA` (`0x4aebec`)
- Hook de 5 bytes no início do `DXTimer1Timer` (`0x49ed71`) desviando para uma code cave em `0x4af738`, que executa a centralização uma única vez (guard byte em `0x4b5f00`) e depois reproduz as instruções originais

Os detalhes técnicos completos, endereços, bytes e o script `patch.js` estão em [`patch/README.md`](patch/README.md).

## Licença

As regras são separadas por parte, tudo explicado em [`LICENSE.md`](LICENSE.md):

- **Patch, scripts, documentação e screenshots:** MIT License (use, modifique e redistribua mantendo o crédito).
- **Jogo original (`Chaves.exe` original, mídias, manual):** pertencem ao Cybergamba, freeware e sem uso comercial. Este projeto não é afiliado ao autor nem aos detentores dos personagens.
- **`DDraw.dll`:** componente não modificado do dgVoodoo2, de Dege, redistribuído conforme a licença do autor.

## Estrutura do repositório

```
Chaves.exe            executável patchado
DDraw.dll             proxy DirectDraw do dgVoodoo2 2.87.8 (x86)
dgVoodoo.conf         configuração do wrapper
STREET CHAVES.txt     manual original do jogo
LICENSE.md            licenças e créditos (patch, jogo original e dgVoodoo2)
Animacoes/ Cenarios/ Efeitos/ Falas/ Lutadores/ Musicas/ Rostos/ Sons/   arquivos do jogo
patch/                script de patch, gerador de config e documentação técnica
screenshots/          imagens acima
```
