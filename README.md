# claude-passo-a-passo

Mod pessoal para o Claude Code (o plugin se chama `giovanni-kit`) que mostra o andamento do trabalho e os limites de uso sem sair da conversa.

## O que faz

- **Passo a passo:** espelha a lista de tarefas numa barra acima do prompt, com progresso geral, passo atual, contagem e tempo estimado. O painel abre sozinho quando uma tarefa com passos começa; `/passos` abre ou fecha. Sem lista, o mod monta os passos pelo tipo de trabalho.
- **Economia:** os limites de 5 horas e semanal ficam sempre visíveis, em degradê de verde a vermelho, com o horário em que zeram. Acima de 70% de contexto, aparece o aviso e o botão "Compactar agora".
- **Modo ausente:** `/fora [nota]` manda trabalhar sozinho e registrar, com a ferramenta `decisao_pendente`, as decisões que só eu posso tomar. `/voltei` desliga e mostra decisões pendentes, arquivos editados e últimos comandos.
- **Checklist de pronto:** se houve edição de código sem testes nem caso prático real, o mod pede isso antes de encerrar, uma vez por rodada.
- **Skills:** abas com as skills em uso, as não usadas e as guardadas. Se o pedido fala de vídeo, scraping ou pentest e o grupo está desligado, a faixa sugere ligar.

## Instalar e testar

```bash
claude plugin install giovanni-kit --marketplace GiovanniKA/claude-passo-a-passo
claude plugin test .
```

## Licença

MIT, veja [LICENSE](LICENSE).

Feito em conjunto com o [Claude Code](https://claude.com/claude-code), usado como ferramenta de desenvolvimento.
