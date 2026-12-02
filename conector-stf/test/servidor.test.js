import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

// Sobe o servidor por stdio e confere as ferramentas expostas (sem acessar o portal).
test('servidor MCP inicia e expõe as quatro ferramentas', async () => {
  const transporte = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../server/index.js', import.meta.url))],
  });
  const cliente = new Client({ name: 'teste', version: '0.0.0' });
  await cliente.connect(transporte);
  try {
    const { tools } = await cliente.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), [
      'stf_diagnostico',
      'stf_inteiro_teor',
      'stf_obter_documento',
      'stf_pesquisar',
    ]);
  } finally {
    await cliente.close();
  }
});
