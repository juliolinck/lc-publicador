#!/usr/bin/env node
// Gera stf-jurisprudencia.mcpb a partir desta pasta.
// Copia os arquivos do conector para uma pasta temporária, instala apenas as
// dependências de produção, valida o manifest e empacota com a CLI oficial
// (@anthropic-ai/mcpb). Funciona em macOS, Linux e Windows (Node 18+).

import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MCPB = '@anthropic-ai/mcpb@2.1.2';
const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const saida = join(raiz, 'stf-jurisprudencia.mcpb');
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const opcoes = { stdio: 'inherit', shell: process.platform === 'win32' };

const temp = mkdtempSync(join(tmpdir(), 'conector-stf-'));
try {
  for (const item of ['manifest.json', 'package.json', 'package-lock.json', 'server', '.mcpbignore']) {
    cpSync(join(raiz, item), join(temp, item), { recursive: true });
  }
  execFileSync(npm, ['ci', '--omit=dev', '--no-audit', '--no-fund'], { ...opcoes, cwd: temp });
  execFileSync(npx, ['-y', MCPB, 'validate', 'manifest.json'], { ...opcoes, cwd: temp });
  rmSync(saida, { force: true });
  execFileSync(npx, ['-y', MCPB, 'pack', temp, saida], opcoes);
  console.log(`\nPacote gerado: ${saida} (${(statSync(saida).size / 1048576).toFixed(1)} MB)`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
