// Kävijän kuvan käsittely vuosikymmenen painotavan mukaan. Kaikki tehdään selaimessa canvasilla, eikä kuva
// lähde minnekään. Funktiot saavat irrotetun hahmon (canvas, alfa = maski) ja palauttavat uuden canvasin.
// Alkuperäistä hahmoa ei muuteta.
//
// Työnjako: valmistele() tasoittaa kameran vaihtelut (valotus, valkotasapaino) kerran kuvaa kohden.
// Sen jälkeen pohja valitsee aikakauden käsittelyn: seepiavedos, litografia, rasteri, sävykartta tai värisävytys.
// Tyylitellyissä käsittelyissä sävyalue sovitetaan kasvojen mukaan, jotta kasvot erottuvat myös tummalla
// iholla ja huonossa valossa eivätkä muutu yhtenäiseksi mustaksi pinnaksi.

const valmistellut = new WeakMap();

function kangas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

function kopio(kuva, filter = "none") {
  const c = kangas(kuva.width, kuva.height);
  const x = c.getContext("2d", { willReadFrequently: true });
  x.filter = filter;
  x.drawImage(kuva, 0, 0);
  x.filter = "none";
  return { c, x };
}

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function prosentti(hist, n, p) {
  let s = 0;
  for (let i = 0; i < 256; i++) { s += hist[i]; if (s >= n * p) return i; }
  return 255;
}

function satunnainen(siemen) {
  let s = siemen >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const kirkkaus = (r, g, b) => (r * 54 + g * 183 + b * 19) >> 8; // Rec. 709 -painotus kokonaislukuina

// Tasoittaa valotuksen ja valkotasapainon henkilön alueelta. Valkotasapaino lasketaan vain lähes
// harmaista kuvapisteistä (vaatteet, hiukset, silmälasien kehykset), ei ihosta, ja korjaus on maltillinen.
// Tulos tallennetaan, joten sama hahmo tasoitetaan vain kerran.
export function valmistele(hahmo) {
  if (valmistellut.has(hahmo)) return valmistellut.get(hahmo);
  const { c, x } = kopio(hahmo);
  const id = x.getImageData(0, 0, c.width, c.height), d = id.data;
  const hist = new Uint32Array(256);
  let n = 0, sr = 0, sg = 0, sb = 0, nn = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2], y = kirkkaus(r, g, b);
    hist[y]++; n++;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (y > 50 && y < 245 && mx - mn < 0.12 * mx + 6) { sr += r; sg += g; sb += b; nn++; }
  }
  if (n < 100) { valmistellut.set(hahmo, c); return c; }
  const alku = Math.min(prosentti(hist, n, 0.005), 24);
  const kerroin = Math.min(1.6, 245 / Math.max(1, prosentti(hist, n, 0.995) - alku));
  let kertoimet = [1, 1, 1];
  if (nn > n * 0.02) {
    const ka = (sr + sg + sb) / (3 * nn);
    kertoimet = [sr, sg, sb].map((s) => Math.min(1.12, Math.max(0.88, 1 + 0.6 * (ka / (s / nn) - 1))));
  }
  const taulut = kertoimet.map((k) => {
    const t = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) t[v] = (v * k - alku) * kerroin;
    return t;
  });
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    d[i] = taulut[0][d[i]]; d[i + 1] = taulut[1][d[i + 1]]; d[i + 2] = taulut[2][d[i + 2]];
  }
  x.putImageData(id, 0, 0);
  valmistellut.set(hahmo, c);
  return c;
}

// Tyhjentää hahmosta tehdyn tasoitetun kopion (kutsutaan, kun kävijän kuva poistetaan).
export function vapauta(hahmo) {
  const c = hahmo && valmistellut.get(hahmo);
  if (c) { c.width = 0; valmistellut.delete(hahmo); }
}

