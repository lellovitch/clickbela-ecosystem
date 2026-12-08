# Portaria Segura — piloto

Sistema de portaria e segurança para sinagoga: cadastro de membros da comunidade, visitantes, convidados de
eventos, prestadores e funcionários/voluntários, busca rápida (nome, CPF, telefone, placa ou **rosto**), controle
de entrada e saída, confirmação do convidado por quem convidou (link), níveis de acesso e proteção contra cópia de
dados.

> **Dado sensível.** Um cadastro de sinagoga revela vínculo religioso, que a LGPD trata como dado sensível
> (art. 5º, II). Além disso, a lista de frequentadores é um alvo. Por isso: nada sai do sistema (sem exportação),
> dados cifrados, acesso por perfil e auditoria de cada consulta.

## O que tem nesta versão

| Área | Como funciona |
|---|---|
| **Busca** | Uma caixa só: nome (3+ letras), CPF ou telefone completo, placa. Mostra no máximo 8 resultados e nunca lista a base inteira. |
| **Busca facial** | A câmera lê o rosto e compara **somente com os cadastros deste local**. Com a prova de vida ligada, a pessoa vira o rosto para os lados, assim uma foto ou uma tela não engana a câmera. |
| **Cadastro** | Foto do rosto, dados, consentimento LGPD. Avisa se o rosto já está cadastrado e recusa CPF duplicado. Pode **conferir o rosto com a foto do RG/CNH** (a foto do documento não é guardada). |
| **Entrada** | "Liberada pela segurança/secretaria" (registra quem autorizou e o motivo/evento) ou "Confirmar com quem convidou" (link pelo WhatsApp). Quem convidou vê só o primeiro nome e a foto, e toca em Confirmo ou Não conheço. |
| **Restrição** | O supervisor marca a pessoa como restrita, com motivo. A busca e a leitura facial mostram um alerta vermelho e o porteiro não consegue liberar a entrada. |
| **Níveis** | **Portaria/Segurança:** cadastra, busca, registra entrada e saída, vê CPF e telefone mascarados. **Coordenador de segurança:** mais edição, restrições, histórico e "ver dados completos" (pede motivo e fica registrado). **Gestor/Diretoria:** mais usuários, aparelhos, auditoria, configurações e exclusão. |
| **Proteção contra cópia** | Sem exportar nem imprimir, sem selecionar ou copiar texto, marca d'água com nome do operador e horário, limite de consultas por minuto (com alerta), sessão que expira por inatividade, aprovação de aparelhos (opcional). |
| **Auditoria** | Cada busca, cadastro aberto, dado revelado, entrada e saída fica registrado com usuário, aparelho e IP, por 1 ano. |
| **Criptografia** | CPF, RG, telefone, fotos e biometria ficam cifrados no banco (AES-256-GCM). A busca por CPF e telefone usa um índice cifrado (HMAC), sem guardar o número em texto puro. |
| **LGPD** | Consentimento registrado, exclusão a pedido do titular e limpeza automática de visitantes, convidados e prestadores sem acesso há X dias (padrão: 180). Membros, funcionários e restritos não são apagados automaticamente. |

O reconhecimento facial roda **no navegador** do tablet ou computador. A imagem não vai para nenhum serviço
externo: só um vetor de 128 números é enviado ao servidor para comparação.

## Como rodar

### No Windows (jeito mais fácil)

1. Instale o **Node.js LTS** (22 ou mais novo) em <https://nodejs.org>.
2. Baixe o projeto: no GitHub, abra a branch do piloto e use **Code › Download ZIP**. Descompacte numa pasta
   (ex.: `C:\Portaria`).
3. Entre em `apps\portaria` e dê dois cliques em **`iniciar-windows.bat`**.
4. O navegador abre em `http://localhost:3100`. No primeiro acesso, crie a conta do gestor.

Para desligar, feche a janela preta. Faça cópia de segurança da pasta `apps\portaria\data`.

### Pela linha de comando

Requisitos: **Node.js 22.5 ou mais novo** e pnpm.

```bash
pnpm install                 # na raiz do repositório
cd apps/portaria
pnpm build
PORTARIA_SECRET="uma-frase-longa-e-secreta-com-32-caracteres-ou-mais" pnpm start
```

Abra `http://localhost:3100`. No primeiro acesso o sistema pede para criar a conta do **gestor**. Depois, em
**Usuários e aparelhos**, crie as contas da equipe de segurança.

### Variáveis

| Variável | Para quê |
|---|---|
| `PORTARIA_SECRET` | Chave mestra da criptografia (32+ caracteres). **Guarde com cuidado:** sem ela os dados cifrados não podem ser lidos. Se não for definida, o piloto gera uma em `data/.chave-mestra`. |
| `PORTARIA_DATA_DIR` | Pasta do banco (padrão: `./data`). Faça backup desta pasta. |
| `PORTARIA_HTTP=1` | Só para testes em rede local sem HTTPS: permite o login funcionar via `http://`. Não use em produção. |

### Câmera precisa de HTTPS

Os navegadores só liberam a câmera em `https://` ou em `localhost`. Para o piloto há dois caminhos:

1. **Um computador na portaria com webcam**, rodando o sistema e acessando por `http://localhost:3100`. É o mais
   simples, e os dados ficam só naquele computador.
2. **Servidor com domínio e HTTPS**, para usar tablets ou mais de uma portaria: por exemplo uma VPS com
   [Caddy](https://caddyserver.com) na frente (`portaria.seudominio.com.br { reverse_proxy localhost:3100 }`),
   que obtém o certificado sozinho.

## Configurações recomendadas para o piloto

- Ligue **Só aparelhos aprovados** depois de entrar uma vez em cada aparelho da portaria e aprová-lo.
- Deixe a **prova de vida** ligada.
- Coloque um aviso visível na entrada: *"Por segurança, esta sinagoga usa reconhecimento facial no controle de
  acesso. Seus dados são tratados conforme a LGPD e não são compartilhados. Para pedir a exclusão, fale com a
  secretaria."*
- Guarde o servidor em local fechado e ative a criptografia de disco: o nome das pessoas fica legível no banco
  para a busca funcionar.

## Testes

`tests/e2e.js` testa o fluxo completo num navegador com câmera simulada: configuração, cadastro com conferência de
documento, buscas, prova de vida, busca facial, restrição, autorização por link, permissões do porteiro, limite de
consultas e auditoria. Veja o cabeçalho do arquivo para rodar.

## Limites conhecidos do piloto

- Banco SQLite num único servidor. Para várias portarias com muito movimento, migrar para PostgreSQL.
- A prova de vida por movimento de cabeça barra fotos impressas e fotos paradas na tela, mas não um vídeo de boa
  qualidade da pessoa virando o rosto. Para segurança alta, use um sensor com detecção de profundidade.
- O reconhecimento facial auxilia o porteiro, mas não substitui a conferência do documento.
- Ninguém impede alguém de fotografar a tela com o celular. A marca d'água serve para identificar quem fez isso.
