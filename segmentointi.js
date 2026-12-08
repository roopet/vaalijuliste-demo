// Henkilön irrottaminen taustasta paikallisesti (MediaPipe Image Segmenter, selfie_segmenter).
// Ei kasvojentunnistusta: malli luokittelee vain jokaisen kuvapisteen "henkilö / tausta".
// Kirjasto, wasm-tiedostot ja malli ladataan tämän sovelluksen omasta kansiosta, ei verkosta.

import { FilesetResolver, ImageSegmenter } from "./vendor/tasks-vision/vision_bundle.mjs";

let lataus = null;

export function lataaSegmentoija() {
  if (!lataus) {
    lataus = (async () => {
      const wasm = new URL("./vendor/tasks-vision/wasm", import.meta.url).href;
      const malli = new URL("./models/selfie_segmenter.tflite", import.meta.url).href;
      const fileset = await FilesetResolver.forVisionTasks(wasm);
      return ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: malli, delegate: "CPU" },
        runningMode: "IMAGE",
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
    })();
    lataus.catch(() => { lataus = null; });
  }
  return lataus;
}

function keskiarvo(arvot, w, h, x0, y0, x1, y1) {
  let s = 0, n = 0;
  for (let y = Math.floor(y0 * h); y < Math.floor(y1 * h); y++)
    for (let x = Math.floor(x0 * w); x < Math.floor(x1 * w); x++) { s += arvot[y * w + x]; n++; }
  return n ? s / n : 0;
}

// Suurin yhtenäinen alue, jossa arvo ylittää kynnyksen (4-naapurusto). Palauttaa 0/1-taulukon ja koon.
function suurinYhtenainen(arvot, w, h, kynnys) {
  const nimet = new Int32Array(w * h), pino = new Int32Array(w * h);
  let seuraava = 0, suurin = 0, suurinKoko = 0;
  for (let i = 0; i < w * h; i++) {
    if (arvot[i] <= kynnys || nimet[i]) continue;
    seuraava++;
    let koko = 0, p = 0;
    pino[p++] = i; nimet[i] = seuraava;
    while (p) {
      const j = pino[--p], x = j % w;
      koko++;
      if (x > 0 && !nimet[j - 1] && arvot[j - 1] > kynnys) { nimet[j - 1] = seuraava; pino[p++] = j - 1; }
      if (x < w - 1 && !nimet[j + 1] && arvot[j + 1] > kynnys) { nimet[j + 1] = seuraava; pino[p++] = j + 1; }
      if (j >= w && !nimet[j - w] && arvot[j - w] > kynnys) { nimet[j - w] = seuraava; pino[p++] = j - w; }
      if (j < w * (h - 1) && !nimet[j + w] && arvot[j + w] > kynnys) { nimet[j + w] = seuraava; pino[p++] = j + w; }
    }
    if (koko > suurinKoko) { suurinKoko = koko; suurin = seuraava; }
  }
  const alue = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) alue[i] = suurin && nimet[i] === suurin ? 1 : 0;
  return { alue, koko: suurinKoko };
}

// Etäisyys lähimpään alueen pisteeseen pikseleinä (kaksivaiheinen viistoetäisyys, painot 3 ja 4).
function etaisyys(alue, w, h) {
  const d = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = alue[i] ? 0 : 1e9;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + 3);
    if (y > 0) {
      v = Math.min(v, d[i - w] + 3);
      if (x > 0) v = Math.min(v, d[i - w - 1] + 4);
      if (x < w - 1) v = Math.min(v, d[i - w + 1] + 4);
    }
    d[i] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; let v = d[i];
    if (x < w - 1) v = Math.min(v, d[i + 1] + 3);
    if (y < h - 1) {
      v = Math.min(v, d[i + w] + 3);
      if (x < w - 1) v = Math.min(v, d[i + w + 1] + 4);
      if (x > 0) v = Math.min(v, d[i + w - 1] + 4);
    }
    d[i] = v;
  }
  for (let i = 0; i < w * h; i++) d[i] /= 3;
  return d;
}

// Poistaa maskista irralliset ja kiinni olevat taustan palat, esim. bannerin, kasvin tai valaisimen,
// jonka malli on epävarmasti tulkinnut henkilöksi. Henkilön ydin on suurin alue, jossa malli on varma
// (yli 0,9). Siitä hyväksytään vain kapea reunavyöhyke (hiukset, olkapäiden reunat); kauempana olevat
// epävarmat alueet häivytetään pois, vaikka ne koskettaisivat henkilöä.
function siistiMaski(arvot, w, h) {
  let { alue, koko } = suurinYhtenainen(arvot, w, h, 0.9);
  if (koko < w * h * 0.01) ({ alue, koko } = suurinYhtenainen(arvot, w, h, 0.5)); // hämärä kuva: malli ei ole varma
  if (!koko) return;
  const d = etaisyys(alue, w, h);
  const raja = Math.max(w, h) * 0.022, liuku = raja * 0.4;
  for (let i = 0; i < w * h; i++) {
    if (d[i] > raja) arvot[i] = 0;
    else if (d[i] > raja - liuku) arvot[i] *= (raja - d[i]) / liuku;
  }
}

