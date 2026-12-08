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
  arvot.fill(0);

  const W = lahde.width, H = lahde.height;
  const sx = W / mw, sy = H / mh;
  const pad = 0.04 * W;
  const rx = Math.max(0, minX * sx - pad), ry = Math.max(0, minY * sy - pad);
  const rw = Math.min(W, (maxX + 1) * sx + pad) - rx;
  const rh = H - ry; // alareuna aina kuvan alareunaan asti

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
