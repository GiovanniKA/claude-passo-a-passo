# claude-passo-a-passo

Mod pessoal para o Claude Code (o plugin se chama `giovanni-kit`) que mostra o andamento do trabalho e os limites de uso sem sair da conversa.

## O que faz

- **Passo a passo:** espelha a lista de tarefas numa barra acima do prompt, com progresso, passo atual e tempo estimado. O painel abre sozinho quando uma tarefa com passos começa, e `/passos` abre ou fecha.
- **Economia:** os limites de 5 horas e semanal ficam à vista, de verde a vermelho, com a hora em que zeram. Acima de 70% de contexto, aparece um aviso e o botão "Compactar agora".
- **Modo ausente:** `/fora [nota]` manda trabalhar sozinho e anotar o que depende de você. `/voltei` desliga e mostra as decisões pendentes, os arquivos editados e os últimos comandos.
- **Checklist de pronto:** se houve edição de código sem teste nem caso real rodado, o mod pede isso antes de encerrar.
- **Skills:** abas com as skills em uso, as não usadas e as guardadas.

## Instalar e testar

```bash
claude plugin install giovanni-kit --marketplace GiovanniKA/claude-passo-a-passo
claude plugin test .
```

## Licença

MIT, veja [LICENSE](LICENSE).

Feito em conjunto com o [Claude Code](https://claude.com/claude-code), usado como ferramenta de desenvolvimento.