// Kirkkaudet 0–1 kasvojen mukaan sovitettuna: henkilön sävyalue venytetään (2.–98. prosenttipiste) ja
// kasvojen mediaani siirretään gammalla kohti tavoitetta. Kasvoalue on rintakuvan rajauksessa
// keskellä ylhäällä (leveydestä 33–67 %, korkeudesta 12–40 %). painot korvaavat tavallisen kirkkauspainotuksen
// (punainen, vihreä, sininen; summa 256), esimerkiksi vanhan filmin värinherkkyyden jäljittelyyn.
// kasvoalue on [vasen, oikea, ylä, ala] osuuksina kuvasta.
function kirkkaudet(kuva, { tavoite = 0.5, gammaRaja = [0.55, 1.4], pehmennys = 0, painot = null, kasvoalue = [0.33, 0.67, 0.12, 0.4] } = {}) {
  const { c, x } = kopio(kuva, pehmennys > 0 ? `blur(${pehmennys}px)` : "none");
  const w = c.width, h = c.height, d = x.getImageData(0, 0, w, h).data;
  c.width = 0;
  const y = new Float32Array(w * h), a = new Uint8ClampedArray(w * h);
  const hist = new Uint32Array(256), kasvot = new Uint32Array(256);
  let n = 0, nk = 0;
  const x0 = w * kasvoalue[0], x1 = w * kasvoalue[1], y0 = h * kasvoalue[2], y1 = h * kasvoalue[3];
  for (let j = 0, i = 0; j < w * h; j++, i += 4) {
    const v = painot ? (d[i] * painot[0] + d[i + 1] * painot[1] + d[i + 2] * painot[2]) >> 8 : kirkkaus(d[i], d[i + 1], d[i + 2]);
    y[j] = v; a[j] = d[i + 3];
    if (d[i + 3] > 200) {
      hist[v]++; n++;
      const px = j % w, py = (j - px) / w;
      if (px > x0 && px < x1 && py > y0 && py < y1) { kasvot[v]++; nk++; }
    }
  }
  const p2 = prosentti(hist, n, 0.02), p98 = Math.max(p2 + 1, prosentti(hist, n, 0.98));
  const km = nk > 50 ? prosentti(kasvot, nk, 0.5) : prosentti(hist, n, 0.5);
  const kn = Math.min(0.95, Math.max(0.05, (km - p2) / (p98 - p2)));
  const gamma = Math.min(gammaRaja[1], Math.max(gammaRaja[0], Math.log(tavoite) / Math.log(kn)));
  const taulu = new Float32Array(256);
  for (let v = 0; v < 256; v++) taulu[v] = Math.pow(Math.min(1, Math.max(0, (v - p2) / (p98 - p2))), gamma);
  for (let j = 0; j < y.length; j++) y[j] = taulu[y[j]];
  return { y, a, w, h };
}

function liukuma(pysahdykset) {
  const p = pysahdykset.map(([t, v]) => [t, rgb(v)]);
  const taulu = new Uint8ClampedArray(256 * 3);
  for (let v = 0; v < 256; v++) {
    const t = v / 255;
    let k = 0;
    while (k < p.length - 2 && t > p[k + 1][0]) k++;
    const [ta, a] = p[k], [tb, b] = p[k + 1];
    const s = Math.min(1, Math.max(0, (t - ta) / Math.max(1e-6, tb - ta)));
    for (let c = 0; c < 3; c++) taulu[v * 3 + c] = a[c] + (b[c] - a[c]) * s;
  }
  return taulu;
}

// Sävykartta: kirkkaus värjätään liukumalla (esim. musta → paperi). Kontrasti kasvojen ympärillä
// ja filmirae. Käytetään seepiavedoksessa, 1960-luvun offsetissa ja 1970-luvun kovassa mustavalkoisessa.
export function savykartta(kuva, pysahdykset, { tavoite = 0.5, gammaRaja, kontrasti = 1, rae = 0, pehmennys = 0, siemen = 5 } = {}) {
  const { y, a, w, h } = kirkkaudet(kuva, { tavoite, gammaRaja, pehmennys });
  const taulu = liukuma(pysahdykset), r = satunnainen(siemen);
  const c = kangas(w, h), x = c.getContext("2d");
  const id = x.createImageData(w, h), d = id.data;
  for (let j = 0, i = 0; j < y.length; j++, i += 4) {
    if (!a[j]) continue;
    let l = (y[j] - 0.5) * kontrasti + 0.5;
    if (rae) l += (r() - 0.5) * rae;
    const v = Math.min(255, Math.max(0, Math.round(l * 255))) * 3;
    d[i] = taulu[v]; d[i + 1] = taulu[v + 1]; d[i + 2] = taulu[v + 2]; d[i + 3] = a[j];
  }
  x.putImageData(id, 0, 0);
  return c;
}

