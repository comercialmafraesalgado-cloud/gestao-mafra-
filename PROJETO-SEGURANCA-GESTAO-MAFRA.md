# PROJETO DE SEGURANÇA — GESTÃO MAFRA
**Documento oficial · abre toda sessão · versão 1.0 (10/09/2026)**

> Regra do projeto: a partir da Fase 0, **melhoria nova congela**. Tudo que não for fase entra na *Fila do pós-projeto* (seção 6). Uma fase por sessão, sessão limpa, tudo com prova.

---

## 1. PAINEL (estado atual — atualizar a cada sessão)

| Item | Estado |
|---|---|
| Build no ar | **144** (2026-10-22) — conserto da perda de relatórios, publicado via Netlify Drop (login mostrando "build 144") |
| Build pronto para publicar | **145** (2026-10-22) — editar mês do relatório + limpeza segura do histórico (manual, recuperável). 1307 funções · 7 suítes ✅ |
| Fase atual | **Fase 3 — Ambiente de teste CONCLUÍDA (04/12)**: banco de teste `mvqaoyzozboabjmejwvs` + site `sparkling-cupcake-e062ec.netlify.app` no ar, 100% separados da produção. Fase 2: 2FA OK (Google cobre os 3); backup externo do banco pendente. Builds 125→146 como exceções aprovadas |
| Próxima fase | **Fase 2 da integração Google — CORES POR PESSOA (via API do Google)**: a Mafra pinta cada evento por pessoa no Google (ex.: verde escuro=Márcia, azul claro=André); o iCal não carrega cor por evento, então precisa da API (colorId). Passos (~45min–1h, guiar): projeto Google Cloud → ativar Calendar API → service account + chave JSON → compartilhar as 6 agendas com o robô → secret no Supabase → atualizar a função (usar API + colorId→hex) → Test. Também pendente: **agendar a função (Cron)** p/ atualizar sozinha; pegar o iCal secreto do **Bebedouro**. Depois: Fase 4 (login novo) e Fase 5 (cofre/RLS). Laboratório: `sparkling-cupcake-e062ec.netlify.app` |
| 🔗 Endereços | **Produção:** `gestao-mafra.netlify.app` (banco `vycoezpwxawwgqdrtisy`) · **🧪 Teste (laboratório):** `sparkling-cupcake-e062ec.netlify.app` (banco `mvqaoyzozboabjmejwvs`) — **sempre mandar este link para a Mafra quando for testar** |
| Baseline de funções (validar.js) | 122 = 1187 · 123 = 1198 · 126 = 1208 · 127 = 1214 · 129 = 1256 · 130 = **1283** (nada removido) |
| Testes obrigatórios | `validar.js` ✅ · `testar-usuarios.js` ✅ · `testar-subcondominios.js` ✅ (55) · `testar-checkin-auto.js` ✅ (21) · `testar-build127.js` ✅ (44) · `testar-listas.js` ✅ (62) |
| Backup | Dropbox › *Backup Gestao Mafra* › `KIT-DE-RECUPERACAO.txt` + zips de cada build |
| Pendências de emergência (fora do projeto) | reversão de fotos pré-122 · gêmeos Kanoah ago / Varanda Botânico jul · relatório Centro Profissional ago |

### Fases

| Fase | Nome | O que sai dela | Status |
|---|---|---|---|
| 0 | Largada | Build 123 (subcondomínios) + este documento | ✅ concluída |
| 1 | Levantamento | Raio-X do banco, do login atual e das páginas públicas · regras por escrito de **quem vê o quê** (perfil × condomínio) · decisão técnica do cofre · data do Dia D | ✅ concluída (06/10) |
| 2 | Backup total e blindagem de contas | Cópia integral do banco fora do Supabase · contas do Netlify/Supabase com 2FA e donos definidos · risco zero | 🔄 2FA OK (Google cobre os 3); backup interno diário OK; **cópia externa do banco pendente** (ferramenta própria) |
| 3 | Ambiente de teste | Site de teste + banco de teste 100% separados da produção | ✅ concluída (04/12): banco `mvqaoyzozboabjmejwvs` + site `sparkling-cupcake-e062ec.netlify.app` |
| 4 | Login novo (crachá) | Login por e-mail no ambiente de teste · recuperação de senha testada com prova | ⏳ |
| 5 | O cofre (RLS) | Trancar um grupo de dados por vez · fecha com **invasão simulada: tudo zero** | ⏳ |
| 6 | O que é público | Link de agendamento e demais páginas públicas passam a falar só com a funcionária | ⏳ |
| 7 | Dia D | Virada da produção em dia de baixo movimento · plano B por escrito pronto antes | ⏳ |
| 8 | Estabilização | Remover login antigo · vigiar uma semana · 🎉 destrava a fila de melhorias | ⏳ |

