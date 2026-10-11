# ADR 0003 — Sem autenticação

**Status:** aceito · 2026-08-17

> **Nota · 2026-10-08:** desde o [ADR 0008](0008-somente-api-sem-banco.md) não existe banco de dados; as menções a tabelas abaixo descrevem o modelo da época. A decisão continua valendo.
>
> **Nota · 2026-10-10:** a seleção de `/discover` saiu do `localStorage` e foi para o endereço da página (`/discover?picks=1,2,3`): nada da seleção fica guardado no navegador, e o link compartilhável que as consequências abaixo citam passou a ser o próprio estado da página. As menções a `localStorage` abaixo descrevem o modelo da época. A decisão — sem autenticação, recomendação stateless — continua valendo.

## Contexto

A proposta original previa contas de usuário para habilitar favoritos, histórico, avaliações pessoais e recomendações personalizadas.

O ponto central: **o recommendation engine não precisa de conta.** O fluxo é "escolha 3 a 5 filmes que você gosta" → recomendações. Isso é uma seleção de sessão, não um perfil persistido. `localStorage` resolve.

O que auth custaria construir e manter:

- telas de registro, login, logout, recuperação de senha, verificação de e-mail;
- hash de senha ou integração OAuth, gestão de sessão ou JWT, refresh;
- guards, middleware de autorização, rate limiting por conta;
- tabelas `User`, `UserMovie`, `Recommendation`;
- superfície de segurança real num serviço auto-hospedado e público: enumeração de conta, força bruta, dado pessoal sob LGPD.

O que auth adicionaria ao que o projeto demonstra: quase nada. Auth é problema resolvido e visto em todo portfólio. O diferencial deste projeto é score composto, pipeline de dados e similaridade explicável — nenhum depende de identidade.

E um custo de produto que costuma passar batido: uma tela de login **antes** do conteúdo é a forma mais eficiente de garantir que o avaliador não veja o projeto.

## Decisão

Não existe autenticação. Sem login, sem sessão, sem tabela `User`, sem guard.

- **Recomendações:** stateless. `POST /recommendations` recebe a lista de ids e devolve o resultado. Nada persistido.
- **Seleção do usuário:** `localStorage`.
- **Favoritos**, se um dia existirem: `localStorage`, sem servidor.

Consequência direta em [`03-MODELO-DE-DADOS.md`](../03-MODELO-DE-DADOS.md): `User`, `UserMovie`, `Recommendation` e `MovieRating` não existem.

## Consequências

**Positivas**
- Todo visitante vê o produto imediatamente, sem barreira.
- Zero superfície de autenticação para proteger, zero dado pessoal armazenado, nenhuma obrigação de LGPD.
- Link de recomendação é compartilhável via query string.
- Fases 0–7 focadas no que diferencia o projeto.

**Negativas**
- Sem preferências entre dispositivos. Aceitável: a sessão de descoberta é curta por natureza.
- Sem avaliações do próprio usuário, o que remove uma fonte de dado. Fora de escopo por consequência, registrado em [`08-ROADMAP.md`](../08-ROADMAP.md).
- `localStorage` some se o usuário limpar o navegador. Aceitável para seleção efêmera.

## Alternativa descartada

**Auth "no final, se sobrar tempo".** Rejeitada porque cria ambiguidade permanente no schema: a cada decisão de modelagem aparece a pergunta "mas se um dia tiver usuário...", e a resposta produz abstração especulativa. Decidir que **não existe** é mais valioso que deixar em aberto. Se um dia houver motivo real, entra como ADR novo revertendo este — que é exatamente o mecanismo para isso.
