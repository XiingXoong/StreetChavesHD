# Documentação técnica do patch (engenharia reversa)

Este diretório contém o script que gera o `Chaves.exe` patchado a partir do executável original, o gerador do `dgVoodoo.conf` e os detalhes da engenharia reversa.

## Alvo

- `Chaves.exe` original: PE32 x86, Delphi + DelphiX (DirectDraw), 1.897.984 bytes, ImageBase `0x400000`
- SHA-256 do original: `BF3A9F361EA506056A189FC3F453BC5A9A9DE08A6F1AF4C53F57151E6792BEE8`
- SHA-256 do patchado: `1690159EAA42DD74F4AC2CADAAE18109E79B057E536A115FD89257A89ACF244E`
- Seções: `CODE` (VA `0x1000`), `DATA` (`0xb0000`), `BSS` (`0xb2000`), `.idata` (`0xb6000`), `.tls`, `.rdata` (`0xba000`), `.reloc` (`0xbb000`), `.rsrc` (`0xc6000`)

Ferramentas usadas: leitura manual de PE, desmontagem com iced-x86 (via Node.js), teste dinâmico com captura de tela e leitura de janelas.

## Endereços relevantes (VA)

| Endereço | Descrição |
|---|---|
| `0x49ed44` | `DXTimer1Timer` (timer principal da tela de resolução) |
| `0x49ed71` | ponto onde o timer carrega o ponteiro da superfície (`mov eax,[esi+2D0h]` / `mov eax,[eax+270h]`) |
| `0x49eebd` | bloco que desenha a opção `TELA CHEIA (2)` (38 bytes) |
| `0x49f15a` | `cmp byte ptr [eax],3` do limite de seleção do menu |
| `0x49f164` | `mov byte ptr [eax],3` do limite de seleção do menu |
| `0x4aebec` | prefixo de tamanho (shortstring Delphi) da string `TELA CHEIA (1)` em `.data` |
| `0x4af738` | fim da seção CODE / code cave usada pelo hook |
| `0x4b111c` | estado da tela de resolução (0 intro, 1 menu, 3 config de teclas) |
| `0x4b1258` | seleção atual do menu (1 a 3) |
| `0x4b58c4` | variável global `Form1` |
| `0x4b5f00` | guard byte (sobra da página BSS, zerada na carga) |
| `0x406b00` | thunk de `GetSystemMetrics` (IAT em `0x4b6564`) |
| `0x425b20` / `0x425b40` | `TForm.SetLeft` / `TForm.SetTop` |
| `0x45dfdc` / `0x45dfc4` | setters de Width / Height do display usados em `TELA CHEIA (1)` |

O branch de `TELA CHEIA (1)` (seleção 2) faz: `Display.Width=400`, `Display.Height=310`, `SetOptions(1)`, `Initialize`, `SetLeft(62)`, `SetTop(70)`. O `TELA CHEIA (2)` (seleção 3) chamava só `SetOptions(1)`, `Initialize`, `SetLeft(5)` e não funcionava.

## Alterações no binário

### Menu: só 400x300 e TELA CHEIA

1. `0x49eebd`, 38 bytes: `90` (NOP) - esconde o desenho da opção `TELA CHEIA (2)`.
2. `0x49f15a`: `03` -> `02` - limite superior do `cmp` vira 2.
3. `0x49f164`: `03` -> `02` - clamp do wrap-around vira 2.
4. `0x4aebec`: `0e` -> `0a` - o shortstring `TELA CHEIA (1)` (14 caracteres) passa a ser `TELA CHEIA` (10 caracteres). O buffer é maior, então o resto da string antiga fica sobrando e nunca é lido.

### Centralização one-shot no primeiro tick do timer

O `FormCreate` original usa `poDesktopCenter`, mas o VCL reposiciona a janela ao mostrar o form, então a posição era sobrescrita. A solução foi hookar o timer que roda depois do form visível.

Hook em `0x49ed71` (12 bytes, os 7 bytes originais + padding):

```
E9 <rel32>   jmp 0x4af738
90 90 90 90 90 90 90
```

Code cave em `0x4af738` (85 bytes, no espaço morto do fim da seção CODE):