---

## 2. DIÁRIO DE BORDO (mais recente em cima)

### 04/12/2026 — Google Agenda LIGADO no teste (agendas reais) + pedido das cores por pessoa
- **Edge Function publicada no Supabase de teste** (via Editor do navegador; slug ficou `bright-action` por auto-nome — funciona igual). Arquivo único (ics.mjs inlined em index.ts). Secret `GOOGLE_ICS_CONFIG` com 3 agendas reais (Mafra Gestão / Aniv. Conselheiros / Aniv. Colaboradores), cada uma com cor. Rodada pelo botão **Test** → `ok:true`, **735 eventos** gravados em `mafra:google:eventos` (618/21/96), janela -31/+120 dias. Site de teste mostra as agendas reais com as cores. ✅ Integração "só mostrar" funcionando de ponta a ponta no laboratório.
- Links #4 (Feriados — iCal incompleto + duplica o Feriados nativo do app → deixado de fora) e #5 (Bebedouro — link era o "embed", não o iCal → pendente de pegar o secreto da conta mafrabebedouro).
- Falta: **agendar** a função (Cron) pra atualizar sozinha (~15 min); hoje roda só pelo botão Test.
- **PEDIDO DA MAFRA (fase 2 da integração Google):** colorir os eventos do Google **por PESSOA** — ela pinta cada evento no Google por pessoa (verde escuro = Márcia, azul claro = André, etc.). O **iCal NÃO carrega cor por evento** → exige a **API do Google** (campo `colorId`, via `singleEvents=true`), com setup pesado (projeto Google Cloud + service account/OAuth + compartilhar cada agenda). Guardado como projeto dedicado futuro.

### 04/12/2026 — Fase 3 CONCLUÍDA: ambiente de teste no ar
- **Banco de teste:** novo projeto Supabase **FREE** em organização separada ("gestao-mafra-teste"), ref `mvqaoyzozboabjmejwvs` (≠ produção `vycoezpwxawwgqdrtisy`). Tabela `dados` criada pelo `TESTE-banco-de-dados.sql` (chave/valor/atualizado_em + grants + RLS com política aberta temporária + marca `mafra:_ambiente=teste` + aviso fictício). Corrigido bug na trava do SQL (referência a `public.dados` em banco vazio dava ERROR 42P01 → IF aninhado).
- **Site de teste:** build de TESTE gerado localmente (`NETLIFY=true BRANCH=teste` + env do teste; o `build.js` troca só o banco; **0 vestígio de produção**) e publicado via **Netlify Drop num site NOVO**: `sparkling-cupcake-e062ec.netlify.app` (build 146). App **conecta no banco de teste** (sem o aviso "banco não conectado"; dados limpos). **Produção intocada.**
- Deploy do teste é por **Netlify Drop manual** por ora (GitHub→Netlify fica para depois). O banco FREE pode **pausar** após ~1 semana sem uso (religar é rápido).
- **Próximo no laboratório:** ligar o Google Agenda (Edge Function `google-agenda` + links iCal), depois Fases 4/5 (login novo · cofre/RLS).

