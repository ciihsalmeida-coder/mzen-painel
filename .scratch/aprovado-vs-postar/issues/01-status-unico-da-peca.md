# 01: Status único da peça

**What to build:** Uma regra só diz em que etapa cada peça está, olhando junto o calendário (link de aprovação), o card do Trello, o agendamento e o post que foi ao ar: Em produção → Com a Cilene → Com o cliente → Ajuste → Aprovada sem data → Agendada → Postada, ou Atrasada. Todas as telas passam a perguntar a essa regra em vez de cada uma fazer a sua conta.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Uma peça aprovada pelo link (ou pelas 48h) aparece como Aprovada sem data mesmo se o Trello ainda disser Aguardando cliente
- [ ] Peça com agendamento futuro aparece como Agendada; com horário vencido e sem post, como Atrasada
- [ ] Peça com post encontrado no Instagram ou LinkedIn (ou marcada como postada) aparece como Postada
- [ ] Testes automáticos cobrem cada etapa, incluindo os casos de divergência entre Trello e calendário
