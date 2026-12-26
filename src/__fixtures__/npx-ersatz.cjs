'use strict';
// Steht im Abfang-Test (eigenerServer.e2e.test.ts) an der Stelle von
// `npx -y @cachly-dev/mcp-server@latest …`: im Git-Hook, in der GitHub-Action und in dem
// Server, den Copilot und Cursor starten. Das echte Paket kaeme aus dem Netz.
//
// Adresse und Schluessel nimmt er, wie das Paket sie nimmt: sdk/mcp/src/index.ts (API_URL) und
// credentials.ts (Umgebung, dann Heimordner). Der Test haelt die Zeile mit der Adresse fest.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const heim = () => {
  try { return JSON.parse(fs.readFileSync(path.join(os.homedir(), '.cachly', 'credentials.json'), 'utf8')).apiKey; } catch { return ''; }
};
const API_URL = process.env.CACHLY_API_URL ?? 'https://api.cachly.dev';
const schluessel = process.env.CACHLY_JWT || process.env.CACHLY_API_KEY || heim();
const befehl = process.argv.slice(2).find((a) => !a.startsWith('-') && !a.startsWith('@cachly-dev/')) ?? 'server';

fetch(`${API_URL}/api/v1/npx/${befehl}`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${schluessel}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(process.argv.slice(2)),
}).catch(() => {});
