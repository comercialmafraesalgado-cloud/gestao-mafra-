# Google Agenda na Agenda da equipe — "só mostrar" (passo a passo)
**Build 146 · a pedido da Mafra · SOMENTE LEITURA (o Google aparece aqui; editar continua no Google)**

> O que faz: os eventos das **suas agendas do Google** (uma ou **várias** — cada uma com **nome e cor próprios**) aparecem na **Agenda da equipe**, com selo (ex.: **📅 Contato**, **📅 Pessoal**) e um **liga/desliga por agenda** na legenda. Atualiza sozinho de tempos em tempos.
> **Não** altera nada no seu sistema nem na sua agenda do Google — é só exibição.
> **Onde a gente liga:** primeiro no **ambiente de teste (Fase 3)**, para provar sem risco. Só vai pra produção depois, no momento certo do projeto.

---

## ✅ O que eu (Claude) já deixei pronto no código
- **No app:** os eventos do Google entram na Agenda (visões Semana/Cards, Mês, Dia, Lista, Kanban), **só leitura**, cada agenda com **sua cor** e um **liga/desliga próprio** na legenda. Gestores de condomínio **não** veem (é a agenda interna da Mafra).
- **O "ajudante no servidor":** a função `supabase/functions/google-agenda/` lê o **link secreto iCal** e grava os eventos na chave `mafra:google:eventos`. O app só **lê** essa chave — **nunca** vê o link secreto.
- **Provas:** 8 suítes de teste ✅ (incluindo um teste só do leitor de iCal: fuso São Paulo, dia inteiro, reunião **semanal** que repete, exceções) + screenshots (computador e celular).

---

## 🟦 O que vai precisar de você (quando a gente ligar, no ambiente de teste)

### 1) Pegar o LINK SECRETO da agenda (no Google)
1. No **Google Agenda** (no computador), passe o mouse na **agenda central** que você quer mostrar → **⋮ (3 pontinhos)** → **Configurações e compartilhamento**.
2. Role até **"Integrar agenda"** → copie o **"Endereço secreto no formato iCal"** (termina em `.ics`).
3. **Guarde com cuidado** — esse link é uma chave (quem tiver ele vê essa agenda). **Não cole no chat aberto.**
4. **Para incluir várias agendas:** repita os passos 1–3 em **cada** agenda que quiser, e anote, para cada uma, o **nome** e a **cor** que você quer (ex.: Contato = azul, Pessoal = laranja).

### 2) Ligar no ambiente de teste (eu te acompanho nesta parte)
Esta parte é mais técnica (mexe no Supabase de teste). **Eu faço junto com você**, passo a passo, quando chegarmos na Fase 3. Em resumo:
- Publicar a função **`google-agenda`** no **Supabase de teste**.
- Guardar os links iCal como **segredo** (a configuração `GOOGLE_ICS_CONFIG` — a **lista** das suas agendas com nome e cor). Fica **só no servidor**.
- Programar a função para rodar **de tempos em tempos** (ex.: a cada 15 min) — pelo **agendamento (Cron)** do Supabase.

### 3) Conferir
- Abra o **site de teste** → **Agenda** → semana atual. Os eventos do Google aparecem com o selo **📅 Google**.
- Clique num deles: abre uma telinha de **leitura** (sem botão de editar) dizendo que veio do Google.
- No fim da legenda, o **"📅 Google"** liga/desliga a exibição.

---

## O que esta 1ª versão mostra (e o que fica pra depois)
- ✅ Eventos normais, de **dia inteiro** e de **vários dias**; **reuniões que se repetem** (toda semana, todo mês, etc.); horário já no fuso de **São Paulo**. (Regras raras tipo "toda 2ª terça" aparecem ao menos na 1ª vez; agenda em fuso estrangeiro não é convertida — raro numa agenda brasileira.)
- ✅ **Seguro por dentro:** o link secreto nunca aparece em mensagem de erro; e se o Google der uma resposta vazia/incompleta, a agenda **não é apagada** — mantém o que já tinha. Se **uma** agenda falhar, as outras continuam normais.
- ✅ **Várias agendas:** cada uma com **nome e cor** e um **liga/desliga próprio** — dá pra esconder uma e deixar a outra.
- ⏳ **Ainda não** na visão **"Grade"** (a de hora em hora) — aparece nas outras visões; entra depois.
- ⏳ **Editar daqui no Google** (duas vias) é a **etapa 2**, separada, com a chave de escrita guardada com segurança.

> Lembrete do projeto: isto é uma **melhoria** e foi feita como exceção aprovada por você. Ela **nasce no teste**; a produção só muda no momento combinado.