### 03/12/2026 — Fase 2 em andamento: 2FA confirmado + backup
- **2FA (blindagem) — OK:** o 2FA do Google **já estava ligado** (desde 08/12/2021), com passkeys. A Mafra confirmou que entra no **Netlify e no Supabase pelo login do Google** → os **três** ficam cobertos pela verificação em 2 etapas do Google. O "No 2FA" visto no Netlify era o 2FA **próprio** dele (não usado, pois o login é via Google). Follow-ups: verificar o e-mail de recuperação do Google; (opcional) revisar os 12 dispositivos com "Solicitação do Google".
- **Backup do banco:** tabela `dados` = **1370 linhas** (≈366 MB, maioria pedaços de foto; não-fotos = 311). O "Download CSV" do SQL Editor **corta em 100 linhas**, e o truque `json_agg` (tudo numa linha) **trava o navegador** pelo tamanho. Decisão: a **cópia EXTERNA do banco fica para depois, com ferramenta própria** (pg_dump/Supabase CLI, provavelmente junto da Fase 3). Enquanto isso, os **backups diários do Supabase** (físicos, PITR no Pro) cobrem tudo — inclusive as fotos (moram na tabela `dados`, não no Storage, então o aviso "Storage objects not included" não afeta).
- **Backup do código:** ZIP entregue à Mafra (GitHub + ZIP = 2 cópias).
- Pendências da Fase 2: cópia externa do banco (ferramenta própria); verificar e-mail de recuperação; conferir membros do Supabase (Netlify = só André/Mafra, e o plano Personal nem deixa adicionar sem upgrade).

### 27/11/2026 — Build 146: Google Agenda na Agenda da equipe (só mostrar · 1ª via)
- A pedido da Mafra (exceção aprovada; é o item 3 da fila do pós-projeto). Integração **SOMENTE LEITURA**: os eventos de **uma agenda central do Google** aparecem na Agenda da equipe, sem editar.
- **Como:** Edge Function `google-agenda` (Deno) lê o **link secreto iCal** (segredo `GOOGLE_ICS_URL`) e grava a chave `mafra:google:eventos`; o app injeta em runtime no `loadEventosRange` (mesmo encaixe de aniversários/feriados) — selo 📅 Google, cor própria, **liga/desliga** na legenda, somente leitura (clicar abre modal de leitura, nunca o editor). **Gestores de condomínio NÃO veem** (agenda interna da Mafra). O link secreto **nunca** vai ao navegador.
- **Escopo:** Semana/Cards, Mês, Dia, Lista, Kanban. **Grade** (hora a hora) fica pra depois (removida na v1 pra não quebrar). **Duas vias** (editar aqui → Google) = etapa 2, com chave de escrita guardada em segurança.
- **Provas:** `validar.js` = **1311 funções** (145 = 1307; +4, nada removido); **8 suítes ✅** incluindo `testar-google-ics.mjs` (fuso São Paulo, dia inteiro, recorrência **semanal** com UNTIL+EXDATE, CANCELLED) e 8 provas JSDOM novas (injeção read-only, toggle, gestor não vê); **screenshots** celular+PC.
- **Entregáveis:** `supabase/functions/google-agenda/{index.ts,ics.mjs}`, `GOOGLE-AGENDA-PASSO-A-PASSO.md`.
- ⚠️ **Nasce no ambiente de teste (Fase 3)**; a produção (congelada) só muda no momento combinado.
- **Revisão adversarial (3 ângulos) — pegou e corrigiu nesta sessão:** (1) a Edge Function devolvia o erro cru — numa falha de rede isso **vazaria o link secreto iCal** → agora erro genérico + log só no servidor; (2) um iCal vazio/truncado **zerava a agenda** → agora exige `END:VCALENDAR` e **nunca** sobrescreve com zero se já havia eventos, + throttle; (3) o leitor iCal passou a tratar **eventos de vários dias**, **mensal dia 29/30/31** (pula meses curtos), degradar regras "2ª terça" (não inventa data), **ocorrência remarcada** (RECURRENCE-ID, sem duplicar) e **DURATION**. 6 provas novas no `testar-google-ics.mjs`; front-end: data escapada no modal + `evChip` blindado. Suíte segue 8/8 ✅, 1311 funções.
- **Melhoria B (a pedido da Mafra, 03/12):** passou a aceitar **VÁRIAS agendas** do Google, cada uma com **nome e cor** e um **liga/desliga próprio** na legenda (config `GOOGLE_ICS_CONFIG`; a Edge Function mantém o último bom **por agenda** se uma falhar; nome/cor validados contra injeção). Suíte 8/8 ✅, **1315 funções**; screenshots atualizados (📅 Contato azul + 📅 Pessoal laranja).

