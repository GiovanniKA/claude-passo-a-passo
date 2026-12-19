# claude-passo-a-passo

Mod pessoal para o Claude Code (o plugin se chama `giovanni-kit`), feito sob medida para o meu jeito de trabalhar.

## O que faz

- **Passo a passo:** espelha a lista de tarefas do Claude numa barra acima do prompt, com uma rodinha de progresso geral, o passo atual, a contagem e o tempo estimado para terminar (média dos passos já feitos vezes o que falta). Quando uma tarefa com passos começa, o painel abre sozinho à direita, com um mascote que dança enquanto o Claude trabalha. Se eu fechar, só volta no próximo plano. `/passos` ou o botão "Abrir painel" abre ou fecha. Quando o Claude não cria uma lista, o mod monta os passos sozinho pelo tipo de trabalho (lendo, editando, rodando comandos, testando). O botão "Abrir painel" fica sempre na faixa. Visual inspirado no Savvy Progress.
- **Expandir (no painel):** cartões de Economia, Skills guardadas, Modo ausente e Checklist de pronto, cada um com uma frase explicando para que serve.
- **Economia:** acima do prompt ficam sempre os limites de 5 horas e semanal, com cor em degradê (verde, amarelo, vermelho). Se uma leitura trouxer só um deles, o outro fica com o último valor conhecido (guardado entre conversas), e o painel mostra quando cada um zera. Quando o contexto passa de 70%, aparecem o aviso e o botão "Compactar agora".
- **Modo ausente:** `/fora [nota]` liga o modo. Enquanto ele está ligado, as regras entram nas instruções do Claude: trabalhar sozinho e registrar as decisões que só eu posso tomar com a ferramenta `decisao_pendente`, sem parar o trabalho. `/voltei` desliga o modo e abre um painel com as decisões pendentes, os arquivos editados e os últimos comandos.
- **Checklist de pronto:** se o Claude editou código e não rodou testes nem um caso prático real, o mod pede isso antes de ele encerrar. Pede uma vez por rodada.
- **Skills:** no painel, três abas: Em uso (as skills usadas nesta conversa, quantas vezes e quando), Não usadas (as instaladas que ainda não entraram) e Guardadas.
- **Skills guardadas:** se o pedido fala de vídeo, scraping ou pentest e o grupo está desligado, a faixa sugere ligar. No painel, cada grupo mostra para que serve e, em "Ver skills", o que cada skill faz.

## Instalar

Num terminal com o Claude Code:

```bash
claude plugin install giovanni-kit --marketplace GiovanniKA/claude-passo-a-passo
```

## Testes

```bash
claude plugin test .
```

## Licença

MIT, veja [LICENSE](LICENSE).

Feito com o [Claude Code](https://claude.com/claude-code): as decisões de produto e as regras são minhas, e o código foi escrito com a IA.
