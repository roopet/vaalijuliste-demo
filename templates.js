// Julistepohjat. Kaikki piirretään paikallisesti canvasille.
// Taustakuvat haetaan kansiosta taustat/ (ks. taustat.js ja LUEMINUT.md). Jos kuvaa ei ole,
// pohja piirtää väliaikaisen taustan koodilla. Tekstit ja valokuva tehdään aina paikallisesti.

import { MERKINTA, NIMIRIVIT } from "./data.js";
import { taustakuva, tekstikuva } from "./taustat.js";

export const LEVEYS = 1240; // A4 150 dpi
export const KORKEUS = 1754;

// Fontit ovat kansiossa fontit/ (ks. fontit.js). Ensimmäinen nimi on oma fontti, loput varafontteja.
// Times New Roman on kaikissa Windows- ja Mac-koneissa, joten sitä ei ole kansiossa.
const KAPEA = '"Barlow Condensed", "Bahnschrift Condensed", "Arial Narrow", Impact, sans-serif';
const RASKAS = '"Archivo Black", "Arial Black", Impact, sans-serif';
const PERUS = 'Inter, "Segoe UI", Arial, sans-serif';
const KASIALA = 'Caveat, "Segoe Script", cursive';
const FRAKTUURA = 'UnifrakturMaguntia, "Old English Text MT", Georgia, serif';
const ANTIIKVA = '"Old Standard TT", "Book Antiqua", Georgia, serif';
const TIIVIS = 'Anton, Haettenschweiler, Impact, sans-serif';
const RASKAS_KAPEA = '"Libre Franklin", "Franklin Gothic Heavy", "Arial Black", Impact, sans-serif';
const PENSSELI = 'Yesteryear, "Brush Script MT", cursive';
const PYOREA = '"Fraunces Soft", "Cooper Black", "Arial Black", serif';
const GEOMETRINEN = 'Poppins, "Century Gothic", sans-serif';
const KIRJA = '"Times New Roman", Times, serif';
const LEVEA = `Barlow, ${PERUS}`;

// Teemakohtainen korostusväri. Väreillä ei viitata yksittäisiin puolueisiin.
const VARIT = {
  tyo: "#c0392b", koti: "#d35400", tasaarvo: "#8e3b8f", nuoret: "#e67e22",
  koulutus: "#1f4e8c", rauha: "#2b5f9e", luonto: "#2e7d32", terveys: "#0f7c7a",
};

/* ---------- apufunktiot ---------- */