// Valokuvapainon seepiavedos (1900- ja 1910-luku): tummat sävyt ruskeaa mustetta, vaaleat paperin väriä,
// hieman pehmeyttä ja raetta kuten aikakauden objektiiveissa ja vedoksissa.
export function seepiavedos(kuva, { paperi = "#e8d6a4", muste = "#2a1a0e" } = {}) {
  return savykartta(kuva, [[0, muste], [0.38, "#6e4a2a"], [0.72, "#b8935f"], [1, paperi]], {
    tavoite: 0.5, gammaRaja: [0.65, 1.3], kontrasti: 1.05, rae: 0.07, pehmennys: Math.max(0.6, kuva.width / 900),
  });
}

// Kasvoalueen kirkkauksien prosenttipisteet (sama alue kuin kirkkaudet-funktiossa).
function kasvoprosentit(y, a, w, h, osuudet, [x0, x1, y0, y1] = [0.33, 0.67, 0.12, 0.4]) {
  const arvot = [];
  for (let py = Math.floor(h * y0); py < h * y1; py++)
    for (let px = Math.floor(w * x0); px < w * x1; px++) if (a[py * w + px] > 200) arvot.push(y[py * w + px]);
  if (arvot.length < 50) return null;
  arvot.sort((p, q) => p - q);
  return osuudet.map((o) => arvot[Math.min(arvot.length - 1, Math.floor(arvot.length * o))]);
}

// Litografinen väripinta (1930-luku): kuva pehmennetään ennen porrastusta, jotta pinnat ovat selkeitä
// eivätkä täplikkäitä. Varit tummasta vaaleaan. Sävyrajat otetaan kasvojen omista sävyistä: noin viidennes
// kasvoista (piirteet ja varjot) painuu tummimpaan väriin ja vaaleimmat kohdat paperiin, loput keskiväriin.
// Näin kasvoissa on piirteet ihonväristä ja valaistuksesta riippumatta.
export function litografia(kuva, varit, { osuudet = [0.22, 0.84] } = {}) {
  const { y, a, w, h } = kirkkaudet(kuva, { tavoite: 0.5, gammaRaja: [0.5, 1.6], pehmennys: Math.max(1, kuva.width / 260) });
  const k = kasvoprosentit(y, a, w, h, osuudet) || [0.34, 0.66];
  const ala = Math.min(0.7, Math.max(0.1, k[0]));
  const rajat = [ala, Math.min(0.94, Math.max(ala + 0.15, k[1]))];
  const p = varit.map(rgb);
  const c = kangas(w, h), x = c.getContext("2d");
  const id = x.createImageData(w, h), d = id.data;
  for (let j = 0, i = 0; j < y.length; j++, i += 4) {
    if (!a[j]) continue;
    const v = p[y[j] < rajat[0] ? 0 : y[j] < rajat[1] ? 1 : 2];
    d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = a[j];
  }
  x.putImageData(id, 0, 0);
  return c;
}

const pehmea = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

// Laatikkosuodin integraalikuvalla: jokainen arvo korvataan (2r+1)²-ruudun keskiarvolla. Toimii lineaarisessa ajassa.
function laatikko(src, w, h, r) {
  const W = w + 1, I = new Float64Array(W * (h + 1));
  for (let py = 0; py < h; py++) {
    let rivi = 0;
    for (let px = 0; px < w; px++) { rivi += src[py * w + px]; I[(py + 1) * W + px + 1] = I[py * W + px + 1] + rivi; }
  }
  const out = new Float32Array(w * h);
  for (let py = 0; py < h; py++) {
    const y1 = Math.max(0, py - r), y2 = Math.min(h, py + r + 1);
    for (let px = 0; px < w; px++) {
      const x1 = Math.max(0, px - r), x2 = Math.min(w, px + r + 1);
      out[py * w + px] = (I[y2 * W + x2] - I[y1 * W + x2] - I[y2 * W + x1] + I[y1 * W + x1]) / ((y2 - y1) * (x2 - x1));
    }
  }
  return out;
}

// Gaussin sumennuksen likiarvo kolmella laatikkosuotimella.
function sumea(src, w, h, sigma) {
  const r = Math.max(1, Math.round(sigma));
  return laatikko(laatikko(laatikko(src, w, h, r), w, h, r), w, h, r);
}

