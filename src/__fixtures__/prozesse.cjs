'use strict';
// Schreibt Start und Ende jedes node-Prozesses mit (NODE_OPTIONS --require). Die Hooks koppeln
// Hintergrundprozesse ab: Erst wenn alle zu Ende sind, steht fest, wohin sie wollten.

const fs = require('node:fs');

const datei = process.env.CACHLY_PROZESSE_LOG;
if (datei) {
  fs.appendFileSync(datei, `start ${process.pid}\n`);
  process.on('exit', () => fs.appendFileSync(datei, `ende ${process.pid}\n`));
}