function satunnainen(siemen) {
  let s = siemen >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function paperi(ctx, vari, voimakkuus = 0.05) {
  ctx.fillStyle = vari;
  ctx.fillRect(0, 0, LEVEYS, KORKEUS);
  const r = satunnainen(7);
  for (let i = 0; i < 9000; i++) {
    const x = r() * LEVEYS, y = r() * KORKEUS, a = r() * voimakkuus;
    ctx.fillStyle = r() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`;
    ctx.fillRect(x, y, 1 + r() * 2, 1 + r() * 2);
  }
}

/* ---------- taustakuvat ---------- */

// Täyttää laatikon kuvalla; ylimenevä osa rajataan pois. pysty: 0 = rajaa alhaalta, 1 = ylhäältä.
function peita(ctx, kuva, x, y, l, k, pysty = 0.5) {
  const s = Math.max(l / kuva.naturalWidth, k / kuva.naturalHeight);
  const w = kuva.naturalWidth * s, h = kuva.naturalHeight * s;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, l, k); ctx.clip();
  ctx.drawImage(kuva, x + (l - w) / 2, y + (k - h) * pysty, w, h);
  ctx.restore();
}

// Paperipinnat. Myöhemmän vuosikymmenen pinta korvaa yhteisen, jos sellainen on tehty.
const PINNAT = {
  1900: ["pinta-1900"], 1910: ["pinta-1910", "pinta-1900"],
  1920: ["pinta-1920"], 1930: ["pinta-1930", "pinta-1920"],
  1940: ["pinta-1940"], 1950: ["pinta-1950", "pinta-1940"],
};

function pintakuva(vuosi) {
  for (const tunnus of PINNAT[vuosi] || []) {
    const k = taustakuva(tunnus);
    if (k) return k;
  }
  return null;
}

// Aloittaa paperilta. Jos pintakuva on olemassa, pohja on valkoinen ja pinta kerrotaan
// lopuksi koko julisteen päälle (ks. viimeistelePaperi), jolloin myös muste saa paperin rakenteen.
// Palauttaa värin, jolla piirretään "paperin värisiä" kohtia.
function aloitaPaperi(ctx, o, vari, voimakkuus) {
  if (pintakuva(o.vuosi)) {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, LEVEYS, KORKEUS);
    return "#ffffff";
  }
  paperi(ctx, vari, voimakkuus);
  return vari;
}

// Iskulause: etukäteen tehty ja oikoluettu kirjoitus (taustat/teksti-*.png), jos sellainen on, muuten fontti.
// Kirjoitus on läpinäkyvä maski, joka värjätään ctx.fillStyle-värillä, joten se toimii mustana paperilla
// ja valkoisena väripohjalla. Jos kirjoituksen muoto ei sovi laatikkoon (se täyttäisi alle 45 % laatikosta,
// esim. neliön muotoinen kirjoitus kapeassa nauhassa), käytetään fonttia, jottei iskulause jää pieneksi.
// Palauttaa kuten kirjoita(): { loppuY } eli tekstin alareunan.
function iskulause(ctx, o, teksti, fontti, x, y, l, k, asetukset = {}) {
  const kuva = tekstikuva(o.vuosi, o.teema, o.iskulause);
  if (kuva) {
    const s = Math.min(l / kuva.naturalWidth, k / kuva.naturalHeight);
    const w = kuva.naturalWidth * s, h = kuva.naturalHeight * s;
    if ((w * h) / (l * k) >= 0.45) {
      const tasaus = asetukset.tasaus ?? "left";
      const dx = tasaus === "center" ? x + (l - w) / 2 : tasaus === "right" ? x + l - w : x;
      const dy = asetukset.pystyKeskelle ? y + (k - h) / 2 : y;
      ctx.drawImage(varjaa(kuva, ctx.fillStyle), dx, dy, w, h);
      return { loppuY: dy + h };
    }
  }
  return kirjoita(ctx, teksti, fontti, x, y, l, k, asetukset);
}

function varjaa(kuva, vari) {
  const c = document.createElement("canvas");
  c.width = kuva.naturalWidth; c.height = kuva.naturalHeight;
  const g = c.getContext("2d");
  g.drawImage(kuva, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = vari; g.fillRect(0, 0, c.width, c.height);
  return c;
}

function viimeistelePaperi(ctx, o, voimakkuus = 1) {
  const k = pintakuva(o.vuosi);
  if (!k) return false;
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = voimakkuus;
  peita(ctx, k, 0, 0, LEVEYS, KORKEUS);
  ctx.restore();
  return true;
}

function rivita(ctx, teksti, maksimiLeveys) {
  const sanat = teksti.split(/\s+/);
  const rivit = [];
  let rivi = "";
  for (const sana of sanat) {
    const koe = rivi ? rivi + " " + sana : sana;
    if (ctx.measureText(koe).width <= maksimiLeveys || !rivi) rivi = koe;
    else { rivit.push(rivi); rivi = sana; }
  }
  if (rivi) rivit.push(rivi);
  return rivit;
}

// Etsii suurimman fonttikoon, jolla teksti mahtuu laatikkoon.
function sovita(ctx, teksti, fontti, leveys, korkeus, { max = 200, min = 24, riviväli = 1.08, maxRivit = 4 } = {}) {
  for (let koko = max; koko >= min; koko -= 2) {
    ctx.font = fontti(koko);
    const rivit = rivita(ctx, teksti, leveys);
    const leveinOk = rivit.every((r) => ctx.measureText(r).width <= leveys);
    if (leveinOk && rivit.length <= maxRivit && rivit.length * koko * riviväli <= korkeus) return { koko, rivit };
  }
  ctx.font = fontti(min);
  return { koko: min, rivit: rivita(ctx, teksti, leveys) };
}

function kirjoita(ctx, teksti, fontti, x, y, leveys, korkeus, asetukset = {}) {
  const { koko, rivit } = sovita(ctx, teksti, fontti, leveys, korkeus, asetukset);
  const rv = asetukset.riviväli ?? 1.08;
  ctx.font = fontti(koko);
  ctx.textBaseline = "top";
  const tasaus = asetukset.tasaus ?? "left";
  ctx.textAlign = tasaus;
  const ax = tasaus === "center" ? x + leveys / 2 : tasaus === "right" ? x + leveys : x;
  const kokonais = rivit.length * koko * rv;
  let yy = asetukset.pystyKeskelle ? y + (korkeus - kokonais) / 2 : y;
  for (const r of rivit) { ctx.fillText(r, ax, yy); yy += koko * rv; }
  return { koko, rivit, loppuY: yy };
}

function merkinta(ctx, vari) {
  ctx.save();
  ctx.fillStyle = vari;
  ctx.font = `600 22px ${PERUS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(MERKINTA, LEVEYS / 2, KORKEUS - 28);
  ctx.restore();
}

export function nimirivi(vuosi, nimi, numero) {
  if (!nimi) return "";
  const etunimi = nimi.split(" ")[0];
  return NIMIRIVIT[vuosi].replace("[NIMI]", nimi).replace("[ETUNIMI]", etunimi).replace("[NUMERO]", numero);
}

// Valokuvan käsittelyt. "hahmo" on canvas, jossa henkilö on irrotettu (alfa = maski).
function kasittele(hahmo, tapa, vari) {
  const c = document.createElement("canvas");
  c.width = hahmo.width; c.height = hahmo.height;
  const x = c.getContext("2d");
  if (tapa === "siluetti") {
    x.drawImage(hahmo, 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = vari;
    x.fillRect(0, 0, c.width, c.height);
  } else if (tapa === "seepia") {
    x.filter = "grayscale(1) sepia(0.9) contrast(1.15) brightness(1.02)";
    x.drawImage(hahmo, 0, 0);
  } else if (tapa === "mustavalko") {
    x.filter = "grayscale(1) contrast(1.55) brightness(1.05)";
    x.drawImage(hahmo, 0, 0);
    x.filter = "none";
    // karkea filmirae
    const r = satunnainen(3);
    x.globalCompositeOperation = "source-atop";
    for (let i = 0; i < c.width * c.height / 60; i++) {
      x.fillStyle = `rgba(0,0,0,${r() * 0.12})`;
      x.fillRect(r() * c.width, r() * c.height, 2, 2);
    }
  } else {
    x.filter = "saturate(1.08) contrast(0.96) brightness(1.04)";
    x.drawImage(hahmo, 0, 0);
  }
  return c;
}

// Sijoittaa hahmon laatikkoon alareunaan keskitettynä, korkeuden mukaan skaalaten.
function sijoita(ctx, kuva, laatikko, { varjo = null } = {}) {
  const s = Math.min(laatikko.k / kuva.height, laatikko.l / kuva.width);
  const w = kuva.width * s, h = kuva.height * s;
  const x = laatikko.x + (laatikko.l - w) / 2;
  const y = laatikko.y + laatikko.k - h;
  if (varjo) { ctx.save(); varjo(ctx, x, y, w, h); ctx.restore(); }
  ctx.drawImage(kuva, x, y, w, h);
  return { x, y, w, h };
}

/* ---------- lisää kuvankäsittelyjä ---------- */

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function kopio(kuva) {
  const c = document.createElement("canvas");
  c.width = kuva.width; c.height = kuva.height;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(kuva, 0, 0);
  return { c, x };
}

// Kirkkaus porrastetaan väripaletiksi (tumma → vaalea). Läpinäkyvyys säilyy.
function paletti(kuva, varit, kontrasti = 1.35) {
  const { c, x } = kopio(kuva);
  const id = x.getImageData(0, 0, c.width, c.height);
  const d = id.data, p = varit.map(rgb), n = p.length;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    let l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    l = Math.min(1, Math.max(0, (l - 0.5) * kontrasti + 0.5));
    const v = p[Math.min(n - 1, Math.floor(l * n))];
    d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2];
  }
  x.putImageData(id, 0, 0);
  return c;
}

// Kaksisävy: liukuma tummasta vaaleaan värisävyyn.
function kaksisavy(kuva, tumma, vaalea, kontrasti = 1.3) {
  const { c, x } = kopio(kuva);
  const id = x.getImageData(0, 0, c.width, c.height);
  const d = id.data, a = rgb(tumma), b = rgb(vaalea);
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    let l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    l = Math.min(1, Math.max(0, (l - 0.5) * kontrasti + 0.5));
    for (let k = 0; k < 3; k++) d[i + k] = a[k] + (b[k] - a[k]) * l;
  }
  x.putImageData(id, 0, 0);
  return c;
}

// Sanomalehtirasteri: kuva pisteinä.
function rasteri(kuva, muste = "#161616") {
  const { c: s, x: sx } = kopio(kuva);
  const w = s.width, h = s.height, d = sx.getImageData(0, 0, w, h).data;
  const solu = Math.max(4, Math.round(w / 120));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d");
  x.fillStyle = muste;
  for (let y = 0; y < h; y += solu) for (let xx = 0; xx < w; xx += solu) {
    const px = Math.min(w - 1, xx + (solu >> 1)), py = Math.min(h - 1, y + (solu >> 1)), i = (py * w + px) * 4;
    const a = d[i + 3] / 255;
    if (a < 0.15) continue;
    let l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    l = Math.min(1, Math.max(0, (Math.pow(l, 0.75) - 0.5) * 1.3 + 0.5));
    const r = solu * Math.sqrt((1 - l) / Math.PI) * 1.05; // pisteen pinta-ala vastaa tummuutta
    if (r < 0.5) continue;
    x.globalAlpha = a;
    x.beginPath(); x.arc(xx + solu / 2, y + solu / 2, r, 0, Math.PI * 2); x.fill();
  }
  s.width = 0;
  return c;
}

function suodin(kuva, filter) {
  const c = document.createElement("canvas"); c.width = kuva.width; c.height = kuva.height;
  const x = c.getContext("2d"); x.filter = filter; x.drawImage(kuva, 0, 0);
  return c;
}

// Valkoinen ääriviiva leikatun kuvan ympärille (kuin saksilla leikattu valokuva).
function reunus(ctx, kuva, p, vari = "#fff", paksuus = 10) {
  const s = kasittele(kuva, "siluetti", vari);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    ctx.drawImage(s, p.x + Math.cos(a) * paksuus, p.y + Math.sin(a) * paksuus, p.w, p.h);
  }
  s.width = 0;
}

