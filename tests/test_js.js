'use strict';

const fs = require('fs');
const path = require('path');
const lib = require('../index.js');

const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8'));
const tol = data.tolerance;
let passed = 0;
let failed = 0;

function close(a, b) {
  return typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= tol;
}

function checkExpected(actual, expected, label) {
  if (expected !== null && typeof expected === 'object' && !Array.isArray(expected)) {
    for (const key of Object.keys(expected)) {
      if (typeof expected[key] === 'number') {
        if (!close(actual[key], expected[key])) {
          throw new Error(label + ' ' + key + ': fikk ' + actual[key] + ', forventet ' + expected[key]);
        }
      } else if (actual[key] !== expected[key]) {
        throw new Error(label + ' ' + key + ': fikk ' + actual[key] + ', forventet ' + expected[key]);
      }
    }
    return;
  }
  if (!close(actual, expected)) {
    throw new Error(label + ': fikk ' + actual + ', forventet ' + expected);
  }
}

for (const c of data.cases) {
  try {
    const fn = lib[c.fn];
    if (typeof fn !== 'function') throw new Error('mangler funksjon ' + c.fn);
    if (c.error) {
      let threw = false;
      try {
        fn.apply(null, c.args);
      } catch (err) {
        threw = true;
        if (!String(err.message).includes(c.error)) {
          throw new Error(c.id + ': feilmelding «' + err.message + '» mangler «' + c.error + '»');
        }
      }
      if (!threw) throw new Error(c.id + ': forventet feil');
    } else {
      const actual = fn.apply(null, c.args);
      checkExpected(actual, c.expected, c.id);
      if (c.pathExpected) {
        for (const [pathKey, value] of Object.entries(c.pathExpected)) {
          let cur = actual;
          for (const part of pathKey.split('.')) cur = cur[part];
          if (cur !== value) throw new Error(c.id + ' ' + pathKey + ': fikk ' + cur + ', forventet ' + value);
        }
      }
    }
    passed++;
  } catch (err) {
    failed++;
    console.error('FEIL ' + c.id + ': ' + err.message);
  }
}

console.log('JS: ' + passed + '/' + data.cases.length + ' bestått, ' + failed + ' feil');
if (failed) process.exit(1);
