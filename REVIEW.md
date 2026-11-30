# Revisão de design — 5 de novembro de 2026

## Resultado

Concluído o refinamento da direção existente em espresso e dourado: moldura da entrada, legendas, galeria com proporções e alinhamentos editoriais, contactos identificáveis e menu que se transforma em fechar. A imagem inicial ficou contida na largura dos telemóveis. Foram corrigidos contrastes no rodapé, contactos e subtítulos da ementa. Tipografia e imagens locais, marca, contactos, idiomas, categorias, filtros e integração Sanity foram preservados.

Sem migração, novas dependências de interface, alterações ao Studio/dataset, commits ou publicação. O Portfolio ficou sem alterações. As decisões estão em `DESIGN.md`.

## Abrir localmente

Na raiz do repositório:

```powershell
cd oxala-site
pnpm dev --port 3102
```

Abrir http://localhost:3102. Para produção local: `pnpm build`, seguido de `pnpm start --port 3102`. O frontend lê o dataset Sanity já configurado; não é necessário iniciar o Studio para consultar a ementa.

## Validação

- `pnpm build`, `pnpm lint` e `pnpm exec tsc --noEmit` passaram.
- Chrome em 320, 390, 768 e 1440 px nas três rotas (`/`, `/ementa`, `/vinhos`); sem overflow horizontal da página, imagens em falta ou erros JavaScript.
- axe WCAG A/AA e 2.1 AA nas três rotas em desktop, sem violações detetadas após as correções. Não substitui uma auditoria manual completa.
- Mudança PT/EN/FR/ES; pesquisa, estado vazio, limpeza, filtros e detalhes de vinhos; Escape e reposição de foco; menu móvel; movimento reduzido.
- Foram carregados 60 pratos e 12 vinhos reais do Sanity durante os testes, sem escrever no dataset.
- Evidências em `docs/review/`: JSON e capturas de desktop/telemóvel.

Capturas: [entrada desktop](docs/review/oxala-home-1440.png), [entrada móvel](docs/review/oxala-home-390.png), [ementa](docs/review/oxala-ementa-1440.png) e [vinhos](docs/review/oxala-vinhos-1440.png).

## Referências e limites

[Dennis Snellenberg](https://www.dennissnellenberg.com/) e [Refero](https://styles.refero.design/) informaram a composição e consistência; [Componentry](https://componentry.dev/docs), [Aceternity](https://ui.aceternity.com/) e [Morphicons](https://www.morphicons.com/) informaram os detalhes de movimento. [Manus](https://manus.im/) foi consultado como referência complementar. Todas responderam à consulta; Componentry redirecionou de `.fun` para `.dev`. A representação acessível das páginas permitiu analisar a estrutura, sem verificar todos os seus movimentos. Não se importaram componentes ou bibliotecas dessas referências.

Algumas imagens existentes do restaurante e miniaturas do Sanity têm resolução limitada. Foram preservadas, sem simular detalhe inexistente; fotografias de origem com maior resolução melhorariam a apresentação. As fontes locais existentes foram mantidas; a respetiva licença não foi auditada. Contactos e conteúdo comercial foram reutilizados, sem inventar horários ou resultados. Não foram efetuadas chamadas, reservas, emails ou alterações ao conteúdo remoto. O build mantém avisos não bloqueantes de dados Browserslist desatualizados.
