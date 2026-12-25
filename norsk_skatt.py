"""Norwegian tax helpers for income years 2026 and 2027.

Zero dependencies. Reads rates-2026.json and rates-2027.json from this directory.
Function names and results match index.js.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

_DIR = Path(__file__).resolve().parent

with open(_DIR / "rates-2026.json", encoding="utf-8") as _f:
    _RATES_2026 = json.load(_f)
with open(_DIR / "rates-2027.json", encoding="utf-8") as _f:
    _RATES_2027 = json.load(_f)

_RATES = {2026: _RATES_2026, 2027: _RATES_2027}
_INCOME_TYPES = ("lonn", "naering", "pensjon")
_ZONES = ("I", "Ia", "II", "III", "IV", "IVa", "V")


def _normalize_year(year):
    if isinstance(year, str) and len(year) == 4 and year.isdigit():
        year = int(year)
    if isinstance(year, bool) or year not in (2026, 2027):
        raise ValueError("Ukjent inntektsår: %s. Velg 2026 eller 2027." % (year,))
    return year


def _assert_amount(value, name):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError("%s må være et endelig tall." % name)
    if value < 0:
        raise ValueError("%s kan ikke være negativ." % name)


def _assert_boolean(value, name):
    if not isinstance(value, bool):
        raise ValueError("%s må være true eller false." % name)


def _options(options, kwargs):
    if options is None:
        opts = {}
    elif isinstance(options, dict):
        opts = dict(options)
    else:
        raise ValueError("Valg må være et objekt.")
    opts.update(kwargs)
    return opts


def loadRates(year):
    """Return a copy of the rate table for 2026 or 2027."""
    y = _normalize_year(year)
    return json.loads(json.dumps(_RATES[y]))


def calculateTrinnskatt(personinntekt, year, options=None, **kwargs):
    """Bracket tax (trinnskatt) on personal income.

    tiltakssone is accepted, but the special step-3 rate was abolished from 2024.
    """
    opts = _options(options, kwargs)
    tiltakssone = opts.get("tiltakssone", False)
    _assert_boolean(tiltakssone, "tiltakssone")
    _assert_amount(personinntekt, "personinntekt")
    rates = _RATES[_normalize_year(year)]
    trinn = rates["trinnskatt"]["trinn"]
    tax = 0.0
    for i, step in enumerate(trinn):
        lo = step["innslagspunkt"]
        hi = trinn[i + 1]["innslagspunkt"] if i + 1 < len(trinn) else math.inf
        tax += max(0.0, min(personinntekt, hi) - lo) * step["sats"]
    return tax


def calculateTrygdeavgift(personinntekt, year, options=None, **kwargs):
    """National insurance contribution. type: lonn, naering or pensjon."""
    opts = _options(options, kwargs)
    type_ = opts.get("type", "lonn")
    if type_ not in _INCOME_TYPES:
        raise ValueError("Ukjent type: %s. Velg lonn, naering eller pensjon." % (type_,))
    _assert_amount(personinntekt, "personinntekt")
    rates = _RATES[_normalize_year(year)]
    t = rates["trygdeavgift"]
    if personinntekt <= t["nedreGrense"]:
        return 0.0
    rate = {"lonn": t["lonn"], "naering": t["naering"], "pensjon": t["pensjon"]}[type_]
    return min(personinntekt * rate, (personinntekt - t["nedreGrense"]) * t["opptrappingssats"])


def _minstefradrag(inntekt, type_, rates):
    if type_ == "naering":
        return 0.0
    rule = rates["minstefradrag"]["pensjon" if type_ == "pensjon" else "lonn"]
    return min(inntekt * rule["sats"], rule["ovreGrense"])


def calculateInntektsskatt(inntekt, year, options=None, **kwargs):
    """Simplified income tax for one income type.

    Pension tax credit is not deducted. tiltakssone applies 18.5 % and the
    special deduction of 45 000 kr.
    """
    opts = _options(options, kwargs)
    type_ = opts.get("type", "lonn")
    tiltakssone = opts.get("tiltakssone", False)
    andre_fradrag = opts.get("andreFradrag", 0)
    if type_ not in _INCOME_TYPES:
        raise ValueError("Ukjent type: %s. Velg lonn, naering eller pensjon." % (type_,))
    _assert_boolean(tiltakssone, "tiltakssone")
    _assert_amount(inntekt, "inntekt")
    _assert_amount(andre_fradrag, "andreFradrag")
    y = _normalize_year(year)
    rates = _RATES[y]

    minstefradrag = _minstefradrag(inntekt, type_, rates)
    personfradrag = rates["personfradrag"]["klasse1"]
    saerskilt = rates["tiltakssone"]["saerskiltFradrag"] if tiltakssone else 0
    alminnelig = max(0.0, inntekt - minstefradrag - personfradrag - saerskilt - andre_fradrag)
    sats = rates["alminneligInntekt"]["personerTiltakssone" if tiltakssone else "personer"]
    skatt_alm = alminnelig * sats
    trinn = calculateTrinnskatt(inntekt, y, tiltakssone=tiltakssone)
    trygd = calculateTrygdeavgift(inntekt, y, type=type_)
    total = skatt_alm + trinn + trygd
    return {
        "year": y,
        "type": type_,
        "tiltakssone": tiltakssone,
        "inntekt": inntekt,
        "minstefradrag": minstefradrag,
        "personfradrag": personfradrag,
        "saerskiltFradrag": saerskilt,
        "andreFradrag": andre_fradrag,
        "alminneligInntekt": alminnelig,
        "satsAlminneligInntekt": sats,
        "skattAlminneligInntekt": skatt_alm,
        "trinnskatt": trinn,
        "trygdeavgift": trygd,
        "totalSkatt": total,
        "netto": inntekt - total,
        "effektivSats": 0.0 if inntekt == 0 else total / inntekt,
    }


def calculateUtbytteskatt(utbytte, year, options=None, **kwargs):
    """Tax on dividends after optional shielding deduction."""
    opts = _options(options, kwargs)
    skjerming = opts.get("skjermingsfradrag", 0)
    _assert_amount(utbytte, "utbytte")
    _assert_amount(skjerming, "skjermingsfradrag")
    y = _normalize_year(year)
    u = _RATES[y]["utbytte"]
    skattepliktig = max(0.0, utbytte - skjerming)
    oppjustert = skattepliktig * u["oppjusteringsfaktor"]
    skatt = oppjustert * u["skattesats"]
    return {
        "year": y,
        "utbytte": utbytte,
        "skjermingsfradrag": skjerming,
        "skattepliktigUtbytte": skattepliktig,
        "oppjustertUtbytte": oppjustert,
        "skatt": skatt,
        "netto": utbytte - skatt,
        "effektivSats": 0.0 if utbytte == 0 else skatt / utbytte,
    }


def calculateArbeidsgiveravgift(lonnsgrunnlag, year, options=None, **kwargs):
    """Employer's national insurance contribution, ordinary industries."""
    opts = _options(options, kwargs)
    sone = opts.get("sone", "I")
    if sone not in _ZONES:
        raise ValueError("Ukjent sone: %s. Velg I, Ia, II, III, IV, IVa eller V." % (sone,))
    _assert_amount(lonnsgrunnlag, "lonnsgrunnlag")
    rates = _RATES[_normalize_year(year)]
    aga = rates["arbeidsgiveravgift"]
    if sone != "Ia":
        return lonnsgrunnlag * aga["soner"][sone]["ordinaer"]
    low = aga["soner"]["Ia"]["redusertInnenforFribelop"]
    high = aga["soner"]["Ia"]["ordinaer"]
    fribelop = aga["fribelopSoneIa"]
    grense = fribelop / (high - low)
    if lonnsgrunnlag <= grense:
        return lonnsgrunnlag * low
    return lonnsgrunnlag * high - fribelop
