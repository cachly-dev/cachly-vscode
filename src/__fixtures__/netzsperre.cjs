'use strict';
// Netzsperre fuer die Tests: Verbindungen gehen nur an den eigenen Rechner.
//
// Anlass 14.12.2026: Tests schickten echte Anfragen an api.cachly.dev. 20 Absagen
// (401) in 5 Minuten sperren den Anschluss des Entwicklers fuer Stunden.
//
// Gesperrt wird an net.Socket.prototype.connect. Darueber laufen http, https,
// fetch und net.connect. Geprueft wird vor der Namensaufloesung: Es verlaesst
// nichts den Rechner.
//
// Laden: im Testprozess ueber netzsperre.setup.ts, in Kindprozessen ueber
// NODE_OPTIONS --require. Darum reines CommonJS ohne Abhaengigkeiten.

const fs = require('node:fs');
const net = require('node:net');

const KENNUNG = Symbol.for('cachly.netzsperre');
const LOKAL = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Ziel eines connect-Aufrufs; null = lokale Pipe oder Socket-Datei. */
function zielAus(args) {
  // net reicht intern [optionen, rueckruf] als ein Feld durch.
  const erstes = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (erstes && typeof erstes === 'object') {
    return erstes.path ? null : { host: erstes.host || 'localhost', port: erstes.port };
  }
  if (typeof erstes === 'string' && !/^\d+$/.test(erstes)) return null;
  return { host: typeof args[1] === 'string' ? args[1] : 'localhost', port: erstes };
}

function sperren() {
  // In einem Kindprozess steht hier die Datei, in die Verstoesse gehen. Im
  // Testprozess setzt netzsperre.setup.ts die Variable erst nach diesem Laden.
  const meldeDatei = process.env.CACHLY_NETZSPERRE_LOG;
  const verstoesse = [];
  const echt = net.Socket.prototype.connect;
  const sofort = setImmediate; // vor vi.useFakeTimers() gemerkt

  net.Socket.prototype.connect = function netzsperre(...args) {
    const ziel = zielAus(args);
    if (!ziel || LOKAL.has(ziel.host)) return echt.apply(this, args);

    const wohin = `${ziel.host}:${ziel.port}`;
    if (meldeDatei) fs.appendFileSync(meldeDatei, `${wohin}\n`);
    else verstoesse.push(wohin);
    const fehler = new Error(
      `Netzsperre: Ein Test wollte ins Netz (${wohin}). Erlaubt sind nur localhost, 127.0.0.1 und [::1].`,
    );
    process.stderr.write(`${fehler.message}\n`);
    // Wie eine gescheiterte Verbindung: erst "verbindet", dann Fehler.
    this.connecting = true;
    sofort(() => this.destroy(fehler));
    return this;
  };

  /** Alle Verstoesse seit dem letzten Aufruf, auch die aus Kindprozessen. */
  function abholen() {
    const alle = verstoesse.splice(0);
    const datei = process.env.CACHLY_NETZSPERRE_LOG;
    if (datei && fs.existsSync(datei)) {
      alle.push(...fs.readFileSync(datei, 'utf8').split('\n').filter(Boolean));
      fs.rmSync(datei, { force: true });
    }
    return alle;
  }

  /** Wirft, wenn seit dem letzten Aufruf etwas ins Netz wollte: auch wenn der Code den Fehler verschluckt hat. */
  function pruefe(wo) {
    const alle = abholen();
    if (alle.length) {
      throw new Error(`Netzsperre (${wo}): ${alle.length} Verbindung(en) nach draussen: ${alle.join(', ')}`);
    }
  }

  return { abholen, pruefe };
}

if (!globalThis[KENNUNG]) globalThis[KENNUNG] = sperren();
module.exports = globalThis[KENNUNG];
