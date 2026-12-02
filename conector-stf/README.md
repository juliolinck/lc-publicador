# Conector STF Jurisprudência

Conector MCP próprio que liga o Claude ao portal oficial de jurisprudência do Supremo Tribunal Federal (jurisprudencia.stf.jus.br). Roda no seu computador, dentro do Claude Desktop, e consulta o portal diretamente, sem intermediários.

## Ferramentas

a) stf_pesquisar: pesquisa com a sintaxe do portal (aspas, AND, OR, NOT, curinga) e filtros por base (acórdãos, decisões monocráticas, súmulas, repercussão geral, informativos), relator, órgão julgador, classe, número do processo, UF, datas de julgamento e de publicação, ordenação e paginação.

b) stf_obter_documento: devolve o julgado completo a partir do identificador (ex.: sjur521661).

c) stf_inteiro_teor: baixa o PDF do acórdão e devolve o texto por páginas, em partes, para acórdãos longos.

d) stf_diagnostico: testa o acesso e lista os campos que o portal devolve, para identificar mudanças de formato.

## Instalação no Claude Desktop

a) Instale o Claude Desktop (claude.ai/download), se ainda não tiver.

b) Baixe o arquivo stf-jurisprudencia.mcpb.

c) Dê dois cliques no arquivo, ou arraste-o para a janela do Claude Desktop, e confirme a instalação. O Claude Desktop já traz o Node.js necessário.

d) Em uma conversa nova, peça, por exemplo: "use o conector do STF para pesquisar acórdãos do Tribunal Pleno sobre coisa julgada em relação jurídica tributária de trato continuado, julgados a partir de 2023". Na primeira vez, rode também "execute o stf_diagnostico" para confirmar o acesso.

## Instalação no Claude Code (alternativa)

Com Node.js 18 ou superior instalado, dentro desta pasta: `npm install` e depois `claude mcp add stf -- node /caminho/para/conector-stf/server/index.js`.

## Gerar o pacote .mcpb

Com Node.js 18 ou superior, dentro desta pasta: `npm ci` e depois `npm run pacote`. O script (scripts/empacotar.mjs) instala apenas as dependências de produção em pasta temporária, valida o manifest e gera stf-jurisprudencia.mcpb com a CLI oficial @anthropic-ai/mcpb, versão fixada. `npm test` roda os testes, que não acessam o portal.

## Limitações

a) O STF não publica API documentada. O conector usa o endpoint interno do portal (POST /api/search/search). Se o STF mudar o formato, a pesquisa pode falhar ou vir sem ementa; o stf_diagnostico mostra os campos atuais para ajuste do código (server/stf.js).

b) O portal pode exigir verificação anti-robô ou recusar acesso de fora do Brasil. O conector avisa quando isso ocorre.

c) Resultado vazio não prova inexistência de julgado. Confira o link oficial antes de citar.

d) O conector funciona no Claude Desktop e no Claude Code instalados no computador. Não aparece no claude.ai pelo navegador nem no aplicativo de celular, porque roda localmente.

e) O acesso real ao portal do STF ainda não foi testado. O ambiente em que o conector foi desenvolvido não alcança jurisprudencia.stf.jus.br. Os nomes de campos do índice foram levantados do funcionamento do portal e precisam ser confirmados com o stf_diagnostico na primeira execução.