function sijainti(kuva, laatikko) {
  const s = Math.min(laatikko.k / kuva.height, laatikko.l / kuva.width);
  const w = kuva.width * s, h = kuva.height * s;
  return { x: laatikko.x + (laatikko.l - w) / 2, y: laatikko.y + laatikko.k - h, w, h };
}

function feikkiteksti(ctx, x, y, leveys, rivit, vari, korkeus = 14, rivivali = 30, siemen = 5) {
  const r = satunnainen(siemen);
  ctx.fillStyle = vari;
  for (let i = 0; i < rivit; i++) {
    const viimeinen = (i + 1) % 6 === 0;
    const l = viimeinen ? leveys * (0.3 + r() * 0.4) : leveys * (0.92 + r() * 0.08);
    ctx.fillRect(x, y + i * rivivali, l, korkeus);
  }
}

function koriste(ctx, y, vari, leveys = 700) {
  const cx = LEVEYS / 2;
  ctx.save();
  ctx.strokeStyle = vari; ctx.fillStyle = vari; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(cx - leveys / 2, y); ctx.lineTo(cx - 30, y); ctx.moveTo(cx + 30, y); ctx.lineTo(cx + leveys / 2, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, y - 16); ctx.lineTo(cx + 16, y); ctx.lineTo(cx, y + 16); ctx.lineTo(cx - 16, y); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function ympyranumero(ctx, x, y, r, numero, tausta, reuna, tekstivari, fontti = RASKAS) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = tausta; ctx.fill();
  if (reuna) { ctx.lineWidth = r * 0.12; ctx.strokeStyle = reuna; ctx.stroke(); }
  ctx.fillStyle = tekstivari; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `${Math.round(r * (String(numero).length > 2 ? 0.78 : 1.05))}px ${fontti}`;
  ctx.fillText(String(numero), x, y + r * 0.05);
}

const HASHTAG = { tyo: "#työ", koulutus: "#sivistys", koti: "#koti", terveys: "#hyvinvointi", luonto: "#luonto", tasaarvo: "#tasaarvo", rauha: "#rauha", nuoret: "#tulevaisuus" };

/* ---------- 1920-luku: punamusta tunnuskuva / siluettijuliste ---------- */

function juliste1920(ctx, o) {
  const korostus = ["tyo", "koti", "tasaarvo", "nuoret"].includes(o.teema) ? "#b8261b" : "#1d3f7a";
  const pv = aloitaPaperi(ctx, o, "#eee1c4", 0.06);
  const kuvitus = !o.hahmo && taustakuva("1920-kuvitus", o.teema);

  if (kuvitus) {
    peita(ctx, kuvitus, 70, 70, LEVEYS - 140, 1110);
  } else {
    // säteilevä aurinko
    const cx = LEVEYS / 2, cy = 700;
    ctx.save();
    ctx.beginPath(); ctx.rect(70, 70, LEVEYS - 140, 1110); ctx.clip();
    for (let i = 0; i < 36; i++) {
      const a1 = (i / 36) * Math.PI * 2, a2 = a1 + Math.PI / 36;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a1) * 1400, cy + Math.sin(a1) * 1400);
      ctx.lineTo(cx + Math.cos(a2) * 1400, cy + Math.sin(a2) * 1400);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? "rgba(20,20,20,0.88)" : "rgba(0,0,0,0)";
      ctx.fill();
    }
    ctx.beginPath(); ctx.arc(cx, cy, 300, 0, Math.PI * 2); ctx.fillStyle = pv; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, 270, 0, Math.PI * 2); ctx.fillStyle = korostus; ctx.globalAlpha = 0.25; ctx.fill();
    ctx.restore();
  }

  const alue = { x: 140, y: 230, l: LEVEYS - 280, k: 950 };
  if (o.hahmo) {
    const siluetti = kasittele(o.hahmo, "siluetti", korostus);
    const varjo = kasittele(o.hahmo, "siluetti", "#141414");
    const p = sijoita(ctx, siluetti, alue);
    ctx.drawImage(varjo, p.x + 16, p.y + 10, p.w, p.h);
    ctx.drawImage(siluetti, p.x, p.y, p.w, p.h);
  } else if (!kuvitus) {
    // lippu tangossa ilman kuvaa
    ctx.save();
    ctx.strokeStyle = "#141414"; ctx.lineWidth = 26; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(380, 1170); ctx.lineTo(640, 300); ctx.stroke();
    ctx.fillStyle = korostus;
    ctx.beginPath(); ctx.moveTo(640, 300);
    ctx.bezierCurveTo(800, 230, 900, 420, 1080, 330);
    ctx.lineTo(1000, 700);
    ctx.bezierCurveTo(840, 790, 740, 600, 560, 680);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // kehys
  ctx.strokeStyle = "#141414"; ctx.lineWidth = 26; ctx.strokeRect(50, 50, LEVEYS - 100, KORKEUS - 100);
  ctx.fillStyle = "#141414"; ctx.fillRect(50, 1180, LEVEYS - 100, 12);

  // iskulause
  ctx.fillStyle = "#141414";
  iskulause(ctx, o, o.iskulause.toUpperCase(), (k) => `700 ${k}px ${KAPEA}`, 100, 1215, LEVEYS - 200, 300,
    { max: 150, min: 50, riviväli: 1.0, maxRivit: 3, tasaus: "center", pystyKeskelle: true });

  // nimi ja listanumero
  ctx.fillStyle = "#141414"; ctx.fillRect(50, 1540, LEVEYS - 100, 8);
  const nr = nimirivi(1920, o.nimi, o.numero) || "Vaaleihin!";
  ctx.fillStyle = korostus;
  kirjoita(ctx, nr, (k) => `700 ${k}px ${KAPEA}`, 100, 1565, 760, 110, { max: 64, min: 28, maxRivit: 2, pystyKeskelle: true });
  ctx.fillStyle = "#141414";
  ctx.font = `700 34px ${KAPEA}`; ctx.textAlign = "right"; ctx.textBaseline = "top";
  ctx.fillText("LISTA", LEVEYS - 110, 1560);
  ctx.font = `700 120px ${KAPEA}`; ctx.textBaseline = "alphabetic";
  ctx.fillText(String(o.numero), LEVEYS - 110, 1690);

  viimeistelePaperi(ctx, o);
  merkinta(ctx, "#3a3a3a");
}

/* ---------- 1960-luku: kasvot ja numero ---------- */