### 22/10/2026 — Fase 3 (código): build.js separa teste de produção, à prova de falhas
- Objetivo da Fase 3: site de teste + banco de teste 100% separados. Esta sessão adiantou a **parte de código** (não toca na produção).
- `build.js` reescrito: **produção** (branch `main` / build local) usa **sempre** o banco fixo do código e **ignora** variáveis de ambiente → não dá para repontar por engano. **Qualquer outra branch** (ex.: `teste`) é **obrigada** a ter `SUPABASE_URL`/`SUPABASE_KEY` próprios; se faltarem **ou** apontarem para a produção, o build **ABORTA** (exit 1, nada publicado). Conferência pós-troca garante que o `replace` realmente aconteceu. A troca é só no artefato de `dist/` (o repositório segue com os valores de produção).
- Provas: 4 cenários rodados (produção · teste-ok · teste-sem-env→aborta · teste-aponta-prod→aborta); no `dist` de **teste** a URL e a chave de produção aparecem **0 vezes**; 7 suítes ✅, **1307 funções** (nada removido). Produção intocada — **não** incrementei a versão (nada muda para o usuário de produção; e o projeto congela releases de produção até o Dia D).
- Entregáveis: `TESTE-banco-de-dados.sql` (tabela do banco de teste = `chave`/`valor`/`atualizado_em`; RLS ligado + política aberta **temporária** como a produção de hoje, trocada na Fase 5) e `FASE-3-PASSO-A-PASSO.md` (passo a passo da Mafra: projeto Supabase de teste → SQL → site Netlify na branch `teste` + variáveis).
- Falta (com o OK da Mafra): criar a branch **`teste`** no GitHub; a Mafra cria o projeto Supabase de teste e o site Netlify de teste e põe as 2 variáveis.
- **Revisão adversarial de segurança (5 ângulos independentes) — pegou um bug CRÍTICO antes de publicar:** no Netlify, `CONTEXT="production"` é **por-SITE** (confirmado na doc oficial), e a "branch de produção" do site de teste seria a `teste` → o site de teste chegaria com `CONTEXT=production` e minha lógica antiga teria publicado as **credenciais de produção** no site de teste. (Meu teste empírico anterior só passou porque rodei sem `CONTEXT`.) **Corrigido:** `build.js` agora decide produção por sinal **positivo** (`NETLIFY==='true' ? branch==='main' : build local`), **ignora `CONTEXT`**, compara banco por **host normalizado** (pega barra final/maiúsculas), exige 1 atribuição, usa `replace` com callback (não interpreta `$`) e faz **conferência final de resíduo** (aborta se sobrar qualquer credencial de produção no artefato de teste). Também blindei o SQL (trava que aborta se rodado na produção + grants + comentário na política). Re-testados 8 cenários (inclui o crítico `NETLIFY=true/branch=teste/CONTEXT=production` → agora vai para o banco de teste); 0 resíduo de produção no dist de teste; 7 suítes ✅, 1307 funções.
- **Follow-up anotado para a Fase 7 (Dia D):** quando a PRODUÇÃO migrar para GitHub-connected, os *deploy previews* / *branch deploys* do site de produção (branch ≠ main) cairão no ramo de teste e **abortarão** se o site de produção não tiver variáveis de teste — é fail-safe (nunca vaza produção), mas para não quebrar previews: desligar previews no site de produção **ou** pôr variáveis de teste nele. Não afeta nada hoje (produção é Netlify Drop manual).

### 22/10/2026 — Build 145: editar mês do relatório + limpeza segura do histórico
- Contexto: relatórios de set/out apareciam com mês errado (Agosto em vez de Setembro). Confirmado via SQL que **nada tinha sumido** — era só rótulo de mês. Corrigidos à mão no Supabase (Le Monde Parc e o rascunho do Centro Profissional → 2026-09), pelo ID, sem tocar no agosto de verdade.
- Build 144 **publicado** (Netlify Drop, build no ar confirmado) — a perda por atropelo está estancada. O repositório **não estava** ligado ao Netlify (deploy manual por drag).
- Build 145 construído a pedido da Mafra:
  - **Editar mês** no editor do relatório (campo "Mês de referência") — corrige mês errado sem SQL.
  - **Limpar histórico antigo** (manual, só master): guarda relatórios com +2 anos marcando `arquivadoHistorico` (NÃO apaga; esconde do dia a dia; recuperável pelo botão "Ver histórico antigo" com ♻️ Restaurar). Avisa a Bianca.
- Dimensionamento: banco = 340 MB de relatórios/fotos (8 GB no Pro) → 2 anos cabem com folga; limpeza é só organização, não necessidade de espaço.
- Provas: `validar.js` = **1307** (144 = 1304; nada removido); 7 suítes ✅; 7 provas novas em `testar-usuarios.js`; screenshots (celular + PC). Entregável: `LEIA-ME-BUILD-145.md`.

