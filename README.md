# Gerador de Videos

Aplicacao web simples para criar videos em MP4 a partir de imagens, videos e, opcionalmente, uma trilha de audio. O projeto usa uma interface HTML/CSS/JavaScript no navegador e um servidor Node.js com Express para processar os arquivos com FFmpeg.

## Recursos

- Upload de multiplas imagens e videos.
- Upload opcional de um arquivo de audio.
- Geracao de video em diferentes formatos:
  - Stories: `1080x1920`
  - Quadrado: `1080x1080`
  - Vertical 4:5: `1080x1350`
  - YouTube HD: `1920x1080`
  - Paisagem: `1080x566`
- Duracao configuravel para imagens.
- Redimensionamento automatico mantendo a proporcao original.
- Preenchimento com bordas pretas quando a midia nao tem a mesma proporcao do formato escolhido.
- Previa do video gerado no navegador.
- Download do arquivo final em MP4.
- Endpoint de saude para verificar se o servidor esta ativo.

## Tecnologias

- Node.js
- Express
- Multer
- Fluent FFmpeg
- ffmpeg-static
- HTML, CSS e JavaScript puro

## Como Executar

### 1. Instale as dependencias

```bash
npm install
```

### 2. Inicie o servidor

```bash
npm start
```

O servidor sera iniciado em:

```text
http://localhost:3000
```

### 3. Abra a aplicacao

Acesse no navegador:

```text
http://localhost:3000
```

## Como Usar

1. Selecione uma ou mais imagens ou videos.
2. Opcionalmente, selecione um arquivo de audio.
3. Defina a duracao de cada imagem.
4. Escolha o formato de saida.
5. Escolha uma opcao de transicao.
6. Clique em **Gerar Video**.
7. Aguarde o processamento.
8. Visualize a previa e clique em **Baixar** para salvar o MP4.

## API

### `POST /generate-video`

Gera um video MP4 a partir dos arquivos enviados.

#### Campos do formulario

| Campo | Tipo | Obrigatorio | Descricao |
| --- | --- | --- | --- |
| `media` | arquivo | Sim | Imagens e/ou videos. Limite atual: ate 10 arquivos. |
| `audio` | arquivo | Nao | Audio que sera adicionado ao video final. Limite atual: 1 arquivo. |
| `duration` | numero | Sim | Duracao de cada imagem em segundos. |
| `transition` | texto | Sim | Opcao enviada pela interface: `fade`, `slide` ou `zoom`. |
| `width` | numero | Sim | Largura do video final. |
| `height` | numero | Sim | Altura do video final. |

#### Resposta de sucesso

Retorna um arquivo `video/mp4` para download.

#### Resposta de erro

```json
{
  "error": "Mensagem do erro"
}
```

### `GET /health`

Verifica se o servidor esta funcionando.

#### Exemplo de resposta

```json
{
  "status": "OK",
  "message": "Servidor funcionando"
}
```

## Estrutura do Projeto

```text
.
|-- index.html          # Interface web da aplicacao
|-- server.js           # Servidor Express e processamento com FFmpeg
|-- package.json        # Scripts e dependencias do projeto
|-- package-lock.json   # Versoes travadas das dependencias
|-- uploads/            # Arquivos enviados temporariamente
`-- temp/               # Arquivos intermediarios e videos gerados
```

## Funcionamento Interno

O servidor recebe os arquivos via `multer` e salva os uploads na pasta `uploads/`. Em seguida, cada arquivo de midia e convertido para um segmento MP4 temporario:

- Imagens viram clipes com a duracao escolhida.
- Videos sao redimensionados para o formato selecionado.
- Todos os segmentos sao concatenados em um unico MP4.
- Se houver audio, ele e combinado com o video final usando a opcao `-shortest`, encerrando no menor tempo entre video e audio.

Apos enviar o arquivo final ao cliente, o servidor tenta remover os arquivos temporarios gerados.

## Observacoes

- A interface possui opcoes de transicao (`fade`, `slide` e `zoom`), mas a implementacao atual do backend concatena os segmentos diretamente. As transicoes reais ainda nao estao implementadas.
- O projeto usa `ffmpeg-static`, entao normalmente nao e necessario instalar o FFmpeg manualmente.
- O servidor roda por padrao na porta `3000`.
- Os arquivos em `uploads/` e `temp/` sao dados temporarios de execucao e nao precisam ser versionados.

## Scripts Disponiveis

```bash
npm start
```

Inicia o servidor Express com `node server.js`.

## Licenca

Este projeto ainda nao possui uma licenca definida.