function juliste1960(ctx, o) {
  const korostus = VARIT[o.teema];
  paperi(ctx, "#f6f4ee", 0.02);

  if (o.hahmo) {
    // studiotausta ja mustavalkoinen kasvokuva
    const studio = taustakuva("1960-studio", o.teema);
    if (studio) {
      ctx.save(); ctx.filter = "grayscale(1)"; peita(ctx, studio, 110, 110, LEVEYS - 220, 970); ctx.restore();
    } else {
      const g = ctx.createLinearGradient(0, 110, 0, 1080);
      g.addColorStop(0, "#c9c9c4"); g.addColorStop(1, "#8f8f8a");
      ctx.fillStyle = g; ctx.fillRect(110, 110, LEVEYS - 220, 970);
    }
    ctx.save(); ctx.beginPath(); ctx.rect(110, 110, LEVEYS - 220, 970); ctx.clip();
    sijoita(ctx, kasittele(o.hahmo, "mustavalko"), { x: 110, y: 150, l: LEVEYS - 220, k: 930 });
    ctx.restore();

    ctx.fillStyle = "#111";
    if (o.nimi) {
      const loppu = kirjoita(ctx, o.nimi.toUpperCase(), (k) => `${k}px ${RASKAS}`, 110, 1120, 780, 200, { max: 110, min: 44, maxRivit: 2 });
      ctx.font = `700 52px ${PERUS}`; ctx.textBaseline = "top"; ctx.textAlign = "left";
      ctx.fillText("eduskuntaan", 114, loppu.loppuY + 6);
    } else {
      ctx.font = `700 64px ${PERUS}`; ctx.textBaseline = "top"; ctx.textAlign = "left";
      ctx.fillText("eduskuntaan", 114, 1150);
    }
    ctx.fillStyle = korostus;
    iskulause(ctx, o, o.iskulause, (k) => `italic 700 ${k}px ${PERUS}`, 110, 1390, LEVEYS - 220, 220, { max: 76, min: 34, maxRivit: 3 });
  } else {
    // typografinen juliste ilman kuvaa
    ctx.fillStyle = korostus; ctx.fillRect(110, 110, 30, 1000);
    ctx.fillStyle = "#111";
    iskulause(ctx, o, o.iskulause, (k) => `${k}px ${RASKAS}`, 190, 130, LEVEYS - 300, 960,
      { max: 170, min: 60, riviväli: 1.05, maxRivit: 6, pystyKeskelle: true });
    if (o.nimi) {
      ctx.fillStyle = korostus;
      kirjoita(ctx, nimirivi(1960, o.nimi, o.numero), (k) => `700 ${k}px ${PERUS}`, 110, 1180, 690, 200, { max: 80, min: 36, maxRivit: 2 });
    }
  }

  // numero ympyrässä
  const nx = LEVEYS - 250, ny = 1230;
  ctx.beginPath(); ctx.arc(nx, ny, 130, 0, Math.PI * 2);
  ctx.fillStyle = "#f6f4ee"; ctx.fill();
  ctx.lineWidth = 18; ctx.strokeStyle = korostus; ctx.stroke();
  ctx.fillStyle = "#111"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `${String(o.numero).length > 2 ? 104 : 140}px ${RASKAS}`;
  ctx.fillText(String(o.numero), nx, ny + 6);

  merkinta(ctx, "#555");
}

/* ---------- 1990-luku: studiomuotokuva ---------- */

