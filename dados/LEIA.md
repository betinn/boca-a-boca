# Dados do jogo

## frases.json

O banco de frases, fonte única para o servidor (embutido no binário) e para o cliente.

```json
{ "curtas": ["o ja2caré ven1deu pas3tel na 4lua"], "longas": ["..."] }
```

- `curtas`: 4 cortes marcados, para salas de 3 a 6 pessoas (4 ou 5 pedaços).
- `longas`: 6 cortes marcados, para salas de 7 e 8 pessoas (6 ou 7 pedaços).
- O número dentro da frase marca um corte e a sua importância. Com `p` pedaços valem os cortes de 1 a `p - 1`; os outros números só somem.
- Quantidade de pedaços numa sala de `n` pessoas: 4 até 5 pessoas, `n - 1` acima.
- Os cortes são feitos à mão, pelo som. Nunca separar nh, lh, ch, rr, ss, qu, gu. Nenhum pedaço começa com ç, nem com r ou s que estavam entre vogais, nem termina em "ce" ou "ci" soltos.
- Cada lista precisa de pelo menos 3 frases por pessoa da maior sala que a usa: 18 curtas e 24 longas.

## vetores-regras.json

Casos de teste gerados pelo código JavaScript original. Os testes em Rust e em JavaScript usam os mesmos.

- `pontuacao`: `{ frase, palpite, certas, total, marcadas, palavras }`. `palavras` é o palpite limpo (sem acento, maiúscula ou pontuação), `marcadas` diz quais delas valeram ponto, `certas` quantas valeram e `total` quantas palavras a frase tem.
- `cortes`: `{ marcada, p, texto, pedacos }`. `texto` é a frase sem os números e `pedacos` ela cortada em `p`.

Quem mudar `frases.json` só precisa mexer aqui se a regra de corte mudar: os vetores trazem as próprias frases.
