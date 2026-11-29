// Cliente do portal de jurisprudência do STF (jurisprudencia.stf.jus.br).
//
// O STF não publica API documentada. O portal usa internamente o endpoint
// POST /api/search/search, que recebe consultas no formato Elasticsearch.
// Os nomes de campos abaixo foram levantados do funcionamento do portal e
// podem mudar sem aviso. Por isso o código usa alternativas para cada campo
// e a ferramenta "stf_diagnostico" mostra os campos que o portal devolve.

const ORIGEM = 'https://jurisprudencia.stf.jus.br';
const URL_BUSCA = `${ORIGEM}/api/search/search`;
const TIMEOUT_MS = 45000;

const CABECALHOS_BASE = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'Accept-Language': 'pt-BR,pt;q=0.9',
};

// Campos de texto pesquisados quando o usuário informa termos livres.
export const CAMPOS_TEXTO = [
  'ementa_texto^3',
  'decisao_texto^2',
  'acordao_ata',
  'documental_tese_texto^2',
  'documental_tese_tema_texto',
  'documental_indexacao_texto',
  'documental_legislacao_citada_texto',
  'documental_jurisprudencia_citada_texto',
  'documental_doutrina_texto',
  'documental_observacao_texto',
  'titulo',
];

// Alternativas de nome para cada filtro. Basta que uma delas exista no índice.
const CAMPOS_FILTRO = {
  relator: ['relator_processo_nome', 'ministro_facet', 'relator_acordao_nome'],
  orgao_julgador: ['orgao_julgador', 'orgao_julgador_facet'],
  classe: [
    'processo_classe_processual_unificada_classe_sigla',
    'processo_classe_processual_unificada_extenso',
    'classe_sigla',
  ],
  uf: ['procedencia_geografica_uf_sigla', 'procedencia_geografica_uf_extenso'],
  data_julgamento: ['julgamento_data'],
  data_publicacao: ['publicacao_data', 'dje_data'],
  base: ['base', 'base.keyword'],
};

export const BASES = ['acordaos', 'decisoes', 'sumulas', 'repercussao-geral', 'informativos'];

// ---------------------------------------------------------------------------
// HTTP com cookies mínimos (o portal pode exigir cookie de sessão).

const cookies = new Map();
let aquecido = false;

function guardarCookies(resp) {
  const lista = typeof resp.headers.getSetCookie === 'function' ? resp.headers.getSetCookie() : [];
  for (const c of lista) {
    const par = c.split(';')[0];
    const i = par.indexOf('=');
    if (i > 0) cookies.set(par.slice(0, i).trim(), par.slice(i + 1).trim());
  }
}