function juliste1990(ctx, o) {
  const korostus = VARIT[o.teema];
  // ilmaharjattu liukuväri
  const studio = o.hahmo && taustakuva("1990-studio", o.teema);
  if (studio) {
    peita(ctx, studio, 0, 0, LEVEYS, KORKEUS);
  } else {
    const g = ctx.createRadialGradient(LEVEYS * 0.45, 520, 80, LEVEYS * 0.5, 800, 1300);
    g.addColorStop(0, "#f6d3dc"); g.addColorStop(0.45, "#c9a3bd"); g.addColorStop(1, "#4c5d86");
    ctx.fillStyle = g; ctx.fillRect(0, 0, LEVEYS, KORKEUS);
    const r = satunnainen(11);
    for (let i = 0; i < 6000; i++) {
      ctx.fillStyle = `rgba(255,255,255,${r() * 0.05})`;
      ctx.fillRect(r() * LEVEYS, r() * KORKEUS, 2, 2);
    }
  }

  if (o.hahmo) {
    sijoita(ctx, kasittele(o.hahmo, "vari"), { x: 80, y: 140, l: LEVEYS - 160, k: 1300 }, {
      varjo: (c, x, y, w, h) => {
        c.shadowColor = "rgba(20,20,50,0.45)"; c.shadowBlur = 40; c.shadowOffsetX = 14; c.shadowOffsetY = 10;
        c.drawImage(o.hahmo, x, y, w, h);
      },
    });
    if (o.nimi) {
      ctx.save();
      ctx.translate(820, 300); ctx.rotate(-0.12);
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = `64px ${KASIALA}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(o.nimi, 0, 0);
      ctx.restore();
    }
  } else {
    // abstrakti kolmio ja väriraita ilman kuvaa
    ctx.fillStyle = "#18203a"; ctx.fillRect(0, 0, LEVEYS, KORKEUS);
    const k = ctx.createLinearGradient(220, 1100, 1020, 250);
    k.addColorStop(0, korostus); k.addColorStop(1, "#5fa3d9");
    ctx.fillStyle = k;
    ctx.beginPath(); ctx.moveTo(LEVEYS / 2, 230); ctx.lineTo(1080, 1120); ctx.lineTo(160, 1120); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(LEVEYS / 2, 700); ctx.rotate(-0.55);
    const raita = ctx.createLinearGradient(-700, 0, 700, 0);
    raita.addColorStop(0, "#f2c230"); raita.addColorStop(1, "#d6342a");
    ctx.fillStyle = raita; ctx.fillRect(-760, -24, 1520, 48);
    ctx.restore();
  }

  // alaosan tumma liukuväri
  const a = ctx.createLinearGradient(0, 1200, 0, KORKEUS);
  a.addColorStop(0, "rgba(16,18,38,0)"); a.addColorStop(0.35, "rgba(16,18,38,0.82)"); a.addColorStop(1, "rgba(16,18,38,0.95)");
  ctx.fillStyle = a; ctx.fillRect(0, 1200, LEVEYS, KORKEUS - 1200);

  // numero valkoisessa ympyrässä
  ctx.beginPath(); ctx.arc(220, 1470, 125, 0, Math.PI * 2);
  ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = "#111"; ctx.stroke();
  ctx.fillStyle = "#111"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `${String(o.numero).length > 2 ? 100 : 130}px ${RASKAS}`;
  ctx.fillText(String(o.numero), 220, 1476);

  ctx.fillStyle = "#fff";
  const sl = iskulause(ctx, o, o.iskulause.toUpperCase(), (k) => `${k}px ${RASKAS}`, 400, 1350, LEVEYS - 470, 230,
    { max: 76, min: 34, riviväli: 1.12, maxRivit: 3, pystyKeskelle: true });
  if (o.nimi) {
    ctx.fillStyle = "#f2c9d4";
    kirjoita(ctx, nimirivi(1990, o.nimi, o.numero), (k) => `700 ${k}px ${PERUS}`, 400, Math.max(sl.loppuY + 10, 1590), LEVEYS - 470, 70,
      { max: 40, min: 24, maxRivit: 1 });
  }
  merkinta(ctx, "rgba(255,255,255,0.75)");
}

/* ---------- 1900-luku: julistus fraktuuralla ja muotokuvamedaljonki ---------- */

function juliste1900(ctx, o) {
  const muste = "#1c1712";
  if (aloitaPaperi(ctx, o, "#e8d6a4", 0.08) !== "#ffffff") {
    const v = ctx.createRadialGradient(LEVEYS / 2, KORKEUS / 2, 500, LEVEYS / 2, KORKEUS / 2, 1150);
    v.addColorStop(0, "rgba(120,80,30,0)"); v.addColorStop(1, "rgba(120,80,30,0.22)");
    ctx.fillStyle = v; ctx.fillRect(0, 0, LEVEYS, KORKEUS);
  }
  ctx.strokeStyle = muste; ctx.lineWidth = 6; ctx.strokeRect(56, 56, LEVEYS - 112, KORKEUS - 112);
  ctx.lineWidth = 2; ctx.strokeRect(72, 72, LEVEYS - 144, KORKEUS - 144);

  ctx.fillStyle = muste;
  ctx.font = `700 38px ${ANTIIKVA}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
  ctx.fillText("S U O M E N   K A N S A L A I S E T !", LEVEYS / 2, 112);
  kirjoita(ctx, o.iskulause, (k) => `${k}px ${FRAKTUURA}`, 110, 175, LEVEYS - 220, 400,
    { max: 140, min: 56, riviväli: 1.1, maxRivit: 3, tasaus: "center", pystyKeskelle: true });
  koriste(ctx, 610, muste);

  // muotokuvamedaljonki tai kivipainokuva ilman kuvaa
  const cx = LEVEYS / 2, cy = 960, rx = 260, ry = 315;
  ctx.save();
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.clip();
  if (o.hahmo) {
    ctx.fillStyle = "#d9c08c"; ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
    sijoita(ctx, kasittele(o.hahmo, "seepia"), { x: cx - rx, y: cy - ry + 30, l: rx * 2, k: ry * 2 - 30 });
  } else if (taustakuva("1900-kuvitus", o.teema)) {
    peita(ctx, taustakuva("1900-kuvitus", o.teema), cx - rx, cy - ry, rx * 2, ry * 2);
  } else {
    const t = ctx.createLinearGradient(0, cy - ry, 0, cy + 40);
    t.addColorStop(0, "#e9c46a"); t.addColorStop(1, "#f4dfa6");
    ctx.fillStyle = t; ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
    ctx.fillStyle = "#b5321f"; ctx.beginPath(); ctx.arc(cx, cy + 40, 120, Math.PI, 0); ctx.fill();
    ctx.fillStyle = "#6b4a2b"; ctx.fillRect(cx - rx, cy + 40, rx * 2, ry);
    ctx.strokeStyle = "#e9c46a"; ctx.lineWidth = 6;
    for (let i = -8; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 12, cy + 44); ctx.lineTo(cx + i * 70, cy + ry); ctx.stroke(); }
  }
  ctx.restore();
  ctx.strokeStyle = muste; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, cy, rx + 16, ry + 16, 0, 0, Math.PI * 2); ctx.stroke();

  ctx.fillStyle = muste;
  if (o.nimi) {
    kirjoita(ctx, nimirivi(1900, o.nimi, o.numero), (k) => `700 ${k}px ${ANTIIKVA}`, 120, 1320, LEVEYS - 240, 170,
      { max: 72, min: 34, maxRivit: 2, tasaus: "center", pystyKeskelle: true });
  } else {
    feikkiteksti(ctx, 160, 1335, LEVEYS - 320, 5, "rgba(28,23,18,0.55)", 12, 30, 9);
  }
  koriste(ctx, 1530, muste, 500);
  ctx.font = `italic 34px ${ANTIIKVA}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
  ctx.fillText("Kansan vaalitoimikunta.", LEVEYS / 2, 1565);
  viimeistelePaperi(ctx, o);
  merkinta(ctx, "#4a3d2c");
}

/* ---------- 1910-luku: punainen julistus ja ehdokaskuva kehyksessä ---------- */

function juliste1910(ctx, o) {
  const pun = "#b0281f";
  aloitaPaperi(ctx, o, "#f0e3c7", 0.06);
  ctx.strokeStyle = pun; ctx.lineWidth = 14; ctx.strokeRect(50, 50, LEVEYS - 100, KORKEUS - 100);
  ctx.lineWidth = 3; ctx.strokeRect(74, 74, LEVEYS - 148, KORKEUS - 148);

  ctx.fillStyle = pun;
  kirjoita(ctx, o.iskulause.toUpperCase(), (k) => `${k}px ${TIIVIS}`, 110, 110, LEVEYS - 220, 400,
    { max: 170, min: 60, riviväli: 1.0, maxRivit: 3, tasaus: "center", pystyKeskelle: true });
  ctx.fillRect(110, 540, LEVEYS - 220, 8);

  if (o.hahmo) {
    // valokuva soikeassa passepartoutissa ja koristekehyksessä
    const kx = 330, ky = 590, kl = 580, kk = 660;
    ctx.fillStyle = "#e6d3ad"; ctx.fillRect(kx, ky, kl, kk);
    ctx.strokeStyle = "#1c1712"; ctx.lineWidth = 6; ctx.strokeRect(kx, ky, kl, kk);
    ctx.lineWidth = 2; ctx.strokeRect(kx + 14, ky + 14, kl - 28, kk - 28);
    const cx = kx + kl / 2, cy = ky + kk / 2, rx = 225, ry = 285;
    ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = "#cdb88f"; ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
    sijoita(ctx, kasittele(o.hahmo, "seepia"), { x: cx - rx, y: cy - ry + 20, l: rx * 2, k: ry * 2 - 20 });
    ctx.restore();
    ctx.lineWidth = 3; ctx.strokeStyle = "#1c1712"; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    for (const [x, y] of [[kx + 34, ky + 34], [kx + kl - 34, ky + 34], [kx + 34, ky + kk - 34], [kx + kl - 34, ky + kk - 34]]) {
      ctx.fillStyle = pun; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // palstoitettu julistusteksti
    ctx.fillStyle = pun; ctx.font = `700 46px ${ANTIIKVA}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.fillText("Työväki! Kansalaiset!", LEVEYS / 2, 590);
    feikkiteksti(ctx, 130, 680, 470, 17, "rgba(176,40,31,0.55)", 11, 30, 21);
    feikkiteksti(ctx, 640, 680, 470, 17, "rgba(176,40,31,0.55)", 11, 30, 33);
  }

  ctx.fillStyle = pun; ctx.fillRect(110, 1290, LEVEYS - 220, 8);
  const rivi = o.nimi ? nimirivi(1910, o.nimi, o.numero) : `Vetäkää viiva listalle n:o ${o.numero}!`;
  kirjoita(ctx, rivi, (k) => `${k}px ${TIIVIS}`, 110, 1320, LEVEYS - 220, 300,
    { max: 120, min: 48, riviväli: 1.02, maxRivit: 3, tasaus: "center", pystyKeskelle: true });
  viimeistelePaperi(ctx, o);
  merkinta(ctx, "#6a2a22");
}

/* ---------- 1930-luku: marssijuliste ja posterisoitu valokuvamontaasi ---------- */

