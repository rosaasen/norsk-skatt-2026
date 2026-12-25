'use strict';

/**
 * Norwegian tax helpers for income years 2026 and 2027.
 * Zero dependencies. Rates are read from rates-2026.json and rates-2027.json.
 */

const rates2026 = require('./rates-2026.json');
const rates2027 = require('./rates-2027.json');

const RATES = { 2026: rates2026, 2027: rates2027 };
const INCOME_TYPES = ['lonn', 'naering', 'pensjon'];
const ZONES = ['I', 'Ia', 'II', 'III', 'IV', 'IVa', 'V'];

function normalizeYear(year) {
  if (typeof year === 'string' && /^\d{4}$/.test(year)) year = Number(year);
  if (year !== 2026 && year !== 2027) {
    throw new Error('Ukjent inntektsår: ' + String(year) + '. Velg 2026 eller 2027.');
  }
  return year;
}

function assertAmount(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(name + ' må være et endelig tall.');
  }
  if (value < 0) {
    throw new Error(name + ' kan ikke være negativ.');
  }
}

function assertBoolean(value, name) {
  if (typeof value !== 'boolean') {
    throw new Error(name + ' må være true eller false.');
  }
}

function optionsObject(options) {
  if (options === undefined || options === null) return {};
  if (typeof options !== 'object' || Array.isArray(options)) {
    throw new Error('Valg må være et objekt.');
  }
  return options;
}

/** Return a copy of the rate table for 2026 or 2027. */
function loadRates(year) {
  const y = normalizeYear(year);
  return JSON.parse(JSON.stringify(RATES[y]));
}

/**
 * Bracket tax (trinnskatt) on personal income.
 * The tiltakssone flag is accepted, but the special step-3 rate was abolished
 * from the income year 2024, so 2026 and 2027 use the ordinary rates.
 */
function calculateTrinnskatt(personinntekt, year, options) {
  const opts = optionsObject(options);
  const tiltakssone = opts.tiltakssone === undefined ? false : opts.tiltakssone;
  assertBoolean(tiltakssone, 'tiltakssone');
  assertAmount(personinntekt, 'personinntekt');
  const rates = RATES[normalizeYear(year)];
  const trinn = rates.trinnskatt.trinn;
  let tax = 0;
  for (let i = 0; i < trinn.length; i++) {
    const lo = trinn[i].innslagspunkt;
    const hi = i + 1 < trinn.length ? trinn[i + 1].innslagspunkt : Infinity;
    tax += Math.max(0, Math.min(personinntekt, hi) - lo) * trinn[i].sats;
  }
  return tax;
}

/**
 * National insurance contribution (trygdeavgift).
 * type: 'lonn' | 'naering' | 'pensjon'.
 * Below or at the lower threshold the contribution is 0. Above it, the
 * contribution is the lower of rate × income and 25 % of income above the threshold.
 */
function calculateTrygdeavgift(personinntekt, year, options) {
  const opts = optionsObject(options);
  const type = opts.type === undefined ? 'lonn' : opts.type;
  if (!INCOME_TYPES.includes(type)) {
    throw new Error('Ukjent type: ' + String(type) + '. Velg lonn, naering eller pensjon.');
  }
  assertAmount(personinntekt, 'personinntekt');
  const rates = RATES[normalizeYear(year)];
  const t = rates.trygdeavgift;
  if (personinntekt <= t.nedreGrense) return 0;
  const rate = type === 'lonn' ? t.lonn : type === 'naering' ? t.naering : t.pensjon;
  return Math.min(personinntekt * rate, (personinntekt - t.nedreGrense) * t.opptrappingssats);
}

function minstefradragFor(inntekt, type, rates) {
  if (type === 'naering') return 0;
  const rule = type === 'pensjon' ? rates.minstefradrag.pensjon : rates.minstefradrag.lonn;
  return Math.min(inntekt * rule.sats, rule.ovreGrense);
}

/**
 * Simplified income tax for one income type.
 * Returns deductions, ordinary income, each tax component, total tax, net and effective rate.
 * Pension tax credit (skattefradrag for pensjonsinntekt) is not deducted.
 * tiltakssone applies 18.5 % on ordinary income and the special deduction of 45 000 kr.
 */
