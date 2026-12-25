# Simulador de estudo AZ-104

Simulador **de estudo** para o exame Microsoft AZ-104 (Azure Administrator), feito por
**Emerson Sales**, profissional de SRE/cloud estudando Azure.

> **Aviso honesto:** isto é material de estudo, **não** é uma certificação obtida e
> **não** tem afiliação com a Microsoft. As **60 questões são originais**, escritas para
> este repositório a partir dos domínios públicos do exame — não são questões reais da
> prova nem cópia de banco de questões de terceiros. Acertar tudo aqui não garante
> aprovação; use como treino e revisão, junto da documentação oficial.

## O que funciona

- **Simulado cronometrado** — padrão de 40 questões em 60 minutos, configurável
  (quantidade de questões e tempo). Ao expirar, a sessão encerra e mostra o resultado.
- **Estudo por domínio** — feedback imediato ao conferir cada resposta, com a
  explicação de **por que a alternativa certa está certa e por que cada errada
  está errada** (o que aquele recurso/efeito realmente faz).
- **Revisão de erros** — refaz só as questões erradas/em branco da última sessão,
  ou revisa os erros na tela de resultado com a explicação de cada alternativa.
- **Embaralhamento** de questões e alternativas, com **seed opcional**: a mesma seed
  reproduz a mesma ordem (útil para repetir um simulado ou compartilhar com colegas).
- **Resultado por domínio** com gráfico de barras próprio (HTML/CSS, sem biblioteca).
- **Histórico e progresso** salvos no `localStorage` do navegador (nada sai da máquina).
- **Acessibilidade**: navegação por teclado (1–4 ou A–D para responder, setas para
  navegar), `aria-live`, foco visível, contraste no tema claro.
- **Tema claro fixo**, visual limpo inspirado em interfaces corporativas de aprendizagem/exame, sem copiar logotipo ou layout oficial.
- **Painel de questões** com navegação direta, estado respondida/em branco e marcação para revisão.
- **Responsivo**, 100% estático, **sem build e sem dependência externa/CDN**.

## Domínios cobertos (60 questões, 12 por domínio)

1. Identidades e governança
2. Armazenamento (Storage)
3. Computação (Compute)
4. Rede virtual
5. Monitoração e backup

## Como rodar localmente

Qualquer servidor estático serve. Com Python:

```bash
python3 -m http.server 8000
# abra http://localhost:8000
```

Também funciona abrindo o `index.html` direto no navegador, mas o servidor local é o
caminho recomendado (evita restrições de `file://` em alguns navegadores).

## Testes e validação

Requer apenas Node.js (sem `npm install` — não há dependências):

```bash
node scripts/validate-questions.js   # valida o banco de questões
node --test                          # testes da engine
node scripts/smoke.js                # sobe servidor estático e confere os arquivos
```

O CI (`.github/workflows/ci.yml`) roda os três passos a cada push e pull request.
O validador falha se houver questão sem explicação, sem explicação específica de
cada alternativa, alternativa duplicada (incluindo a correta duplicada), id
repetido ou domínio desconhecido.

## Arquitetura

```
index.html                  página única (configuração, sessão, resultado)
assets/style.css            estilos próprios, tema claro fixo
assets/questions.js         banco de questões originais (dado puro)
assets/engine.js            lógica pura: embaralhar/seed, correção, score
                            por domínio, timer, revisão — sem DOM, testável
assets/app.js               interface: telas, teclado, localStorage, gráfico
tests/engine.test.js        testes com node --test
scripts/validate-questions.js  validação do banco
scripts/smoke.js            smoke test servindo os arquivos
.github/workflows/ci.yml    CI
.github/workflows/pages.yml publicação no GitHub Pages (ver abaixo)
```

A separação é proposital: `engine.js` não conhece o DOM, então a mesma lógica que roda
no navegador é a que os testes exercitam no Node. `questions.js` e `engine.js` usam um
padrão simples que expõe global no navegador e `module.exports` no Node.

## GitHub Pages

O projeto é compatível com GitHub Pages (estático, sem build), mas a publicação **não**
está ativa só por este código existir: é preciso ativar em
**Settings → Pages → Source: GitHub Actions** no repositório. O workflow
`.github/workflows/pages.yml` já está pronto para quando isso for feito.

## Limites conhecidos

- 60 questões de múltipla escolha com uma resposta certa; o exame real também tem
  outros formatos (arrastar, estudos de caso, laboratórios), que **não** estão aqui.
- Sem conta, sem servidor e sem sincronização: histórico e progresso vivem só no
  navegador onde você estudou.
- As explicações são resumos de estudo, não substituem a documentação oficial.
- Conteúdo pode ficar desatualizado conforme os serviços evoluem; confira sempre a
  documentação atual antes da prova.

## Autor

Emerson Sales — SRE/cloud, estudando Azure (AZ-104 em preparação).