function lippu(ctx, x, y, kulma, pituus, leveys, vari) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(kulma);
  ctx.fillStyle = "#141414"; ctx.fillRect(-7, -pituus, 14, pituus);
  ctx.fillStyle = vari;
  ctx.beginPath(); ctx.moveTo(7, -pituus);
  ctx.bezierCurveTo(7 + leveys * 0.4, -pituus - 40, 7 + leveys * 0.7, -pituus + 40, 7 + leveys, -pituus);
  ctx.lineTo(7 + leveys, -pituus + leveys * 0.62);
  ctx.bezierCurveTo(7 + leveys * 0.7, -pituus + leveys * 0.62 + 40, 7 + leveys * 0.4, -pituus + leveys * 0.62 - 40, 7, -pituus + leveys * 0.62);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function juliste1930(ctx, o) {
  const korostus = VARIT[o.teema];
  const pv = aloitaPaperi(ctx, o, "#efe4cb", 0.05);
  ctx.save();
  ctx.fillStyle = korostus;
  ctx.beginPath(); ctx.moveTo(0, 1250); ctx.lineTo(LEVEYS, 420); ctx.lineTo(LEVEYS, 760); ctx.lineTo(0, 1590); ctx.closePath(); ctx.fill();
  ctx.restore();

  const liput = o.hahmo ? [[170, 1300, -0.42, 760, 300], [330, 1320, -0.38, 640, 260]] : [[220, 1320, -0.45, 900, 360], [470, 1320, -0.4, 780, 320], [720, 1320, -0.35, 660, 280]];
  liput.forEach(([x, y, a, p, l], i) => lippu(ctx, x, y, a, p, l, i % 2 ? "#141414" : korostus));

  if (o.hahmo) {
    const kuva = paletti(o.hahmo, ["#141414", korostus, pv === "#ffffff" ? pv : "#f1e6cc"], 1.5);
    const p = sijainti(kuva, { x: 470, y: 330, l: 720, k: 1000 });
    reunus(ctx, o.hahmo, p, "#141414", 8);
    ctx.drawImage(kuva, p.x, p.y, p.w, p.h);
  }

  ctx.fillStyle = "#141414";
  ctx.font = `200px ${TIIVIS}`; ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.fillText("VAALEIHIN!", 90, 70);

  ctx.fillStyle = "#141414"; ctx.fillRect(0, 1330, LEVEYS, 300);
  ctx.fillStyle = pv === "#ffffff" ? pv : "#f1e6cc";
  kirjoita(ctx, o.iskulause.toUpperCase(), (k) => `${k}px ${TIIVIS}`, 80, 1345, LEVEYS - 160, 270,
    { max: 150, min: 50, riviväli: 1.0, maxRivit: 3, tasaus: "center", pystyKeskelle: true });
  ctx.fillStyle = korostus;
  const rivi = o.nimi ? nimirivi(1930, o.nimi, o.numero) : `Lista n:o ${o.numero}!`;
  kirjoita(ctx, rivi, (k) => `${k}px ${RASKAS_KAPEA}`, 80, 1640, LEVEYS - 160, 60, { max: 48, min: 26, maxRivit: 1, tasaus: "center" });
  viimeistelePaperi(ctx, o);
  merkinta(ctx, "#3a3a3a");
}

/* ---------- 1940-luku: valoisa tulevaisuus ja rasteroitu ehdokaskuva ---------- */

function juliste1940(ctx, o) {
  aloitaPaperi(ctx, o, "#efe6d2", 0.04);
  const ylä = 60, horisontti = 760, ala = 1150;
  const maisema = taustakuva("1940-maisema", o.teema);
  ctx.save();
  ctx.beginPath(); ctx.rect(60, ylä, LEVEYS - 120, ala - ylä); ctx.clip();
  if (maisema) peita(ctx, maisema, 60, ylä, LEVEYS - 120, ala - ylä);
  else maisema1940(ctx, ylä, horisontti, ala);
  ctx.restore();
  ctx.strokeStyle = "#3b2f2a"; ctx.lineWidth = 6; ctx.strokeRect(60, ylä, LEVEYS - 120, ala - ylä);
  piirraTeksti1940(ctx, o);
}

function maisema1940(ctx, ylä, horisontti, ala) {
  const taivas = ctx.createLinearGradient(0, ylä, 0, horisontti);
  taivas.addColorStop(0, "#f6d77a"); taivas.addColorStop(1, "#f0913a");
  ctx.fillStyle = taivas; ctx.fillRect(0, ylä, LEVEYS, horisontti - ylä);
  ctx.fillStyle = "#fff1c2"; ctx.beginPath(); ctx.arc(LEVEYS / 2, horisontti, 190, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = "rgba(255,241,194,0.55)"; ctx.lineWidth = 14;
  for (let i = 0; i < 13; i++) {
    const a = Math.PI + (i + 0.5) * (Math.PI / 13);
    ctx.beginPath(); ctx.moveTo(LEVEYS / 2 + Math.cos(a) * 230, horisontti + Math.sin(a) * 230);
    ctx.lineTo(LEVEYS / 2 + Math.cos(a) * 900, horisontti + Math.sin(a) * 900); ctx.stroke();
  }
  // pellot perspektiivissä
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? "#6f8f3a" : "#c9a640";
    const x0 = LEVEYS / 2 + (i - 7) * 18, x1 = LEVEYS / 2 + (i - 6) * 18;
    ctx.beginPath(); ctx.moveTo(x0, horisontti); ctx.lineTo(x1, horisontti);
    ctx.lineTo(LEVEYS / 2 + (i - 6) * 260, ala); ctx.lineTo(LEVEYS / 2 + (i - 7) * 260, ala); ctx.closePath(); ctx.fill();
  }
  // talo ja tehdas horisontissa
  ctx.fillStyle = "#3b2f2a";
  ctx.fillRect(250, horisontti - 70, 110, 70); ctx.beginPath(); ctx.moveTo(235, horisontti - 70); ctx.lineTo(305, horisontti - 125); ctx.lineTo(375, horisontti - 70); ctx.fill();
  ctx.fillRect(860, horisontti - 90, 180, 90); ctx.fillRect(900, horisontti - 200, 26, 110); ctx.fillRect(960, horisontti - 170, 22, 80);
}

function piirraTeksti1940(ctx, o) {
  const tekstiX = o.hahmo ? 620 : 90, tekstiL = o.hahmo ? LEVEYS - 710 : LEVEYS - 180;
  if (o.hahmo) {
    const kx = 110, ky = 860, kl = 460, kk = 560;
    ctx.save(); ctx.translate(kx + kl / 2, ky + kk / 2); ctx.rotate(-0.025);
    ctx.fillStyle = "#fbf8f0"; ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 18; ctx.fillRect(-kl / 2 - 18, -kk / 2 - 18, kl + 36, kk + 36);
    ctx.shadowColor = "transparent"; ctx.fillStyle = "#d8d6d0"; ctx.fillRect(-kl / 2, -kk / 2, kl, kk);
    ctx.beginPath(); ctx.rect(-kl / 2, -kk / 2, kl, kk); ctx.clip();
    sijoita(ctx, rasteri(o.hahmo), { x: -kl / 2, y: -kk / 2 + 30, l: kl, k: kk - 30 });
    ctx.restore();
  }
  ctx.fillStyle = "#2b211c";
  kirjoita(ctx, o.iskulause.toUpperCase(), (k) => `${k}px ${TIIVIS}`, tekstiX, 1190, tekstiL, 300,
    { max: 130, min: 48, riviväli: 1.0, maxRivit: 4, tasaus: o.hahmo ? "left" : "center", pystyKeskelle: true });
  ctx.fillStyle = "#b5321f";
  const rivi = o.nimi ? nimirivi(1940, o.nimi, o.numero) : `Lista n:o ${o.numero}.`;
  kirjoita(ctx, rivi, (k) => `${k}px ${RASKAS_KAPEA}`, tekstiX, 1510, tekstiL, 130,
    { max: 64, min: 28, maxRivit: 2, tasaus: o.hahmo ? "left" : "center", pystyKeskelle: true });
  viimeistelePaperi(ctx, o);
  merkinta(ctx, "#4a3d2c");
}

/* ---------- 1950-luku: kolmen sanan juliste, leikattu valokuva värillä ---------- */