function cabecalhoCookie() {
  return [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
}

async function requisitar(url, opcoes = {}) {
  const headers = { ...CABECALHOS_BASE, ...(opcoes.headers || {}) };
  if (cookies.size) headers.Cookie = cabecalhoCookie();
  let resp;
  try {
    resp = await fetch(url, { ...opcoes, headers, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    const causa = e?.cause?.code || e?.cause?.message || e.message;
    throw new Error(`Falha de rede ao acessar ${new URL(url).host}: ${causa}`);
  }
  guardarCookies(resp);
  return resp;
}

async function aquecer() {
  if (aquecido) return;
  try {
    const r = await requisitar(`${ORIGEM}/pages/search`, { headers: { Accept: 'text/html' } });
    await r.arrayBuffer();
  } catch {
    // segue mesmo assim; a busca dirá se houve bloqueio
  }
  aquecido = true;
}

function erroDeBloqueio(status, tipo, trecho) {
  return new Error(
    `O portal do STF recusou a consulta (HTTP ${status}, conteúdo ${tipo || 'desconhecido'}). ` +
      'Isso costuma indicar verificação anti-robô ou bloqueio de acesso fora do Brasil. ' +
      'Tente novamente em alguns minutos; se persistir, abra jurisprudencia.stf.jus.br no navegador ' +
      'da mesma máquina e repita. Trecho da resposta: ' +
      trecho.replace(/\s+/g, ' ').slice(0, 200)
  );
}

async function postarBusca(corpo) {
  await aquecer();
  const resp = await requisitar(URL_BUSCA, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/plain, */*',
      Origin: ORIGEM,
      Referer: `${ORIGEM}/pages/search`,
    },
    body: JSON.stringify(corpo),
  });
  const tipo = resp.headers.get('content-type') || '';
  const texto = await resp.text();
  if (!resp.ok || !tipo.includes('json')) {
    if (resp.status === 400 && tipo.includes('json')) {
      throw new Error(`O portal do STF rejeitou a consulta como inválida (HTTP 400): ${texto.slice(0, 400)}`);
    }
    throw erroDeBloqueio(resp.status, tipo, texto);
  }
  try {
    return JSON.parse(texto);
  } catch {
    throw erroDeBloqueio(resp.status, tipo, texto);
  }
}

// ---------------------------------------------------------------------------
// Montagem da consulta.

function algumCampo(campos, fabrica) {
  return { bool: { should: campos.map(fabrica), minimum_should_match: 1 } };
}

function intervaloDatas(campos, inicio, fim) {
  if (!inicio && !fim) return null;
  const faixa = { format: 'yyyy-MM-dd' };
  if (inicio) faixa.gte = inicio;
  if (fim) faixa.lte = fim;
  return algumCampo(campos, (c) => ({ range: { [c]: faixa } }));
}

export function montarConsulta(p, { usarCampos = true } = {}) {
  const must = [];
  const filter = [];

  if (p.termos && p.termos.trim()) {
    const qs = { query: p.termos.trim(), default_operator: 'AND', lenient: true };
    if (usarCampos) qs.fields = CAMPOS_TEXTO;
    must.push({ query_string: qs });
  }
  if (p.relator) {
    filter.push(algumCampo(CAMPOS_FILTRO.relator, (c) => ({ match: { [c]: { query: p.relator, operator: 'and' } } })));
  }
  if (p.orgao_julgador) {
    filter.push(
      algumCampo(CAMPOS_FILTRO.orgao_julgador, (c) => ({ match: { [c]: { query: p.orgao_julgador, operator: 'and' } } }))
    );
  }
  if (p.classe) {
    filter.push(algumCampo(CAMPOS_FILTRO.classe, (c) => ({ match: { [c]: { query: p.classe, operator: 'and' } } })));
  }
  if (p.numero_processo) {
    filter.push({
      query_string: {
        query: `"${String(p.numero_processo).replace(/["\\]/g, '')}"`,
        fields: ['titulo', 'processo_numero', 'processo_codigo_completo'],
        lenient: true,
      },
    });
  }
  if (p.uf) {
    filter.push(algumCampo(CAMPOS_FILTRO.uf, (c) => ({ match: { [c]: p.uf } })));
  }
  const dj = intervaloDatas(CAMPOS_FILTRO.data_julgamento, p.data_julgamento_inicio, p.data_julgamento_fim);
  if (dj) filter.push(dj);
  const dp = intervaloDatas(CAMPOS_FILTRO.data_publicacao, p.data_publicacao_inicio, p.data_publicacao_fim);
  if (dp) filter.push(dp);
  if (p.base) {
    filter.push(algumCampo(CAMPOS_FILTRO.base, (c) => ({ term: { [c]: p.base } })));
  }

  const tamanho = Math.min(Math.max(p.tamanho ?? 10, 1), 50);
  const pagina = Math.max(p.pagina ?? 1, 1);
  const corpo = {
    query: { bool: { must: must.length ? must : [{ match_all: {} }], filter } },
    from: (pagina - 1) * tamanho,
    size: tamanho,
    track_total_hits: true,
  };
  if (p.ordenar === 'recentes' || p.ordenar === 'antigos') {
    const ordem = p.ordenar === 'recentes' ? 'desc' : 'asc';
    corpo.sort = [{ julgamento_data: { order: ordem, unmapped_type: 'date' } }, '_score'];
  }
  return corpo;
}

// ---------------------------------------------------------------------------
// Normalização da resposta.

function primeiro(obj, ...chaves) {
  for (const k of chaves) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)) {
      return Array.isArray(v) ? v.join('; ') : v;
    }
  }
  return null;
}

function limpar(texto, limite) {
  if (texto == null) return null;
  let t = String(texto).replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (limite && t.length > limite) t = `${t.slice(0, limite)}… [texto cortado; use stf_obter_documento para a íntegra]`;
  return t;
}

export function extrairAcertos(dados) {
  const hits = dados?.result?.hits ?? dados?.hits ?? {};
  const total = typeof hits.total === 'number' ? hits.total : hits.total?.value ?? null;
  return { total, lista: Array.isArray(hits.hits) ? hits.hits : [] };
}

export function normalizar(hit, { limiteTexto = 1500 } = {}) {
  const s = hit?._source ?? hit ?? {};
  const id = primeiro(s, 'id') ?? hit?._id ?? null;
  const classe = primeiro(s, 'processo_classe_processual_unificada_classe_sigla', 'classe_sigla');
  const numero = primeiro(s, 'processo_numero');
  const doc = {
    id,
    base: primeiro(s, 'base'),
    titulo: primeiro(s, 'titulo') ?? ([classe, numero].filter(Boolean).join(' ') || null),
    classe_extenso: primeiro(s, 'processo_classe_processual_unificada_extenso'),
    relator: primeiro(s, 'relator_processo_nome', 'relator_acordao_nome', 'ministro_facet'),
    redator_acordao: primeiro(s, 'redator_acordao_nome'),
    orgao_julgador: primeiro(s, 'orgao_julgador'),
    uf_origem: primeiro(s, 'procedencia_geografica_uf_sigla'),
    data_julgamento: primeiro(s, 'julgamento_data'),
    data_publicacao: primeiro(s, 'publicacao_data', 'dje_data'),
    publicacao: limpar(primeiro(s, 'documental_publicacao_lista_texto'), 400),
    tese: limpar(primeiro(s, 'documental_tese_texto'), limiteTexto),
    tema: limpar(primeiro(s, 'documental_tese_tema_texto'), 600),
    ementa: limpar(primeiro(s, 'ementa_texto'), limiteTexto),
    decisao: limpar(primeiro(s, 'decisao_texto', 'acordao_ata'), limiteTexto),
    link_portal: id ? `${ORIGEM}/pages/search/${id}/false` : null,
    inteiro_teor_url: primeiro(s, 'inteiro_teor_url'),
  };
  if (!doc.ementa && !doc.decisao && !doc.tese) {
    doc.campos_disponiveis = Object.keys(s).slice(0, 80);
  }
  for (const k of Object.keys(doc)) if (doc[k] == null) delete doc[k];
  return doc;
}

// ---------------------------------------------------------------------------
// Operações expostas ao servidor MCP.

export async function pesquisar(params) {
  let corpo = montarConsulta(params);
  let dados = await postarBusca(corpo);
  let { total, lista } = extrairAcertos(dados);
  let observacao = null;

  // Se os nomes de campo tiverem mudado no portal, repete a busca nos campos padrão do índice.
  if (lista.length === 0 && params.termos) {
    corpo = montarConsulta(params, { usarCampos: false });
    const d2 = await postarBusca(corpo);
    const r2 = extrairAcertos(d2);
    if (r2.lista.length) {
      ({ total, lista } = r2);
      observacao = 'Resultados obtidos pela busca nos campos padrão do índice (a busca dirigida não retornou nada).';
    }
  }

  return {
    total,
    pagina: params.pagina ?? 1,
    resultados: lista.map((h) => normalizar(h)),
    observacao,
    aviso:
      'Fonte: portal de jurisprudência do STF. Resultado vazio não prova inexistência de julgado; confira o link oficial antes de citar.',
  };
}

export async function obterDocumento(id) {
  const limpo = String(id).trim();
  const corpo = {
    query: {
      bool: {
        should: [{ ids: { values: [limpo] } }, { term: { id: limpo } }, { term: { 'id.keyword': limpo } }],
        minimum_should_match: 1,
      },
    },
    size: 1,
  };
  const { lista } = extrairAcertos(await postarBusca(corpo));
  if (!lista.length) throw new Error(`Documento ${limpo} não encontrado no portal do STF.`);
  return normalizar(lista[0], { limiteTexto: 0 });
}

export async function diagnostico() {
  const corpo = { query: { match_all: {} }, size: 1 };
  const dados = await postarBusca(corpo);
  const { total, lista } = extrairAcertos(dados);
  const s = lista[0]?._source ?? {};
  return {
    acesso: 'ok',
    total_documentos: total,
    chaves_resposta: Object.keys(dados || {}),
    campos_do_documento: Object.keys(s),
    exemplo: normalizar(lista[0] ?? {}, { limiteTexto: 300 }),
  };
}

function hostPermitido(u) {
  return u.protocol === 'https:' && (u.hostname === 'stf.jus.br' || u.hostname.endsWith('.stf.jus.br'));
}

export async function inteiroTeor({ url, id_documento, inicio = 0, max_caracteres = 30000 }) {
  let alvo;
  if (url) alvo = new URL(url);
  else if (id_documento) alvo = new URL(`https://portal.stf.jus.br/jurisprudencia/obterInteiroTeor.asp?idDocumento=${encodeURIComponent(id_documento)}`);
  else throw new Error('Informe url ou id_documento.');
  if (!hostPermitido(alvo)) throw new Error('Por segurança, só são aceitos endereços https do domínio stf.jus.br.');

  const resp = await requisitar(alvo.href, { headers: { Accept: 'application/pdf,text/html;q=0.9,*/*;q=0.8' } });
  if (!hostPermitido(new URL(resp.url))) throw new Error('O endereço redirecionou para fora do domínio stf.jus.br.');
  const tipo = resp.headers.get('content-type') || '';
  const bytes = new Uint8Array(await resp.arrayBuffer());
  if (!resp.ok) throw erroDeBloqueio(resp.status, tipo, new TextDecoder().decode(bytes.slice(0, 400)));

  let texto;
  let paginas = null;
  const ehPdf = tipo.includes('pdf') || (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46);
  if (ehPdf) {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(bytes);
    const r = await extractText(pdf, { mergePages: false });
    paginas = r.totalPages;
    texto = r.text.map((t, i) => `[página ${i + 1}]\n${t}`).join('\n\n');
  } else {
    const html = new TextDecoder('utf-8').decode(bytes);
    if (/captcha|challenge|aws-waf/i.test(html) && html.length < 20000) throw erroDeBloqueio(resp.status, tipo, html);
    texto = limpar(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' '));
  }
  texto = texto.replace(/[ \t]+/g, ' ');
  const total = texto.length;
  const trecho = texto.slice(inicio, inicio + max_caracteres);
  return {
    url: resp.url,
    paginas,
    caracteres_totais: total,
    inicio,
    fim: inicio + trecho.length,
    ha_mais: inicio + trecho.length < total,
    texto: trecho,
  };
}