### 13/10/2026 — Build 144 (emergência): conserto da perda de relatórios do mês vigente
- Reclamação: relatórios do mês vigente sumindo de novo; ao restaurar a fotografia, "mudou o mês" e as fotos não vieram todas.
- Causa raiz (prova no código): `storeGet` (`_nucleo.js:721-737`) caía para a cópia LOCAL quando a leitura do Supabase falhava/voltava vazia, e `saveRelatorios` (`:2019`) gravava por cima — derrubando relatórios do mês que só existiam no servidor. A mescla do build 122 não protegia porque a "releitura fresca" era esse mesmo `storeGet`.
- Conserto (build 144): (1) `_storeGetNuvem` distingue "servidor respondeu" de "servidor indisponível"; (2) `saveRelatorios` ABORTA (não grava) quando não confirma o servidor + trava de encolhimento; (3) `restaurarSnapshotRel` virou ADITIVA (traz o que falta sem remover os atuais). Nada visual (sem screenshot).
- Provas: `validar.js` = **1304** funções (143 = 1303; nada removido); 7 suítes ✅; 4 provas novas em `testar-usuarios.js` (restauração aditiva, abortar sem servidor, lista intacta, aviso). Entregáveis gerados (site zip 12 arquivos + index.html). Guias: `LEIA-ME-BUILD-144.md`, `RECUPERAR-RELATORIOS.md`.
- Pendente com a Mafra: publicar o build 144 e recuperar as fotos pelos aparelhos (resgate ♻️) / backup do Supabase.