function juliste1950(ctx, o) {
  const korostus = VARIT[o.teema];
  const kuvitus = !o.hahmo && taustakuva("1950-kuvitus", o.teema);
  if (kuvitus) {
    peita(ctx, kuvitus, 0, 0, LEVEYS, KORKEUS);
  } else {
    ctx.fillStyle = korostus; ctx.fillRect(0, 0, LEVEYS, KORKEUS);
    const v = ctx.createRadialGradient(LEVEYS / 2, 800, 100, LEVEYS / 2, 800, 1000);
    v.addColorStop(0, "rgba(255,255,255,0.18)"); v.addColorStop(1, "rgba(0,0,0,0.22)");
    ctx.fillStyle = v; ctx.fillRect(0, 0, LEVEYS, KORKEUS);
    if (!pintakuva(o.vuosi)) paperi(ctx, "rgba(0,0,0,0)", 0.05);
  }

  if (o.hahmo) {
    const kuva = suodin(o.hahmo, "grayscale(1) contrast(1.25) brightness(1.08)");
    const p = sijainti(kuva, { x: 140, y: 360, l: LEVEYS - 280, k: 1060 });
    reunus(ctx, o.hahmo, p, "#fff", 12);
    ctx.drawImage(kuva, p.x, p.y, p.w, p.h);
  } else if (!kuvitus) {
    // koti ja aurinko
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.beginPath(); ctx.arc(LEVEYS / 2, 760, 230, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = korostus;
    ctx.fillRect(470, 820, 300, 210);
    ctx.beginPath(); ctx.moveTo(430, 830); ctx.lineTo(620, 650); ctx.lineTo(810, 830); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.fillRect(590, 900, 60, 130);
  }

  ctx.save();
  ctx.translate(0, 0); ctx.rotate(-0.04);
  ctx.fillStyle = "#fff";
  ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
  kirjoita(ctx, o.iskulause, (k) => `${k}px ${PENSSELI}`, 70, 90, LEVEYS - 140, 300,
    { max: 150, min: 56, riviväli: 1.0, maxRivit: 3, tasaus: "center", pystyKeskelle: true });
  ctx.restore();

  ctx.fillStyle = "#16120f"; ctx.fillRect(0, 1450, LEVEYS, 230);
  ctx.fillStyle = "#fff";
  const rivi = o.nimi ? nimirivi(1950, o.nimi, o.numero) : "Kansalainen, käytä ääntäsi!";
  kirjoita(ctx, rivi.toUpperCase(), (k) => `${k}px ${RASKAS_KAPEA}`, 70, 1480, 820, 170,
    { max: 70, min: 30, maxRivit: 2, pystyKeskelle: true });
  ympyranumero(ctx, LEVEYS - 190, 1565, 100, o.numero, "#fff", null, "#16120f", RASKAS_KAPEA);
  if (!kuvitus) viimeistelePaperi(ctx, o, 0.6);
  merkinta(ctx, "rgba(255,255,255,0.8)");
}

/* ---------- 1970-luku: täysvärinen henkilöjuliste ---------- */

function juliste1970(ctx, o) {
  const keltainen = ["tyo", "koulutus", "terveys", "rauha"].includes(o.teema);
  const pohja = keltainen ? "#f2c200" : "#df3a1e";
  const muste = "#141414";
  ctx.fillStyle = pohja; ctx.fillRect(0, 0, LEVEYS, KORKEUS);

  if (o.hahmo) {
    const kuva = suodin(o.hahmo, "grayscale(1) contrast(1.6) brightness(1.05)");
    const p = sijainti(kuva, { x: 420, y: 330, l: 820, k: 1120 });
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, LEVEYS, 1450); ctx.clip();
    ctx.drawImage(kuva, LEVEYS - p.w + 40, 1450 - p.h, p.w, p.h);
    ctx.restore();
  }

  ctx.fillStyle = muste;
  if (o.nimi) {
    const n = kirjoita(ctx, o.nimi.toLowerCase(), (k) => `${k}px ${RASKAS}`, 80, 80, o.hahmo ? 760 : LEVEYS - 160, 300,
      { max: 140, min: 56, riviväli: 0.95, maxRivit: 2 });
    ctx.font = `700 54px ${PERUS}`; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText("eduskuntaan", 86, n.loppuY + 4);
  }
  ctx.fillStyle = muste;
  iskulause(ctx, o, `”${o.iskulause}”`, (k) => `${k}px ${PYOREA}`, 80, o.hahmo ? 560 : 360, o.hahmo ? 560 : LEVEYS - 160, o.hahmo ? 760 : 1000,
    { max: o.hahmo ? 96 : 170, min: 40, riviväli: 1.08, maxRivit: o.hahmo ? 7 : 6, pystyKeskelle: true });

  ctx.fillStyle = muste; ctx.fillRect(0, 1450, LEVEYS, 304);
  ympyranumero(ctx, 210, 1590, 115, o.numero, pohja, null, muste);
  ctx.fillStyle = pohja;
  const rivi = o.nimi ? nimirivi(1970, o.nimi, o.numero) : "Äänestä – vaikuta!";
  kirjoita(ctx, rivi, (k) => `700 ${k}px ${PERUS}`, 370, 1500, LEVEYS - 450, 170, { max: 64, min: 28, maxRivit: 2, pystyKeskelle: true });
  merkinta(ctx, "rgba(255,255,255,0.75)");
}

/* ---------- 1980-luku: kapea henkilöjuliste / kysymysjuliste ---------- */

function juliste1980(ctx, o) {
  const korostus = VARIT[o.teema];
  if (!o.hahmo) {
    ctx.fillStyle = "#f7d300"; ctx.fillRect(0, 0, LEVEYS, KORKEUS);
    ctx.fillStyle = "#141414";
    iskulause(ctx, o, o.iskulause.toUpperCase(), (k) => `${k}px ${RASKAS_KAPEA}`, 110, 120, LEVEYS - 220, 1150,
      { max: 200, min: 70, riviväli: 0.98, maxRivit: 6, pystyKeskelle: true });
    if (o.nimi) kirjoita(ctx, nimirivi(1980, o.nimi, o.numero), (k) => `700 ${k}px ${GEOMETRINEN}`, 110, 1330, 760, 140, { max: 56, min: 28, maxRivit: 2 });
    ympyranumero(ctx, LEVEYS - 230, 1440, 120, o.numero, "#d0021b", null, "#fff", GEOMETRINEN);
    merkinta(ctx, "#333");
    return;
  }
  ctx.fillStyle = "#fbfbf8"; ctx.fillRect(0, 0, LEVEYS, KORKEUS);
  ctx.fillStyle = korostus; ctx.fillRect(0, 0, LEVEYS, 420);
  ctx.fillStyle = "#fff";
  iskulause(ctx, o, o.iskulause.toUpperCase(), (k) => `${k}px ${RASKAS_KAPEA}`, 90, 70, LEVEYS - 180, 300,
    { max: 120, min: 44, riviväli: 1.02, maxRivit: 3, pystyKeskelle: true });

  const studio = taustakuva("1980-studio", o.teema);
  if (studio) {
    peita(ctx, studio, 170, 470, LEVEYS - 340, 860);
  } else {
    const g = ctx.createLinearGradient(0, 470, 0, 1320);
    g.addColorStop(0, "#c7d3df"); g.addColorStop(1, "#7f93a8");
    ctx.fillStyle = g; ctx.fillRect(170, 470, LEVEYS - 340, 860);
  }
  ctx.save(); ctx.beginPath(); ctx.rect(170, 470, LEVEYS - 340, 860); ctx.clip();
  sijoita(ctx, suodin(o.hahmo, "saturate(0.75) contrast(1.08)"), { x: 170, y: 520, l: LEVEYS - 340, k: 810 });
  ctx.restore();
  ympyranumero(ctx, LEVEYS - 200, 1330, 115, o.numero, "#d0021b", "#fff", "#fff", GEOMETRINEN);

  ctx.fillStyle = "#141414";
  if (o.nimi) {
    // Nimi päättyy ennen numeropalloa (vasen reuna x = 925).
    kirjoita(ctx, o.nimi.toUpperCase(), (k) => `700 ${k}px ${KIRJA}`, 110, 1380, LEVEYS - 450, 150, { max: 110, min: 44, maxRivit: 1, pystyKeskelle: true });
    ctx.fillStyle = korostus;
    kirjoita(ctx, nimirivi(1980, o.nimi, o.numero), (k) => `700 ${k}px ${GEOMETRINEN}`, 110, 1540, LEVEYS - 220, 70, { max: 44, min: 24, maxRivit: 1 });
  } else {
    ctx.font = `700 64px ${GEOMETRINEN}`; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText("Sinun asiallasi.", 110, 1410);
  }
  merkinta(ctx, "#555");
}