// Rintakuvan rajaus pään mukaan. Pään leveys ja keskikohta mitataan maskin yläosasta (10–30 % henkilön
// korkeudesta), ja kuva rajataan noin 3 pään levyiseksi ja 3,6 pään korkuiseksi. Näin kasvot ovat
// julisteessa yhtä suuret riippumatta siitä, kuinka kaukana kamerasta kävijä seisoi.
// Palauttaa rajauksen lähdekuvan pikseleinä tai null, jos päätä ei löydy.
function paanRajaus(arvot, mw, mh, W, H) {
  let ylin = -1;
  for (let y = 0; y < mh && ylin < 0; y++) {
    let n = 0;
    for (let x = 0; x < mw; x++) if (arvot[y * mw + x] > 0.5) n++;
    if (n > mw * 0.01) ylin = y;
  }
  if (ylin < 0) return null;
  const korkeus = mh - ylin, leveydet = [], kesket = [];
  for (let y = Math.round(ylin + korkeus * 0.1); y <= Math.round(ylin + korkeus * 0.3) && y < mh; y++) {
    let v = -1, o = -1;
    for (let x = 0; x < mw; x++) if (arvot[y * mw + x] > 0.5) { if (v < 0) v = x; o = x; }
    if (v >= 0) { leveydet.push(o - v + 1); kesket.push((v + o + 1) / 2); }
  }
  if (leveydet.length < 3) return null;
  const jarjesta = (t) => t.slice().sort((a, b) => a - b);
  const sx = W / mw, sy = H / mh;
  const paa = jarjesta(leveydet)[Math.floor(leveydet.length * 0.3)] * sx; // 30. prosenttipiste: hartiat eivät vääristä
  const keski = jarjesta(kesket)[kesket.length >> 1] * sx;
  if (paa < W * 0.06) return null;
  const l = Math.min(W, 3 * paa);
  const y = Math.max(0, ylin * sy - 0.15 * paa);
  const k = Math.min(H - y, 3.6 * paa);
  const x = Math.min(W - l, Math.max(0, keski - l / 2));
  return { x, y, l, k };
}

// Palauttaa { hahmo: canvas } tai { virhe: "..." }. Lähdekuvaa ei muuteta.
export async function irrotaHenkilo(lahde) {
  const seg = await lataaSegmentoija();
  const tulos = seg.segment(lahde);
  let arvot, mw, mh;
  try {
    const maskit = tulos.confidenceMasks || [];
    if (!maskit.length) return { virhe: "Taustanpoisto ei tuottanut tulosta." };
    const m = maskit[maskit.length - 1];
    mw = m.width; mh = m.height;
    arvot = Float32Array.from(m.getAsFloat32Array());
  } finally {
    tulos.close();
  }

  // Varmistetaan maskin suunta: henkilön pitäisi olla kuvan keskellä alhaalla.
  const keski = keskiarvo(arvot, mw, mh, 0.35, 0.5, 0.65, 0.95);
  const kulmat = (keskiarvo(arvot, mw, mh, 0, 0, 0.12, 0.2) + keskiarvo(arvot, mw, mh, 0.88, 0, 1, 0.2)) / 2;
  if (keski < kulmat) for (let i = 0; i < arvot.length; i++) arvot[i] = 1 - arvot[i];
  siistiMaski(arvot, mw, mh);

  // Rajauslaatikko ja henkilön osuus kuvasta
  let minX = mw, minY = mh, maxX = -1, maxY = -1, n = 0;
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    if (arvot[y * mw + x] > 0.5) { n++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  if (n / (mw * mh) < 0.03) { arvot.fill(0); return { virhe: "Kuvasta ei löytynyt henkilöä. Kokeile uudelleen niin, että olet kuvan keskellä." }; }

  // Maski kuvaksi: pehmeä reuna
  const mc = document.createElement("canvas"); mc.width = mw; mc.height = mh;
  const mctx = mc.getContext("2d");
  const id = mctx.createImageData(mw, mh);
  for (let i = 0; i < arvot.length; i++) {
    const a = Math.min(1, Math.max(0, (arvot[i] - 0.3) / 0.4));
    id.data[i * 4 + 3] = Math.round(a * 255);
  }
  mctx.putImageData(id, 0, 0);

  const W = lahde.width, H = lahde.height;
  const sx = W / mw, sy = H / mh;
  const paa = paanRajaus(arvot, mw, mh, W, H);
  arvot.fill(0);
  let rx, ry, rw, rh;
  if (paa) {
    ({ x: rx, y: ry, l: rw, k: rh } = paa);
  } else { // varalla koko henkilön rajaus, alareuna kuvan alareunaan asti
    const pad = 0.04 * W;
    rx = Math.max(0, minX * sx - pad); ry = Math.max(0, minY * sy - pad);
    rw = Math.min(W, (maxX + 1) * sx + pad) - rx;
    rh = H - ry;
  }

  const hahmo = document.createElement("canvas"); hahmo.width = Math.round(rw); hahmo.height = Math.round(rh);
  const h = hahmo.getContext("2d");
  h.drawImage(lahde, rx, ry, rw, rh, 0, 0, rw, rh);
  h.globalCompositeOperation = "destination-in";
  h.imageSmoothingEnabled = true;
  h.filter = "blur(1.5px)";
  h.drawImage(mc, rx / sx, ry / sy, rw / sx, rh / sy, 0, 0, rw, rh);

  mc.width = 0; // vapautetaan maski
  return { hahmo };
}
