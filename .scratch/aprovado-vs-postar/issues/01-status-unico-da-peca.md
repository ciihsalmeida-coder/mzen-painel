# 01: Status único da peça

**What to build:** Uma regra só diz em que etapa cada peça está, olhando junto o calendário (link de aprovação), o card do Trello, o agendamento e o post que foi ao ar: Em produção → Com a Cilene → Com o cliente → Ajuste → Aprovada sem data → Agendada → Postada, ou Atrasada. Todas as telas passam a perguntar a essa regra em vez de cada uma fazer a sua conta.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Uma peça aprovada pelo link (ou pelas 48h) aparece como Aprovada sem data mesmo se o Trello ainda disser Aguardando cliente
- [x] Peça com agendamento futuro aparece como Agendada; com horário vencido e sem post, como Atrasada
- [x] Peça com post encontrado no Instagram ou LinkedIn (ou marcada como postada) aparece como Postada
- [x] Testes automáticos cobrem cada etapa, incluindo os casos de divergência entre Trello e calendário