/* ---------- 2000-luku: valkoinen henkilöjuliste ---------- */

function juliste2000(ctx, o) {
  const korostus = VARIT[o.teema];
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, LEVEYS, KORKEUS);
  ctx.fillStyle = korostus; ctx.fillRect(0, 0, LEVEYS, 18);

  if (o.hahmo) {
    ctx.fillStyle = "rgba(0,0,0,0.08)";
    ctx.beginPath(); ctx.ellipse(LEVEYS / 2, 1230, 380, 40, 0, 0, Math.PI * 2); ctx.fill();
    sijoita(ctx, kasittele(o.hahmo, "vari"), { x: 120, y: 110, l: LEVEYS - 240, k: 1130 });
  } else {
    for (let i = 6; i >= 1; i--) {
      ctx.fillStyle = korostus; ctx.globalAlpha = 0.12 + (6 - i) * 0.13;
      ctx.beginPath(); ctx.arc(LEVEYS / 2, 640, i * 80, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = "#1a1a1a";
  if (o.nimi) {
    kirjoita(ctx, o.nimi, (k) => `600 ${k}px ${PERUS}`, 110, 1270, LEVEYS - 420, 130, { max: 100, min: 44, maxRivit: 1, pystyKeskelle: true });
  }
  ympyranumero(ctx, LEVEYS - 210, 1335, 105, o.numero, korostus, null, "#fff", PERUS);
  ctx.fillStyle = "#555";
  iskulause(ctx, o, o.iskulause, (k) => `${k}px ${PERUS}`, 110, o.nimi ? 1410 : 1280, LEVEYS - 420, o.nimi ? 120 : 220,
    { max: o.nimi ? 58 : 90, min: 30, maxRivit: 2, pystyKeskelle: true });

  ctx.fillStyle = korostus; ctx.fillRect(0, 1560, LEVEYS, 100);
  ctx.fillStyle = "#fff"; ctx.font = `600 46px ${PERUS}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("Ä Ä N E S T Ä", LEVEYS / 2, 1612);
  merkinta(ctx, "#777");
}

/* ---------- 2010-luku: vinonauhajuliste ---------- */

// o annetaan vain iskulausenauhalle, jolloin nauhassa voidaan käyttää valmista kirjoitusta.
function nauha(ctx, y, kulma, vari, teksti, tekstivari, fontti, korkeus, o = null) {
  ctx.save();
  ctx.translate(LEVEYS / 2, y); ctx.rotate(kulma);
  ctx.fillStyle = vari; ctx.fillRect(-LEVEYS, -korkeus / 2, LEVEYS * 2, korkeus);
  ctx.fillStyle = tekstivari;
  const asetukset = { max: Math.round(korkeus * 0.8), min: 26, riviväli: 1.0, maxRivit: 2, pystyKeskelle: true };
  if (o) iskulause(ctx, o, teksti, fontti, -LEVEYS / 2 + 70, -korkeus / 2 + 12, LEVEYS - 140, korkeus - 24, asetukset);
  else kirjoita(ctx, teksti, fontti, -LEVEYS / 2 + 70, -korkeus / 2 + 12, LEVEYS - 140, korkeus - 24, asetukset);
  ctx.restore();
}

function juliste2010(ctx, o) {
  const korostus = VARIT[o.teema];
  const g = ctx.createLinearGradient(0, 0, LEVEYS, KORKEUS);
  g.addColorStop(0, korostus); g.addColorStop(1, "#14163a");
  ctx.fillStyle = g; ctx.fillRect(0, 0, LEVEYS, KORKEUS);
  const valot = taustakuva("2010-valot", o.teema);
  if (valot) {
    // valot mustalla pohjalla: "screen" jättää mustan pois ja lisää vain valon
    ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = 0.85;
    peita(ctx, valot, 0, 0, LEVEYS, KORKEUS);
    ctx.restore();
  } else {
    const valo = ctx.createRadialGradient(LEVEYS * 0.3, 300, 50, LEVEYS * 0.3, 300, 900);
    valo.addColorStop(0, "rgba(255,255,255,0.28)"); valo.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = valo; ctx.fillRect(0, 0, LEVEYS, KORKEUS);
  }

  if (o.hahmo) sijoita(ctx, kasittele(o.hahmo, "vari"), { x: 60, y: 160, l: LEVEYS - 120, k: KORKEUS - 160 });

  const neon = { tyo: "#ff3d7f", koulutus: "#00c2c7", koti: "#ff8a00", terveys: "#7ddc1f", luonto: "#7ddc1f", tasaarvo: "#ff3d7f", rauha: "#00c2c7", nuoret: "#ff8a00" }[o.teema];
  nauha(ctx, o.hahmo ? 1180 : 760, -0.12, neon, o.iskulause.toUpperCase(), "#fff", (k) => `900 ${k}px ${PERUS}`, 210, o);
  nauha(ctx, o.hahmo ? 1400 : 1000, -0.12, "#fff", o.nimi ? nimirivi(2010, o.nimi, o.numero) : `Äänestä! ${HASHTAG[o.teema]}`, "#14163a", (k) => `700 ${k}px ${LEVEA}`, 120);
  nauha(ctx, o.hahmo ? 1530 : 1130, -0.12, "#14163a", HASHTAG[o.teema], neon, (k) => `700 ${k}px ${LEVEA}`, 80);

  ctx.fillStyle = "#fff"; ctx.fillRect(LEVEYS - 300, 80, 220, 220);
  ctx.fillStyle = korostus; ctx.font = `900 ${String(o.numero).length > 2 ? 120 : 150}px ${PERUS}`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(o.numero), LEVEYS - 190, 196);
  merkinta(ctx, "rgba(255,255,255,0.8)");
}

const POHJAT = {
  1900: juliste1900, 1910: juliste1910, 1920: juliste1920, 1930: juliste1930, 1940: juliste1940, 1950: juliste1950,
  1960: juliste1960, 1970: juliste1970, 1980: juliste1980, 1990: juliste1990, 2000: juliste2000, 2010: juliste2010,
};

export function piirraJuliste(canvas, o) {
  canvas.width = LEVEYS; canvas.height = KORKEUS;
  const ctx = canvas.getContext("2d");
  ctx.save();
  POHJAT[o.vuosi](ctx, o);
  ctx.restore();
}