```
80 3D 00 5F 4B 00 00    cmp byte ptr [0x4b5f00], 0
75 3B                   jne skip
C6 05 00 5F 4B 00 01    mov byte ptr [0x4b5f00], 1     ; guard = 1
6A 00                   push 0                          ; SM_CXSCREEN
E8 ..                   call GetSystemMetrics (0x406b00)
2D 90 01 00 00          sub eax, 400
D1 F8                   sar eax, 1
89 C2                   mov edx, eax
A1 C4 58 4B 00          mov eax, [Form1] (0x4b58c4)
E8 ..                   call SetLeft (0x425b20)
6A 01                   push 1                          ; SM_CYSCREEN
E8 ..                   call GetSystemMetrics (0x406b00)
2D 2C 01 00 00          sub eax, 300
D1 F8                   sar eax, 1
89 C2                   mov edx, eax
A1 C4 58 4B 00          mov eax, [Form1]
E8 ..                   call SetTop (0x425b40)
skip:
8B 86 D0 02 00 00       mov eax, [esi+2D0h]             ; instruções originais deslocadas
8B 80 70 02 00 00       mov eax, [eax+270h]
E9 ..                   jmp 0x49ed7d                    ; volta pro timer
```

Pontos importantes:

- A centralização tem que rodar antes das duas instruções originais, porque elas são responsáveis por deixar `eax` com o ponteiro da superfície. Fazer depois zera a renderização.
- O guard byte em `0x4b5f00` garante que a centralização acontece uma única vez por execução; sem ele a janela voltaria pro centro a cada tick (atrapalharia arrastar e o fullscreen).
- As variáveis de ambiente `NOHOOK=1` e `NOMENU=1` permitem isolar cada parte durante o desenvolvimento.

## Configuração do dgVoodoo2

`DDraw.dll` é o proxy do dgVoodoo2 v2.87.8 x86 (SHA-256 `3CA5E2EA7CBCB9565D9D6A4BB4030C83C06170052A9B4F3552274C5360024AB7`). O carregamento é dinâmico: o DelphiX guarda as strings `DDraw.dll`, `DInput.dll`, `DSound.dll` e `D3DRM.dll` e usa `LoadLibraryA`/`GetProcAddress`.

O `dgVoodoo.conf` da raiz do repositório foi gerado por `mkconf.js` a partir do template original do dgVoodoo2 com:

```
node mkconf.js dgVoodoo.conf ^
  General.ScalingMode=stretched_4_3 ^
  DirectX.dgVoodooWatermark=false ^
  DirectX.Resolution=desktop ^
  DirectXExt.ExtraEnumeratedResolutions=400x310
```

Por que cada opção:

- `DirectXExt.ExtraEnumeratedResolutions=400x310`: o DirectDraw do jogo tenta criar uma superfície primária fullscreen em 400x310, mas o wrapper não anunciava esse modo. Sem isso, o fullscreen caía no caminho de escalonamento preservando 4:3 (barras pretas). Com o modo disponível, o `TELA CHEIA` funciona de verdade.
- `DirectX.Resolution=desktop`: resolve a resolução interna pela resolução atual do desktop do monitor primário, em vez de um valor fixo.
- `General.ScalingMode=stretched_4_3`: estica a imagem 4:3 para preencher todo o painel (sem barras).
- `DirectX.dgVoodooWatermark=false`: remove a marca d'água do canto.

Testes feitos em 2560x1080 (21:9) e 1920x1080 (16:9):

- janela inicial centralizada: `(1080,390)` em 2560x1080 e `(760,390)` em 1920x1080
- `D3DProxyWindow` em `0,0,largura,altura` da tela primária
- conteúdo ocupando o quadro inteiro (2 px de borda em pixels isolados da captura, sem barras)
- resolução do desktop restaurada ao fechar

## Como reconstruir

Pré-requisito: Node.js.

1. Pegue o `Chaves.exe` original (SHA-256 acima) e renomeie para `Chaves.orig.exe` dentro desta pasta `patch/`.
2. Rode:

```
node patch.js Chaves.patched.exe
```

3. Substitua o `Chaves.exe` da raiz pelo gerado. O executável tem que continuar com exatamente 1.897.984 bytes (o patch só altera bytes existentes, não adiciona seções).
4. Para regerar o `dgVoodoo.conf`:

```
node mkconf.js dgVoodoo.conf General.ScalingMode=stretched_4_3 DirectX.dgVoodooWatermark=false DirectX.Resolution=desktop DirectXExt.ExtraEnumeratedResolutions=400x310
```

Arquivos desta pasta:

- `patch.js` - aplica todos os patches no executável (menu + hook de centralização)
- `mkconf.js` - gera o `dgVoodoo.conf` a partir do template
- `dgVoodoo.template.conf` - template limpo do dgVoodoo2 v2.87.8
