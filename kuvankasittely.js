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
// keskellä ylhäällä (leveydestä 33–67 %, korkeudesta 12–40 %).
function kirkkaudet(kuva, { tavoite = 0.5, gammaRaja = [0.55, 1.4], pehmennys = 0 } = {}) {
  const { c, x } = kopio(kuva, pehmennys > 0 ? `blur(${pehmennys}px)` : "none");
  const w = c.width, h = c.height, d = x.getImageData(0, 0, w, h).data;
  c.width = 0;
  const y = new Float32Array(w * h), a = new Uint8ClampedArray(w * h);
  const hist = new Uint32Array(256), kasvot = new Uint32Array(256);
  let n = 0, nk = 0;
  const x0 = w * 0.33, x1 = w * 0.67, y0 = h * 0.12, y1 = h * 0.4;
  for (let j = 0, i = 0; j < w * h; j++, i += 4) {
    const v = kirkkaus(d[i], d[i + 1], d[i + 2]);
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
function kasvoprosentit(y, a, w, h, osuudet) {
  const arvot = [];
  for (let py = Math.floor(h * 0.12); py < h * 0.4; py++)
    for (let px = Math.floor(w * 0.33); px < w * 0.67; px++) if (a[py * w + px] > 200) arvot.push(y[py * w + px]);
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