// Ohjattu suodin (guided filter) kuvalla itsellään: tasoittaa pinnat mutta säilyttää reunat. eps määrää,
// kuinka suuret sävyerot tulkitaan reunoiksi (hajonnan neliö, sävyt 0–1).
function reunatSailyttaen(I, w, h, r, eps) {
  const II = new Float32Array(I.length);
  for (let j = 0; j < I.length; j++) II[j] = I[j] * I[j];
  const ka = laatikko(I, w, h, r), ka2 = laatikko(II, w, h, r);
  const A = new Float32Array(I.length), B = new Float32Array(I.length);
  for (let j = 0; j < I.length; j++) {
    const v = Math.max(0, ka2[j] - ka[j] * ka[j]);
    A[j] = v / (v + eps); B[j] = ka[j] - A[j] * ka[j];
  }
  const kA = laatikko(A, w, h, r), kB = laatikko(B, w, h, r);
  const q = new Float32Array(I.length);
  for (let j = 0; j < I.length; j++) q[j] = kA[j] * I[j] + kB[j];
  return q;
}

// Ortokromaattinen filmi oli herkkä sinisellä ja vihreällä mutta sokea punaiselle: huulet, posket ja punoittava iho
// tummuvat ja rypyt korostuvat. Muunnos 0,5 · (G + B) on Luo ym. (2021) Time-Travel Rephotography -julkaisusta.
const ORTOKROMAATTINEN = [0, 128, 128];

// 1930-luvun muotokuvan mitat Tannerin (kevyt) ja Ukko-Pekan (voimakas) vaalijulisteista, ks.
// TUTKIMUS-1930-MUOTOKUVA.md. valosuhde: kasvojen valoisan ja varjoisan posken suhde. taustasuhde: taustan
// kirkkaus varjopuolella suhteessa valopuoleen (vastavaihtelu: valaistun puolen takana tumma, varjopuolen takana
// vaalea). poskiTaustaan: valaistun posken suhde saman puolen taustaan.
const VALO_1930 = {
  kevyt: { valosuhde: 1.6, taustasuhde: 1.7, poskiTaustaan: 3.1 },
  voimakas: { valosuhde: 2.6, taustasuhde: 3.8, poskiTaustaan: 3.4 },
};
// Sävyalueen päät ennen paperia: esimerkeissä tummin sävy on noin 12 % ja vaalein noin 73 % paperilla.
const MUSTA_1930 = 0.12, VALKOINEN_1930 = 0.85;

// Filmin ja paperin ominaiskäyrä: loiva S, jonka varvas ja olka taittavat mustat ja valot pehmeästi.
function ominaiskayra(x) {
  const g = 2.4, t = Math.tanh(g * 0.5);
  return MUSTA_1930 + (VALKOINEN_1930 - MUSTA_1930) * 0.5 * (1 + Math.tanh(g * (x - 0.5)) / t);
}

const mediaani = (t) => { const s = Float32Array.from(t).sort(); return s.length ? s[s.length >> 1] : 0; };
const savyVari = (v) => [Math.round(v * 255), Math.round(v * 252), Math.round(v * 246)];

// Hahmon keskikohta ja puolileveys riveittäin maskista, tasoitettuna pystysuunnassa. Rivit, joilla hahmoa ei
// ole, saavat lähimmän rivin arvot.
function hahmonRivit(a, w, h) {
  const keski = new Float32Array(h).fill(NaN), puoli = new Float32Array(h).fill(NaN);
  for (let py = 0; py < h; py++) {
    let v = -1, o = -1;
    for (let px = 0; px < w; px++) if (a[py * w + px] > 128) { if (v < 0) v = px; o = px; }
    if (v >= 0) { keski[py] = (v + o) / 2; puoli[py] = Math.max(1, (o - v) / 2); }
  }
  const tayta = (t, oletus) => {
    let e = NaN;
    for (let py = 0; py < h; py++) { if (isNaN(t[py])) t[py] = e; else e = t[py]; }
    for (let py = h - 1; py >= 0; py--) { if (isNaN(t[py])) t[py] = e; else e = t[py]; }
    for (let py = 0; py < h; py++) if (isNaN(t[py])) t[py] = oletus;
    const r = Math.max(2, Math.round(h / 15)), tulos = new Float32Array(h);
    for (let py = 0; py < h; py++) {
      let s = 0, n = 0;
      for (let k = Math.max(0, py - r); k <= Math.min(h - 1, py + r); k++) { s += t[k]; n++; }
      tulos[py] = s / n;
    }
    return tulos;
  };
  return { keski: tayta(keski, w / 2), puoli: tayta(puoli, w / 6) };
}