### 06/10/2026 — Fase 1: raio-X do código (Levantamento)
- Kit colocado no GitHub (`comercialmafraesalgado-cloud/gestao-mafra-`, commit "build 143: ponto de partida"); `node build.js` + 7 suítes ✅; 1303 funções.
- **Raio-X de segurança do código** (sem mudar nada em produção): varredura em 5 frentes + verificação adversarial. **26 achados; 16 altos, todos confirmados (0 refutados).** Entregável: `FASE-1-LEVANTAMENTO.md`.
- Risco-raiz: chave pública no site + navegador fala direto com o banco. **RLS está LIGADO, mas com política aberta ao anônimo** (por isso o app funciona sem login) — na prática a tabela segue acessível a quem tiver a chave; conserto = fechar a política por condomínio (Fase 5). Senhas em texto puro e iguais no código. Crachá de sessão forjável (entra como master sem senha). Páginas públicas (agendar/#ag=/vistoria) leem/gravam produção e vazam dado pessoal (LGPD). Filtro por condomínio só na tela. Funções de IA disparáveis por qualquer um (custo).
- **Respostas da Mafra (contas):** RLS ligado (política a confirmar); **2FA desligado** nas 3 contas; **sem backup externo** hoje; sem terceiros com acesso (só a empresa); bucket `gravacoes` provavelmente público; e-mails da equipe existem (deixados para a Fase 4).
- **Regras "quem vê o quê" decididas:** master NÃO vê agenda só de gestor; grupos Le Monde/Trio — gestor vê só o seu grupo (as sub-unidades dele).
- ✅ **Fase 1 CONCLUÍDA.** Entregável `FASE-1-LEVANTAMENTO.md`. Follow-ups menores (política de RLS, bucket) entram nas Fases 5/6.
- Iniciada a **Fase 2** (backup + 2FA): guia `FASE-2-BACKUP-E-BLINDAGEM.md` entregue à Mafra; ZIP do código gerado. Plano da Fase 3 em `FASE-3-AMBIENTE-DE-TESTE.md`. Dia D: a Mafra pediu o mais breve possível (marca-se após a Fase 5 provada).

### 06/10/2026 — Passagem para o Claude Code
- Kit entregue: pasta `gestao-mafra` com `CLAUDE.md` (regras e contexto), `COMECE-AQUI.md`, `PROMPT-INICIAL.md` (versão A: builds; versão B: Fase 1), módulos do build 143, site-apoio, testes, documento oficial e cronograma.
- Próximo passo: abrir a pasta no Claude Code e colar a Versão B do prompt para a Fase 1 (Levantamento).

### 02/10/2026 — Build 143
- Tarefas recorrentes: status próprio por ocorrência (`recFeitos` por data); projeção da semana seguinte nasce planejada; ✓ conclui só o dia; ↩ reabre. Suíte `testar-recorrencia.js` (9 provas).

### 19/09/2026 — Builds 140 a 142
- 140 toque confiável no iPhone (etapas e bolinhas) · 141 fim do zoom do iPhone (campos 16px no celular) · 142 Kanban: coluna Concluídos, Atrasados só sem finalizar.

### 18–19/09/2026 — Builds 131 a 139 (ajustes de celular, ícone e listas)
- 131 Lívia dentro do menu · 132/133 manifest e ícone embutidos (rede de segurança) · 134 área segura do iPhone · 135 foto de perfil pela galeria · 136 listas: cada um vê só as suas; tarefa atribuída aparece sozinha · 137 lateral vertical no celular · 138 telas separadas no celular (menu → lista → tarefa) · 139 etapas com linha clicável e anotação com modo leitura/edição.
- Publicação: descoberta que o arraste de pasta e o zip não subiam tudo do computador da Mafra; o que funciona é "browse files to upload" + Ctrl + A nos 12 arquivos. Conferência: /manifest.json e /apple-touch-icon.png abrindo.
- Fila do pós-projeto: upload de vídeo direto pelo app (Drive/YouTube não listado).

### 17/09/2026 — Build 130 (Listas: opções rápidas + lembretes; visual)
- Calendário/Semana em grade por horário (`renderCalSemanaGrade`), alternador Cards | Grade; Tarefas/Mês em calendário em grade; período personalizado em cartões por dia; Listas enquadradas no celular; título da aba sem contador "(n)"; sino de conclusão mais alto e com timbre de sino.
- 129 publicado pela Mafra no mesmo dia. Pedido: data e demais informações na hora de criar. 130: ícones 📅 ⏰ 🔁 na barra de adicionar; campo Lembrete (data e hora) com aviso no sino ao abrir o app (`_liChecarLembretes` no login/visibilidade); toque de conclusão (sino) e tique nas etapas com botão 🔔/🔕. Detalhe da tarefa como painel lateral (To Do) no computador, modal no celular; "Adicionar arquivo" (fotos comprimidas; outros até 1,5 MB). Semana ⇄ Listas espelhadas sem cópia: tarefas da agenda semanal aparecem nas Listas (vista "Semana (agenda)", Meu Dia, Planejado, Importante) e concluem nos dois lugares; tarefas de lista aparecem na Semana (no dia, ou no quadro "Das listas · sem data"), com bolinha para concluir. Funções 1256 → 1275; suíte de listas 55 provas.

### 17/09/2026 — Build 129 (exceção aprovada: Tarefas estilo To Do)
- Módulo novo `aba_listas.js`: aba Tarefas com alternador Semana | Listas. Listas por pessoa com compartilhamento, tarefas com etapas (x de y), importante, data, repetição, anotações, atribuição; vistas Meu Dia / Importante / Planejado / Atribuído a mim; Concluída recolhida. Armazenamento próprio (`mafra:listas:index`, `mafra:lista:<id>`); agenda semanal intocada (regra da Mafra: não apagar nada preenchido). Tarefa com data aparece como lembrete na agenda semanal.
- Aba "Agenda" renomeada para "Tarefas" (no 128).
- Suíte `testar-listas.js` (29 provas). Funções 1214 → 1256.

### 17/09/2026 — Builds 127 e 128 (correções pedidas pela Mafra)
- **128:** página de Registros do relatório em grade de 2 colunas com fotos de altura única (230px); antes/depois em linha inteira; foto única divide a linha com o próximo registro; extras como cartões "foto adicional"; empacotamento sem buraco (`_regEmpacotar`). Conferido em screenshot Chromium.
- Relatório Gerencial: "em reforma" não soma mais no total de unidades (rosca = ocupadas × vazias; reforma informativa). Bug relatado no Le Monde Avenue (46 + 1 = 47).
- Calendário: gestores ganharam agenda própria (`agendaOwners()`/`ehAgendavel()` no núcleo). Gestor salva evento sem equipe Mafra; equipe pode convidar gestores (seção "Gestores dos condomínios"). Excluir/finalizar/editar alcança as agendas dos gestores.
- Regra de visão da agenda (`eventoVisivelPara`): gestor vê só o dele, o que foi convidado e assembleias do(s) condomínio(s) dele; equipe Mafra (inclusive master) vê a agenda da Mafra + eventos com alguém da Mafra; evento só de gestor não aparece para a Mafra. Decisão da Mafra: master não quer ver agenda só de gestor.
- Gestores do mesmo grupo (gerente + administrativos do Le Monde/Trio) formam um time na agenda (`gestoresDoMesmoGrupo`): veem a agenda uns dos outros e se convidam ("Sua equipe").
- Suíte `testar-build127.js` (33 provas). Funções 1208 → 1214.
- Publicação: em 16/09 o manifest.json do site estava 404 (deploys subiram só o index) → Android criava atalho "N". Zip do site agora vem com a pasta `SUBIR-ESTA-PASTA-NO-NETLIFY`; publicar por "choose a folder". Conector Netlify religado ao login do André (time comercial-mafraesalgado); deploy pelo Claude bloqueado por rede (403), publicação segue manual.

### 16/09/2026 — Build 123 no ar · builds 125 e 126 (exceção aprovada)
- Build 123 confirmado em produção (print do Gerenciar com as opções ⭐).
- Bug: as opções ⭐ dentro do select de condomínio não selecionavam (celular e computador). **Build 125:** campo próprio "Acesso a grupo completo" no cadastro de gestor; gestor de grupo escolhe o subcondomínio ao preencher relatório (regra: relatório é sempre um por sub). O 124 foi substituído pelo 125.
- **Exceção ao congelamento, aprovada pela Mafra:** check-in assistido por GPS. **Build 126:** oferta de check-in ao abrir o app dentro do raio calibrado (Le Monde/Trio → escolhe o sub; sede → Escritório Mafra), lembrete de check-out (em destaque se longe do local), fechamento automático em 24h com marca "auto 24h" nas Métricas. Suíte nova `testar-checkin-auto.js` (21 provas, GPS simulado). Funções 1199 → 1208.
- Público do assistente: síndicos operacionais e BPO. Gestores/helpdesk/master não recebem.
- Cronograma entregue em imagem com previsão de tempo por fase (11 sessões, ~18h, 5–6 semanas).

### 10/09/2026 — Fase 0 (sessão 1)
- Base recebida: `gestao-mafra-modulos.zip` + `gestao-mafra-site.zip` do build 122. `APP_VERSAO` conferido = build 122 (sem alerta).
- **Build 123 montado e provado.** 14 módulos editados: `_nucleo.js`, `aba_gerenciar.js`, `aba_manual.js`, `aba_procedimentos.js`, `aba_checklist.js`, `aba_calendario.js`, `aba_comunicados.js`, `aba_inicio.js`, `aba_minhas_tarefas.js`, `aba_relatorios.js`, `modulo_checkin.js`, `aba_gravacoes_ata.js`, `aba_ocorrencias.js`, `aba_vistoria.js`.
- Helpers novos no núcleo: `condominioPaiDe`, `subRotulo`, `subsCompletos`, `condVisivel`, `condOptionsAgrupadas(sel, lista)`.
- 16 selects de condomínio agrupados em `<optgroup>`; valores gravados continuam os nomes completos — **nada muda no banco**.
- Gerenciar: opção ⭐ *grupo completo* (`__grupo:Le Monde` / `__grupo:Trio`) para os logins do comercial.
- 3 bugs corrigidos: gestor de grupo invisível no Manual/Procedimentos/Checklist (formato `›` × espaço); editar gestor perdia `condominios`; cards duplicados (pai + subs) em Procedimentos e Checklist.
- Suíte nova `testar-subcondominios.js` (51 provas) — todas passaram. `validar.js` e `testar-usuarios.js` seguem ✅.
- Funções: 1187 → 1198 (nada removido).
- Observação: o arquivo **MODELO_PROJETO_SEGURANCA_REPLICAVEL.md não veio anexado** nesta sessão; este documento foi montado com o cronograma já aprovado (9 fases). Anexar o MODELO na próxima sessão para alinhar o formato, se houver diferença.

### 10/09/2026 — Build 122 confirmado em produção
- Print do Gerenciar da Bianca mostrando "versão 2026-09-04 · build 122". Fase 0 liberada.

### 04/09/2026 — Build 122 (emergência)
- Três cadeados: mescla antes de gravar (`_relMesclarListas`), regra de ouro das fotos (`_relGravarFotosDe`), exclusão reversível (lixeira `mafra:lixeira:*`). Resgate automático de fotos (`_relResgateLocal`). Ferramentas `resgate-relatorios.html` e `diagnostico-fotos.html`.
- Subcondomínios renumerados para o build 123.

---

## 3. CHECKLIST — TODA ENTREGA DE BUILD
- [ ] `APP_VERSAO` do arquivo recebido conferido (alerta se for mais velho que o build atual)
- [ ] Edições por script Python: `assert count==1`, aspas triplas, `\uXXXX` para unicode
- [ ] `node --check` em cada módulo editado
- [ ] `APP_VERSAO` incrementado em `_nucleo.js` (`"AAAA-MM-DD · build N"`)
- [ ] `node montar.js`
- [ ] `node validar.js` → "✅ tudo passou"
- [ ] `node testar-usuarios.js` → "✅ tudo passou"
- [ ] `node testar-subcondominios.js` → "✅ tudo passou" (a partir do 123)
- [ ] `node testar-checkin-auto.js` → "✅ tudo passou" (a partir do 126)
- [ ] Contagem de funções ≥ baseline do build anterior (nunca diminui)
- [ ] Provas JSDOM específicas do que mudou
- [ ] 3 entregáveis: `gestao-mafra-site.zip` · `index.html` · `gestao-mafra-modulos.zip`
- [ ] LEIA-ME do build dentro do zip · diário de bordo atualizado

## 4. CHECKLIST — PUBLICAÇÃO (Mafra / Bianca)
- [ ] Zip do build guardado na pasta *Backup Gestao Mafra* (Dropbox) **antes** de publicar
- [ ] Arquivos de apoio (sw.js, manifest, ícones, capa, agendar.html) conferidos com os do site no ar
- [ ] Pasta inteira arrastada no Netlify (site gestao-mafra) → "Published"
- [ ] PWA fechado e reaberto / reinstalado no celular
- [ ] Login mostra a versão nova
- [ ] Bianca abre *Gerenciar → Saúde do sistema*: sem alarme
- [ ] Um teste rápido do que mudou (no 123: abrir Procedimentos → card Le Monde → Parc → Voltar)
- [ ] Deu errado? Netlify → Deploys → deploy anterior → *Publish deploy* (dados não são tocados)

## 5. CHECKLIST — ABERTURA DE SESSÃO
- [ ] Conversa nova no projeto
- [ ] Anexar `gestao-mafra-modulos.zip` do último build entregue (+ site.zip se for publicar)
- [ ] Escrever o nome da fase ("Fase 1")
- [ ] Ler o Painel (seção 1) e o último dia do Diário (seção 2)
- [ ] Nada de melhoria nova: se surgir, vai para a seção 6

---

## 6. FILA DO PÓS-PROJETO (melhorias congeladas)
| # | Pedido | Origem | Data |
|---|---|---|---|
| 1 | Limpeza automática da lixeira (`mafra:lixeira:*`) com prazo de retenção | build 122 | 04/09 |
| 2 | Aba Condôminos nativa (hoje HTML avulso, 3.267 contatos) | memória do projeto | — |
| 3 | Sincronização Google Calendar — **passo 1 "só mostrar" FEITO no código (build 146), a ligar no teste**; passo 2 "editar nos dois" pendente | memória do projeto / Mafra 27/11 | — |
| 4 | Migração de senhas para Supabase Auth / Edge Function | vira Fase 4–5 do projeto | — |
| 5 | Abrir "Le Monde"/"Trio" como grupo também no Calendário e Relatórios (hoje só selects agrupados) | Fase 0 | 10/09 |

---

## 7. PENDÊNCIAS DE EMERGÊNCIA (correm em paralelo, não travam fases)
- Fotos destruídas antes do 122: abrir o app atualizado em **todos os aparelhos** (♻️ = foto voltando) · conferir *Database → Backups* no Supabase · extrair fotos de PDFs antigos · o que ficar 🔴 no diagnóstico é re-anexar da galeria.
- Relatório Centro Profissional (agosto): resgatar pela ferramenta ou refazer.
- Gêmeos (Kanoah agosto / Varanda Botânico julho): comparar e excluir a versão mais fraca depois que tudo estabilizar.
