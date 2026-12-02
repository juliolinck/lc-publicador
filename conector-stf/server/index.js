#!/usr/bin/env node
// Servidor MCP (stdio) do conector de jurisprudência do STF.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { BASES, diagnostico, inteiroTeor, obterDocumento, pesquisar } from './stf.js';

const servidor = new McpServer({ name: 'stf-jurisprudencia', version: '1.0.0' });

const data = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD')
  .optional();

function responder(fn) {
  return async (args) => {
    try {
      const r = await fn(args);
      return { content: [{ type: 'text', text: JSON.stringify(r, null, 2) }] };
    } catch (e) {
      return { isError: true, content: [{ type: 'text', text: `Erro: ${e.message}` }] };
    }
  };
}

servidor.registerTool(
  'stf_pesquisar',
  {
    title: 'Pesquisar jurisprudência do STF',
    description:
      'Pesquisa no portal oficial de jurisprudência do Supremo Tribunal Federal (jurisprudencia.stf.jus.br). ' +
      'Aceita a sintaxe do portal nos termos: aspas para expressão exata, AND, OR, NOT, parênteses e curinga *. ' +
      'Devolve, para cada julgado, classe e número, relator, órgão julgador, datas de julgamento e publicação, ementa ou decisão, ' +
      'tese (quando houver), link oficial e endereço do inteiro teor. Textos longos vêm cortados; use stf_obter_documento para a íntegra ' +
      'da ementa e stf_inteiro_teor para o acórdão completo. Ao citar, informe tribunal, órgão julgador, classe, número, relator e data de julgamento.',
    inputSchema: {
      termos: z.string().optional().describe('Termos de pesquisa, na sintaxe do portal. Ex.: "coisa julgada" AND "relação jurídica tributária de trato continuado"'),
      base: z
        .enum(BASES)
        .optional()
        .describe('Base do portal: acordaos, decisoes (monocráticas), sumulas, repercussao-geral, informativos. Omitida, pesquisa em todas.'),
      relator: z.string().optional().describe('Nome do relator. Ex.: Gilmar Mendes'),
      orgao_julgador: z.string().optional().describe('Ex.: Tribunal Pleno, Primeira Turma, Segunda Turma'),
      classe: z.string().optional().describe('Sigla da classe. Ex.: RE, ARE, ADI, ADC, ADPF, HC, RHC, MS, Rcl'),
      numero_processo: z.string().optional().describe('Número do processo no STF, sem pontos. Ex.: 949297'),
      uf: z.string().length(2).optional().describe('UF de procedência. Ex.: RS'),
      data_julgamento_inicio: data.describe('Julgamento a partir de (AAAA-MM-DD)'),
      data_julgamento_fim: data.describe('Julgamento até (AAAA-MM-DD)'),
      data_publicacao_inicio: data.describe('Publicação a partir de (AAAA-MM-DD)'),
      data_publicacao_fim: data.describe('Publicação até (AAAA-MM-DD)'),
      ordenar: z.enum(['relevancia', 'recentes', 'antigos']).optional().describe('Padrão: relevancia'),
      pagina: z.number().int().min(1).optional().describe('Página de resultados, a partir de 1'),
      tamanho: z.number().int().min(1).max(50).optional().describe('Resultados por página (padrão 10, máximo 50)'),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  responder(pesquisar)
);

servidor.registerTool(
  'stf_obter_documento',
  {
    title: 'Obter julgado do STF',
    description:
      'Recupera um julgado pelo identificador devolvido em stf_pesquisar (campo id, ex.: sjur521661), com ementa, decisão, tese, ' +
      'indexação e dados de publicação sem cortes.',
    inputSchema: { id: z.string().min(1).describe('Identificador do documento no portal (ex.: sjur521661)') },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  responder(({ id }) => obterDocumento(id))
);

servidor.registerTool(
  'stf_inteiro_teor',
  {
    title: 'Ler inteiro teor no STF',
    description:
      'Baixa o inteiro teor (PDF) de um acórdão do STF e devolve o texto, por páginas. Informe a URL do campo inteiro_teor_url ' +
      'ou o idDocumento. Acórdãos longos vêm em partes: repita a chamada com inicio igual ao fim da parte anterior enquanto ha_mais for true.',
    inputSchema: {
      url: z.string().url().optional().describe('URL do inteiro teor, do domínio stf.jus.br'),
      id_documento: z.string().optional().describe('Valor do parâmetro idDocumento do portal'),
      inicio: z.number().int().min(0).optional().describe('Posição inicial do trecho, em caracteres (padrão 0)'),
      max_caracteres: z.number().int().min(1000).max(100000).optional().describe('Tamanho do trecho (padrão 30000)'),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  responder(inteiroTeor)
);

servidor.registerTool(
  'stf_diagnostico',
  {
    title: 'Diagnóstico do conector STF',
    description:
      'Testa o acesso ao portal do STF e lista os campos que ele devolve. Use quando as pesquisas falharem ou vierem sem ementa, ' +
      'para verificar se o portal mudou o formato.',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  responder(diagnostico)
);

await servidor.connect(new StdioServerTransport());