// 1930-luvun ehdokasjulisteen muotokuva (Tannerin ja Ukko-Pekan julisteiden mukaan). Palauttaa L × K -kokoisen
// kuvan, jossa on studiotausta ja retusoitu mustavalkoinen muotokuva. Vaiheet aikakauden kuvanteon järjestyksessä:
// 1. Ortokromaattinen filmi: harmaasävyt 0,5 · (G + B).
// 2. Negatiivin retusointi: iho ja pinnat tasoitetaan reunat säilyttävällä suotimella, mutta piirteet, rypyt ja
//    hienoin rakenne jäävät. Piirteiden reunoille ohut tumma viiva kuin retusoijan kynällä.
// 3. Objektiivi täydellä aukolla: terävä kasvoilta, pehmenee reunoille, valot hehkuvat hieman.
// 4. Studiovalo sivulta: kasvojen toinen puoli varjoon. Varjon raja seuraa pään muotoa ja kasvojen tasoja.
//    Voimakkuus haetaan niin, että poskien suhde vastaa esimerkkejä (kevyt 1,6 : 1, voimakas 2,6 : 1).
// 5. Valotus kasvojen mukaan: valaistu poski asetetaan kuvan valoisimmaksi alueeksi. Tummempi iho jää
//    tummemmaksi kuin vaalea, mutta piirteet erottuvat aina.
// 6. Tausta vastavaihtelussa: valopuolella tumma, varjopuolella vaalea, tasot kasvojen mitatuista sävyistä.
// 7. Ominaiskäyrä: harmaat mustat ja pehmeästi taittuvat valot. Ei rasteria, raetta eikä vaurioita.
// Rajaus on tiivis kuten esimerkeissä: pää täyttää noin 68 % kuvan korkeudesta, päälaki lähellä yläreunaa.
// voimakkuus: 0 = Tanner, 1 = Ukko-Pekka. valo: "vasen" tai "oikea" katsojan suunnasta.
export function muotokuva1930(kuva, L, K, { voimakkuus = 0.5, valo = "vasen", siemen = 11 } = {}) {
  const t = Math.min(1, Math.max(0, voimakkuus)), lerp = (k) => VALO_1930.kevyt[k] + (VALO_1930.voimakas[k] - VALO_1930.kevyt[k]) * t;
  const kasvoalue = [0.4, 0.6, 0.18, 0.4];
  const { y, a, w, h } = kirkkaudet(kuva, { tavoite: 0.5, gammaRaja: [0.6, 1.5], painot: ORTOKROMAATTINEN, kasvoalue });
  const paa = w / 3, puolipaa = paa / 2, suunta = valo === "oikea" ? -1 : 1;
  // Hahmon rajaus on noin kolmen pään levyinen. Posket ovat noin 0,85–1,0 pään leveyttä päälaen alapuolella ja
  // 0,15–0,3 pään leveyttä kasvojen keskilinjasta sivuun. Mittausalueet valo- ja varjopuolella:
  const rivit = hahmonRivit(a, w, h);
  let ylin = 0;
  for (let py = 0; py < h; py++) { let n = 0; for (let px = 0; px < w; px += 4) if (a[py * w + px] > 128) n++; if (n > w * 0.0025) { ylin = py; break; } }
  const poskiY = Math.min(h - 2, Math.round(ylin + 0.92 * paa)), xk = rivit.keski[poskiY];
  const poskialue = (puoli) => {
    const x0 = Math.round(xk + puoli * paa * 0.15), x1 = Math.round(xk + puoli * paa * 0.3);
    return [Math.min(x0, x1), Math.max(x0, x1), Math.round(poskiY - paa * 0.08), Math.round(poskiY + paa * 0.08)];
  };
  const valoalue = poskialue(-suunta), varjoalue = poskialue(suunta);
  // Alkuperäisen ihon kirkkaus ennen tasoitusta: tummempi iho valotetaan hieman tummemmaksi.
  const raaka = (() => {
    const x = kuva.getContext("2d", { willReadFrequently: true }), [x0, x1, y0, y1] = valoalue;
    const d = x.getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data, v = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) v.push((d[i + 1] + d[i + 2]) / 510);
    return v.length ? mediaani(v) : 0.6;
  })();
  const tavoitePoski = Math.min(0.7, Math.max(0.54, 0.52 + 0.2 * raaka));

  // Kasvot valotetaan kuten studiossa: ylivalottunut tai hyvin tasainen kasvoalue venytetään.
  const f = kasvoprosentit(y, a, w, h, [0.05, 0.5, 0.95], kasvoalue);
  if (f) {
    const [f5, f50, f95] = f;
    const s = Math.min(2, Math.max(1, 0.55 / Math.max(0.05, f95 - f5))), keski = Math.min(f50, 0.6);
    for (let j = 0; j < y.length; j++) y[j] = Math.min(1, Math.max(0, keski + (y[j] - f50) * s));
  }
  // 2. Retusointi: maltillinen tasoitus, jotta rypyt ja luonne säilyvät.
  const q = reunatSailyttaen(y, w, h, Math.max(2, Math.round(w / 150)), 0.0016);
  const p = sumea(q, w, h, Math.max(1, w / 450));
  const muoto = sumea(p, w, h, w / 35);
  const s1 = sumea(q, w, h, Math.max(0.8, w / 650)), s2 = sumea(q, w, h, Math.max(1.4, w / 380));
  const hieno = sumea(y, w, h, Math.max(1, w / 500));
  // Irrotuksen reunaan jäävä kapea kaistale alkuperäistä taustaa poistetaan kaventamalla maskia hieman.
  const peitto = new Float32Array(q.length);
  for (let j = 0; j < q.length; j++) peitto[j] = a[j] / 255;
  const kavennettu = laatikko(peitto, w, h, Math.max(2, Math.round(w / 220)));
  // 3. Objektiivi.
  const pehmeampi = sumea(p, w, h, w / 140);
  const valot = new Float32Array(p.length);
  for (let j = 0; j < p.length; j++) valot[j] = a[j] > 128 ? Math.max(0, p[j] - 0.72) : 0;
  const hehku = sumea(valot, w, h, w / 45);
  const tasot = sumea(p, w, h, w / 90);

  // Pohjasävy B ja varjon paino D jokaiselle kuvapisteelle.
  const B = new Float32Array(w * h), D = new Float32Array(w * h);
  const rajaAlku = -0.05 - 0.15 * t, rajaLoppu = 0.5 - 0.3 * t;
  const cx = xk, cy = ylin + paa * 0.75;
  for (let py = 0, j = 0; py < h; py++) for (let px = 0; px < w; px++, j++) {
    if (!a[j]) continue;
    const et = Math.hypot((px - cx) / w, (py - cy) / (w * 1.2));
    const reuna = pehmea(0.2, 0.6, et);
    const pohja = p[j] + (pehmeampi[j] - p[j]) * reuna;
    let v = pohja + 0.25 * (pohja - muoto[j]);
    v -= 0.18 * pehmea(0.012, 0.045, s2[j] - s1[j]) * (1 - 0.8 * reuna);
    v += 0.45 * (y[j] - hieno[j]) * (1 - reuna);
    v = 1 - (1 - v) * (1 - Math.min(0.3, hehku[j] * 1.6));
    // Studiovalo ja retusoijan tummennus: hartiat ja reunat tummuvat.
    v *= 1 - 0.4 * pehmea(0.22, 0.75, et);
    B[j] = Math.min(1, Math.max(0, v));
    // 4. Sivuvalon varjo: raja kaartuu pään muodon mukaan, vaaleat tasot pysyvät valossa pidempään. Kevyessä
    // valossa (Tanner) raja on pehmeä ja poskella, voimakkaassa (Ukko-Pekka) kova ja lähellä nenänvartta.
    const u = suunta * (px - rivit.keski[py]) / Math.min(rivit.puoli[py], puolipaa) - 0.7 * (tasot[j] - 0.5);
    D[j] = 0.85 * pehmea(rajaAlku, rajaLoppu, u) + 0.15 * pehmea(-1.2, 0.5, u);
  }

  // 4–5. Varjon voimakkuus k ja valotus γ haetaan mittaamalla poskista: valaistu poski tavoitesävyyn ja
  // poskien suhde esimerkkien mukaiseksi.
  const otos = ([x0, x1, y0, y1]) => {
    const b = [], dd = [];
    for (let py = Math.max(0, y0); py < Math.min(h, y1); py++)
      for (let px = Math.max(0, x0); px < Math.min(w, x1); px++) { const j = py * w + px; if (a[j] > 200) { b.push(B[j]); dd.push(D[j]); } }
    return { b, d: dd };
  };
  const ov = otos(valoalue), ot = otos(varjoalue);
  const savy = (b, d, k, g) => ominaiskayra(Math.pow(Math.max(1e-4, b * (1 - k * d)), g));
  const poski = (o, k, g) => mediaani(o.b.map((b, i) => savy(b, o.d[i], k, g)));
  const valotus = (k) => {
    let ala = 0.25, yla = 4;
    for (let i = 0; i < 24; i++) { const g = Math.sqrt(ala * yla); if (poski(ov, k, g) > tavoitePoski) ala = g; else yla = g; }
    return Math.sqrt(ala * yla);
  };
  let k = 0.5, gamma = 1;
  if (ov.b.length > 20 && ot.b.length > 20) {
    const tavoite = lerp("valosuhde");
    let ala = 0, yla = 0.95;
    for (let i = 0; i < 18; i++) {
      k = (ala + yla) / 2; gamma = valotus(k);
      if (poski(ov, k, gamma) / Math.max(1e-3, poski(ot, k, gamma)) < tavoite) ala = k; else yla = k;
    }
    k = (ala + yla) / 2; gamma = valotus(k);
  }
  const poskiValo = ov.b.length ? poski(ov, k, gamma) : tavoitePoski;
  const poskiVarjo = ot.b.length ? poski(ot, k, gamma) : tavoitePoski / lerp("valosuhde");

  // Muotokuva omaan kuvaansa hahmon tarkkuudella.
  const r = satunnainen(siemen);
  const kuvio = kangas(w, h), kx = kuvio.getContext("2d");
  const id = kx.createImageData(w, h), d = id.data;
  for (let j = 0; j < w * h; j++) {
    if (!a[j]) continue;
    const [R, G, Bb] = savyVari(savy(B[j], D[j], k, gamma) + (r() - 0.5) * 0.008);
    d[j * 4] = R; d[j * 4 + 1] = G; d[j * 4 + 2] = Bb;
    d[j * 4 + 3] = Math.round(a[j] * pehmea(0.6, 0.97, kavennettu[j]));
  }
  kx.putImageData(id, 0, 0);

  // 6. Tausta vastavaihtelussa ja tiivis rajaus.
  const mitta = 0.68 * K / (1.3 * paa);
  const dx = L / 2 - xk * mitta, dy = 0.03 * K - ylin * mitta;
  const taustaValo = poskiValo / lerp("poskiTaustaan");
  const taustaVarjo = Math.min(0.75, taustaValo * lerp("taustasuhde"));
  const c = kangas(L, K), x = c.getContext("2d");
  const tid = x.createImageData(L, K), td = tid.data, fx = L / 2;
  for (let py = 0, i = 0; py < K; py++) for (let px = 0; px < L; px++, i += 4) {
    const s = pehmea(-0.7, 0.9, suunta * (px - fx) / (L / 2));
    const v = (taustaValo + (taustaVarjo - taustaValo) * s) * (1 - 0.12 * py / K) + (r() - 0.5) * 0.006;
    const [R, G, Bb] = savyVari(v);
    td[i] = R; td[i + 1] = G; td[i + 2] = Bb; td[i + 3] = 255;
  }
  x.putImageData(tid, 0, 0);
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
  x.drawImage(kuvio, dx, dy, w * mitta, h * mitta);
  kuvio.width = 0;
  c.mittaus = { poskiValo, poskiVarjo, taustaValo, taustaVarjo, varjo: k, gamma, tavoitePoski, valoalue, varjoalue, mitta, dx, dy, w, h };
  return c;
}

