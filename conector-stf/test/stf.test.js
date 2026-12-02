import test from 'node:test';
import assert from 'node:assert/strict';
import { montarConsulta, extrairAcertos, normalizar } from '../server/stf.js';

test('monta consulta com filtros e paginação', () => {
  const c = montarConsulta({ termos: '"coisa julgada"', base: 'acordaos', relator: 'Gilmar Mendes',
    data_julgamento_inicio: '2023-01-01', ordenar: 'recentes', pagina: 2, tamanho: 20 });
  assert.equal(c.from, 20);
  assert.equal(c.size, 20);
  assert.equal(c.query.bool.must[0].query_string.query, '"coisa julgada"');
  assert.ok(c.query.bool.must[0].query_string.fields.length > 3);
  assert.equal(c.query.bool.filter.length, 3);
  assert.equal(c.sort[0].julgamento_data.order, 'desc');
  const sem = montarConsulta({ termos: 'x' }, { usarCampos: false });
  assert.equal(sem.query.bool.must[0].query_string.fields, undefined);
});

test('normaliza acerto do portal', () => {
  const dados = { result: { hits: { total: { value: 1 }, hits: [{ _id: 'sjur1', _source: {
    id: 'sjur521661', base: 'acordaos', titulo: 'ARE 1509873 AgR', relator_processo_nome: 'CRISTIANO ZANIN',
    orgao_julgador: 'Primeira Turma', julgamento_data: '2025-02-04', ementa_texto: '<p>Ementa: AGRAVO</p>',
    inteiro_teor_url: 'https://portal.stf.jus.br/jurisprudencia/obterInteiroTeor.asp?idDocumento=783689441' } }] } } };
  const { total, lista } = extrairAcertos(dados);
  assert.equal(total, 1);
  const d = normalizar(lista[0]);
  assert.equal(d.id, 'sjur521661');
  assert.equal(d.ementa, 'Ementa: AGRAVO');
  assert.equal(d.link_portal, 'https://jurisprudencia.stf.jus.br/pages/search/sjur521661/false');
  assert.equal(d.campos_disponiveis, undefined);
});

test('expõe campos quando o formato muda', () => {
  const d = normalizar({ _source: { outro_campo: 1 } });
  assert.deepEqual(d.campos_disponiveis, ['outro_campo']);
});