function calculateInntektsskatt(inntekt, year, options) {
  const opts = optionsObject(options);
  const type = opts.type === undefined ? 'lonn' : opts.type;
  const tiltakssone = opts.tiltakssone === undefined ? false : opts.tiltakssone;
  const andreFradrag = opts.andreFradrag === undefined ? 0 : opts.andreFradrag;
  if (!INCOME_TYPES.includes(type)) {
    throw new Error('Ukjent type: ' + String(type) + '. Velg lonn, naering eller pensjon.');
  }
  assertBoolean(tiltakssone, 'tiltakssone');
  assertAmount(inntekt, 'inntekt');
  assertAmount(andreFradrag, 'andreFradrag');
  const y = normalizeYear(year);
  const rates = RATES[y];

  const minstefradrag = minstefradragFor(inntekt, type, rates);
  const personfradrag = rates.personfradrag.klasse1;
  const saerskiltFradrag = tiltakssone ? rates.tiltakssone.saerskiltFradrag : 0;
  const alminneligInntekt = Math.max(0, inntekt - minstefradrag - personfradrag - saerskiltFradrag - andreFradrag);
  const satsAlminnelig = tiltakssone ? rates.alminneligInntekt.personerTiltakssone : rates.alminneligInntekt.personer;
  const skattAlminneligInntekt = alminneligInntekt * satsAlminnelig;
  const trinnskatt = calculateTrinnskatt(inntekt, y, { tiltakssone });
  const trygdeavgift = calculateTrygdeavgift(inntekt, y, { type });
  const totalSkatt = skattAlminneligInntekt + trinnskatt + trygdeavgift;
  const netto = inntekt - totalSkatt;
  const effektivSats = inntekt === 0 ? 0 : totalSkatt / inntekt;

  return {
    year: y,
    type,
    tiltakssone,
    inntekt,
    minstefradrag,
    personfradrag,
    saerskiltFradrag,
    andreFradrag,
    alminneligInntekt,
    satsAlminneligInntekt: satsAlminnelig,
    skattAlminneligInntekt,
    trinnskatt,
    trygdeavgift,
    totalSkatt,
    netto,
    effektivSats
  };
}

/**
 * Tax on dividends (utbytteskatt).
 * Taxable dividend = max(0, utbytte − skjermingsfradrag).
 * Tax = taxable dividend × 1.72 × 22 %.
 * netto = utbytte − skatt. effektivSats = skatt / utbytte, or 0 if utbytte is 0.
 */
function calculateUtbytteskatt(utbytte, year, options) {
  const opts = optionsObject(options);
  const skjermingsfradrag = opts.skjermingsfradrag === undefined ? 0 : opts.skjermingsfradrag;
  assertAmount(utbytte, 'utbytte');
  assertAmount(skjermingsfradrag, 'skjermingsfradrag');
  const y = normalizeYear(year);
  const u = RATES[y].utbytte;
  const skattepliktigUtbytte = Math.max(0, utbytte - skjermingsfradrag);
  const oppjustertUtbytte = skattepliktigUtbytte * u.oppjusteringsfaktor;
  const skatt = oppjustertUtbytte * u.skattesats;
  return {
    year: y,
    utbytte,
    skjermingsfradrag,
    skattepliktigUtbytte,
    oppjustertUtbytte,
    skatt,
    netto: utbytte - skatt,
    effektivSats: utbytte === 0 ? 0 : skatt / utbytte
  };
}

/**
 * Employer's national insurance contribution (arbeidsgiveravgift), ordinary industries.
 * Zone Ia uses 10.6 % until the difference against 14.1 % equals the allowance of
 * 850 000 kr, assuming one employer with the full allowance unused, then 14.1 %.
 */
function calculateArbeidsgiveravgift(lonnsgrunnlag, year, options) {
  const opts = optionsObject(options);
  const sone = opts.sone === undefined ? 'I' : opts.sone;
  if (!ZONES.includes(sone)) {
    throw new Error('Ukjent sone: ' + String(sone) + '. Velg I, Ia, II, III, IV, IVa eller V.');
  }
  assertAmount(lonnsgrunnlag, 'lonnsgrunnlag');
  const rates = RATES[normalizeYear(year)];
  const aga = rates.arbeidsgiveravgift;
  if (sone !== 'Ia') {
    return lonnsgrunnlag * aga.soner[sone].ordinaer;
  }
  const low = aga.soner.Ia.redusertInnenforFribelop;
  const high = aga.soner.Ia.ordinaer;
  const fribelop = aga.fribelopSoneIa;
  const grense = fribelop / (high - low);
  if (lonnsgrunnlag <= grense) return lonnsgrunnlag * low;
  return lonnsgrunnlag * high - fribelop;
}

module.exports = {
  loadRates,
  calculateTrinnskatt,
  calculateTrygdeavgift,
  calculateInntektsskatt,
  calculateUtbytteskatt,
  calculateArbeidsgiveravgift
};