// Sanomalehden ja aikakauslehden rasteri (1940–1950-luku): pisteet 45 asteen kulmassa paperin päällä.
// Pisteen pinta-ala vastaa tummuutta, ja tummimmissa kohdissa pisteet sulautuvat yhteen kuten painossa.
// pisteita = rasteripisteitä kuvan leveydellä.
export function rasteri(kuva, { pisteita = 80, muste = "#1c1712", paperi = "#f3ead6", kulma = Math.PI / 4, tavoite = 0.55 } = {}) {
  const solu = kuva.width / pisteita;
  const { y, a, w, h } = kirkkaudet(kuva, { tavoite, gammaRaja: [0.5, 1.4], pehmennys: solu * 0.35 });
  const c = kangas(w, h), x = c.getContext("2d");
  x.fillStyle = paperi; x.fillRect(0, 0, w, h);
  x.fillStyle = muste;
  const cos = Math.cos(kulma), sin = Math.sin(kulma), puoli = Math.hypot(w, h) / 2, cx = w / 2, cy = h / 2;
  for (let v = -puoli; v < puoli; v += solu) {
    for (let u = -puoli; u < puoli; u += solu) {
      const px = cx + u * cos - v * sin, py = cy + u * sin + v * cos;
      if (px < 0 || py < 0 || px >= w || py >= h) continue;
      const j = (py | 0) * w + (px | 0);
      if (a[j] < 30) continue;
      const sade = solu * 0.72 * Math.sqrt(1 - y[j]);
      if (sade < 0.35) continue;
      x.beginPath(); x.arc(px, py, sade, 0, Math.PI * 2); x.fill();
    }
  }
  x.globalCompositeOperation = "destination-in";
  x.drawImage(kuva, 0, 0);
  return c;
}

