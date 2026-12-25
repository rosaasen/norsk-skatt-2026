# norsk-skatt-2026

Machine-readable Norwegian tax and duty rates for income years **2026** and **2027**, plus small JavaScript and Python helpers with zero dependencies.

Rates were checked on **2026-12-25** against official sources listed below. This is a calculation aid, not tax advice.

Project page: [https://rosaasen.github.io/](https://rosaasen.github.io/)

## Files

| File | Content |
| --- | --- |
| `rates-2026.json` | Rates for 2026, with sources |
| `rates-2027.json` | Rates for 2027, same structure |
| `index.js` | CommonJS module |
| `norsk_skatt.py` | Python 3 module, same functions and results |
| `tests/` | 66 shared cases in `cases.json` |

## JavaScript

```js
const skatt = require('./index.js');

skatt.calculateInntektsskatt(500000, 2026);
// { minstefradrag, personfradrag, alminneligInntekt, skattAlminneligInntekt,
//   trinnskatt, trygdeavgift, totalSkatt, netto, effektivSats, ... }

skatt.calculateTrinnskatt(800000, 2027, { tiltakssone: true });
skatt.calculateTrygdeavgift(105000, 2026, { type: 'naering' });
skatt.calculateUtbytteskatt(100000, 2026, { skjermingsfradrag: 10000 });
skatt.calculateArbeidsgiveravgift(500000, 2026, { sone: 'Ia' });
```

## Python

```python
import norsk_skatt as skatt

skatt.calculateInntektsskatt(500000, 2026)
skatt.calculateTrinnskatt(800000, 2027, tiltakssone=True)
skatt.calculateTrygdeavgift(105000, 2026, type="naering")
skatt.calculateUtbytteskatt(100000, 2026, skjermingsfradrag=10000)
skatt.calculateArbeidsgiveravgift(500000, 2026, sone="Ia")
```

`type` is `lonn`, `naering` or `pensjon`. `sone` is `I`, `Ia`, `II`, `III`, `IV`, `IVa` or `V`. Unknown year, negative amount, unknown type and unknown zone raise an error.

## Model

- `calculateInntektsskatt` treats the input as personal income of one type. Salary and pension get the minimum deduction (minstefradrag). Business income does not. Personal allowance (personfradrag) is deducted. Ordinary income is not negative.
- Bracket tax uses the marginal rate of each step on the income inside that step.
- National insurance contribution is 0 up to 99 650 kr. Above that it is the lower of the rate times income and 25 % of the income above 99 650 kr.
- `tiltakssone: true` uses 18.5 % tax on ordinary income and deducts the special allowance of 45 000 kr. The special lower step-3 bracket rate in Finnmark and Nord-Troms was abolished from the income year 2024, so 2026 and 2027 use the ordinary bracket rates there.
- Dividend tax is (dividend − shielding deduction) × 1.72 × 22 % = 37.84 % of the taxable dividend. The shielding rate itself is not stored, because the 2026 rate is set in January 2027 and is not confirmed. Pass the shielding deduction as an amount.
- Employer contribution in zone Ia uses 10.6 % until the difference against 14.1 % equals 850 000 kr, then 14.1 %. The function assumes one employer with the full allowance unused. Agriculture and fishing rates in zone Ia and IVa are listed in the JSON but are not calculated.
- The pension tax credit is listed in the JSON and is **not** deducted, because it only applies to certain pensions.
- Results are not rounded to whole kroner.

## 2027 notes

- The 2027 figures are the rates after the budget agreement, published by the Ministry of Finance on 2026-12-08. Parliament finished the budget recommendations on 2026-12-18.
- Upper limit for the minimum deduction on salary in 2027 is **99 550 kr** in the table “Skattesatser 2027”. The news item of 2026-12-18 says 99 500 kr, read here as rounding.
- **G:** 1G is 136 549 kr from 2026-05-01, and 6G is 819 294 kr. The G amount from 2027-05-01 is not set. `rates-2027.json` carries the 2026 amount and marks it `bekreftet: false` until the adjustment on 2027-05-01.
- VAT rates 25 %, 15 % and 12 %, and the registration threshold of 50 000 kr, are unchanged in the 2027 rate table. No change to the registration threshold was found in the 2027 budget agreement.

## Test

```sh
npm test
python3 -m unittest discover -s tests -v
```

## Sources, checked 2026-12-25

- [Skattesatser 2027, regjeringen.no, 2026-12-08](https://www.regjeringen.no/id3173438/)
- [Avgiftssatser 2027, regjeringen.no, 2026-12-08](https://www.regjeringen.no/id3173439/)
- [Endringer i lover og regler fra 1. januar 2027, regjeringen.no, 2026-12-18](https://www.regjeringen.no/id3197601/)
- [Stortingets skattevedtak 2026, Lovdata](https://lovdata.no/forskrift/2025-12-18-2747/)
- [Trinnskatt, Skatteetaten](https://www.skatteetaten.no/satser/trinnskatt/)
- [Skatte-ABC Z-2, Skatteetaten, 2026-06-26](https://oppslag.rettskilder.skatteetaten.no/rettskilder2/type/handboker/skatte-abc/gjeldende/skatteabc-Z-2)
- [Trygdeavgift, Skatteetaten](https://www.skatteetaten.no/satser/trygdeavgift/)
- [Personfradrag, Skatteetaten](https://www.skatteetaten.no/satser/personfradrag/)
- [Minstefradrag, Skatteetaten](https://www.skatteetaten.no/satser/minstefradrag/)
- [Skatteloven § 6-32, Lovdata](https://lovdata.no/lov/1999-03-26-14/%C2%A76-32)
- [Oppjusteringsfaktor for utbytte, Skatteetaten](https://www.skatteetaten.no/eksempler/faktor-for-oppjustering-av-gevinsttap-eller-utbytte-pa-aksjer/)
- [Arbeidsgiveravgift, Skatteetaten](https://www.skatteetaten.no/satser/arbeidsgiveravgift/)
- [Fribeløp for arbeidsgiver, Skatteetaten](https://www.skatteetaten.no/bedrift-og-organisasjon/arbeidsgiver/arbeidsgiveravgift/soner-beregningskoder-og-satser-for-arbeidsgiveravgift/avgiftssatser-og-beregning/fribelop-for-arbeidsgiver/)
- [Merverdiavgift, Skatteetaten](https://www.skatteetaten.no/satser/merverdiavgift/)
- [Mva-registrering, Skatteetaten](https://www.skatteetaten.no/bedrift-og-organisasjon/avgifter/mva/registrere/skal-jeg-registrere/)
- [Grunnbeløpet, Nav](https://www.nav.no/grunnbelopet)

## Kort på norsk

Repoet har offisielt kontrollerte norske skatte- og avgiftssatser for 2026 og 2027 i `rates-2026.json` og `rates-2027.json`, og like hjelpefunksjoner i JavaScript og Python uten avhengigheter. Funksjonene regner trinnskatt, trygdeavgift, inntektsskatt, utbytteskatt og arbeidsgiveravgift. Ukjent år, negativt beløp og ukjent type eller sone gir feil. Særskilt lavere trinn 3 i tiltakssonen ble avviklet fra 2024; tiltakssonen har 18,5 % på alminnelig inntekt og særskilt fradrag på 45 000 kr. G-beløpet for 2027 er ikke fastsatt før 01.05.2027, så 2027-filen bruker 1G fra 01.05.2026 (136 549 kr) og merker det som ikke bekreftet for 2027. Se [https://rosaasen.github.io/](https://rosaasen.github.io/).

## License

MIT. Copyright (c) 2026 ROSÅSEN AS.