// Värisävytys värivalokuville (1980–2010): kylläisyys, kontrasti, tummien sävyjen nosto (haalistunut
// vedos), värisävy kertoimina [r, g, b] ja rae.
export function varisavy(kuva, { kyllaisyys = 1, kontrasti = 1, nosto = 0, savy = [1, 1, 1], rae = 0, pehmennys = 0, siemen = 9 } = {}) {
  const { c, x } = kopio(kuva, pehmennys > 0 ? `blur(${pehmennys}px)` : "none");
  const id = x.getImageData(0, 0, c.width, c.height), d = id.data, r = satunnainen(siemen);
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    const kohina = rae ? (r() - 0.5) * rae : 0;
    for (let k = 0; k < 3; k++) {
      let v = d[i + k] / 255;
      v = l + (v - l) * kyllaisyys;
      v = (v - 0.5) * kontrasti + 0.5;
      v = nosto + v * (1 - nosto);
      d[i + k] = Math.round((v * savy[k] + kohina) * 255);
    }
  }
  x.putImageData(id, 0, 0);
  return c;
}

// Pehmeä studiohehku (1990-luku): sumennettu kopio vaalentaa kuvaa "screen"-sekoituksella.
export function hehku(kuva, { maara = 0.25, sade = kuva.width / 60 } = {}) {
  const { c, x } = kopio(kuva);
  x.globalCompositeOperation = "screen"; x.globalAlpha = maara; x.filter = `blur(${sade}px)`;
  x.drawImage(kuva, 0, 0);
  x.globalCompositeOperation = "destination-in"; x.globalAlpha = 1; x.filter = "none";
  x.drawImage(kuva, 0, 0);
  return c;
}

// Taustan valo hahmon reunoilla: taustan väri heijastuu reunoille, jolloin hahmo ei näytä päälle
// liimatulta. Rajauksen suorilla reunoilla (sivut ja alareuna) ei ole valoa, koska kuva jatkuu niiden yli.
export function valoreuna(kuva, vari, { leveys = kuva.width / 40, voimakkuus = 0.35 } = {}) {
  const w = kuva.width, h = kuva.height, p = Math.ceil(leveys * 3);
  const laaja = kangas(w + 2 * p, h + p), lx = laaja.getContext("2d");
  lx.drawImage(kuva, p, 0);
  lx.drawImage(kuva, 0, 0, 1, h, 0, 0, p, h); // vasen reuna jatkuu
  lx.drawImage(kuva, w - 1, 0, 1, h, p + w, 0, p, h); // oikea reuna jatkuu
  lx.drawImage(kuva, 0, h - 1, w, 1, p, h, w, p); // alareuna jatkuu
  const reuna = kangas(w, h), rx = reuna.getContext("2d");
  rx.fillStyle = vari; rx.fillRect(0, 0, w, h);
  rx.globalCompositeOperation = "destination-out"; rx.filter = `blur(${leveys}px)`;
  rx.drawImage(laaja, -p, 0);
  laaja.width = 0;
  const { c, x } = kopio(kuva);
  x.globalCompositeOperation = "source-atop"; x.globalAlpha = voimakkuus;
  x.drawImage(reuna, 0, 0);
  reuna.width = 0;
  return c;
}
