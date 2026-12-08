// Vaalijulisteprototyyppi. Kaikki tiedot ovat vain tämän sivun muistissa:
// ei verkkoyhteyksiä, ei selaimen tallennustilaa, ei tiedostoja levylle.

import { TEEMAT, TYYLIT, ISKULAUSEET, VUOSIKYMMENET } from "./data.js";
import { piirraJuliste } from "./templates.js";
import { lataaSegmentoija, irrotaHenkilo } from "./segmentointi.js";
import { lataaTaustat, valitseTaustat } from "./taustat.js";
import { lataaFontit } from "./fontit.js";
import { vapauta } from "./kuvankasittely.js";

const $ = (s) => document.querySelector(s);
const DEV = new URLSearchParams(location.search).has("dev");
// Vain testitilassa: ?dev=1&taustat=pilotti/openai2 käyttää koekansion kuvia ja kirjoituksia taustat/-kansion sijaan.
const TESTISARJA = DEV ? new URLSearchParams(location.search).get("taustat") : null;
const AIKAKATKAISU_MS = 120_000;
const KIITOS_MS = 6_000;

// Esimerkkisanoja. Lopullinen estolista ja oikeiden ehdokkaiden nimet täydennetään ennen käyttöönottoa.
const ESTOLISTA = ["perkele", "vittu", "paska", "huora", "natsi"];

let tila = uusiTila();
let historia = [];
let virta = null;
let aikakatkaisu = null;

function uusiTila() {
  return { vuosi: null, teema: null, lause: 0, nimi: "", numero: 2 + Math.floor(Math.random() * 249), hahmo: null };
}

/* ---------- näkymät ---------- */

function nayta(id, { kirjaa = true } = {}) {
  const nyt = document.querySelector(".nakyma.aktiivinen");
  if (kirjaa && nyt && nyt.id !== id) historia.push(nyt.id);
  document.querySelectorAll(".nakyma").forEach((n) => n.classList.toggle("aktiivinen", n.id === id));
  window.scrollTo(0, 0);
  const otsikko = document.getElementById(id).querySelector("h1, h2");
  if (otsikko) { otsikko.tabIndex = -1; otsikko.focus({ preventScroll: true }); }
}

function takaisin() {
  if (document.querySelector("#n-kamera.aktiivinen")) sammutaKamera();
  const edellinen = historia.pop();
  if (edellinen) nayta(edellinen, { kirjaa: false });
}

function ilmoita(teksti, ms = 4000) {
  const el = $("#ilmoitus");
  el.textContent = teksti;
  el.classList.add("nakyy");
  setTimeout(() => el.classList.remove("nakyy"), ms);
}

/* ---------- valinnat ---------- */

function rakennaValinnat() {
  const vk = $("#vuosikymmenet");
  for (const v of VUOSIKYMMENET) {
    const b = document.createElement("button");
    b.className = "kortti";
    const c = document.createElement("canvas");
    piirraJuliste(c, { vuosi: v.vuosi, teema: "tyo", iskulause: ISKULAUSEET[v.vuosi].tyo[1], nimi: "", numero: 12, hahmo: null });
    b.append(c);
    const o = document.createElement("strong"); o.textContent = v.otsikko;
    const k = document.createElement("span"); k.textContent = v.kuvaus;
    b.append(o, k);
    b.addEventListener("click", () => { tila.vuosi = v.vuosi; nayta("n-teema"); });
    vk.append(b);
  }

  const tm = $("#teemat");
  for (const t of TEEMAT) {
    const b = document.createElement("button");
    b.className = "valinta";
    b.textContent = t.nimi;
    b.addEventListener("click", () => { tila.teema = t.id; rakennaLauseet(); nayta("n-iskulause"); });
    tm.append(b);
  }
}

function rakennaLauseet() {
  const el = $("#iskulauseet");
  el.replaceChildren();
  ISKULAUSEET[tila.vuosi][tila.teema].forEach((lause, i) => {
    const b = document.createElement("button");
    b.className = "valinta lause";
    const t = document.createElement("small"); t.textContent = TYYLIT[i];
    const l = document.createElement("span"); l.textContent = lause;
    b.append(t, l);
    b.addEventListener("click", () => { tila.lause = i; nayta("n-nimi"); });
    el.append(b);
  });
}

function tarkistaNimi(arvo) {
  const nimi = arvo.replace(/\s+/g, " ").trim();
  if (!nimi) return { nimi: "" };
  if (nimi.length < 2) return { virhe: "Nimi on liian lyhyt." };
  if (!/^\p{L}[\p{L}' .-]*$/u.test(nimi)) return { virhe: "Käytä vain kirjaimia, välilyöntiä ja yhdysmerkkiä." };
  const pieni = nimi.toLowerCase();
  if (ESTOLISTA.some((s) => pieni.includes(s))) return { virhe: "Valitse toinen nimi." };
  return { nimi };
}

/* ---------- kamera ---------- */

async function avaaKamera() {
  nayta("n-kamera");
  $("#kamera-tila").textContent = "Kamera käynnistyy…";
  $("#ota-kuva").disabled = true;
  try {
    virta = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: "user" }, audio: false });
    const v = $("#video");
    v.srcObject = virta;
    await v.play();
    $("#kamera-tila").textContent = "";
    $("#ota-kuva").disabled = false;
  } catch (e) {
    $("#kamera-tila").textContent = "Kameraa ei saatu käyttöön. Voit jatkaa ilman kuvaa.";
  }
}

function sammutaKamera() {
  if (virta) virta.getTracks().forEach((t) => t.stop());
  virta = null;
  const v = $("#video");
  v.pause();
  v.srcObject = null;
}

function laskuri(sekunnit) {
  return new Promise((valmis) => {
    const el = $("#laskuri");
    let n = sekunnit;
    el.textContent = n;
    const ajastin = setInterval(() => {
      n--;
      if (n <= 0) { clearInterval(ajastin); el.textContent = ""; valmis(); }
      else el.textContent = n;
    }, 1000);
  });
}

async function otaKuva() {
  $("#ota-kuva").disabled = true;
  await laskuri(3);
  const v = $("#video");
  if (!v.videoWidth) return;
  const c = document.createElement("canvas");
  c.width = v.videoWidth; c.height = v.videoHeight;
  const ctx = c.getContext("2d");
  ctx.translate(c.width, 0); ctx.scale(-1, 1); // peilikuva kuten esikatselussa
  ctx.drawImage(v, 0, 0);
  sammutaKamera();
  await kasitteleKuva(c);
}

async function kasitteleKuva(lahde) {
  nayta("n-esikatselu");
  const tilaEl = $("#esikatselu-tila");
  const esik = $("#hahmo-esikatselu");
  esik.width = 0;
  tilaEl.textContent = "Irrotetaan taustasta…";
  $("#hyvaksy-kuva").disabled = true;
  try {
    const tulos = await irrotaHenkilo(lahde);
    lahde.width = 0; // alkuperäinen kuva pois muistista
    if (tulos.virhe) { tilaEl.textContent = tulos.virhe; return; }
    vapautaHahmo();
    tila.hahmo = tulos.hahmo;
    esik.width = tila.hahmo.width; esik.height = tila.hahmo.height;
    esik.getContext("2d").drawImage(tila.hahmo, 0, 0);
    tilaEl.textContent = "";
    $("#hyvaksy-kuva").disabled = false;
  } catch (e) {
    tilaEl.textContent = "Kuvan käsittely epäonnistui. Voit ottaa uuden kuvan tai jatkaa ilman kuvaa.";
    console.error(e);
  }
}

function vapautaHahmo() {
  vapauta(tila.hahmo); // tasoitettu kopio
  if (tila.hahmo) tila.hahmo.width = 0;
  tila.hahmo = null;
}

/* ---------- juliste ---------- */

function teeJuliste() {
  piirraJuliste($("#juliste"), {
    vuosi: tila.vuosi,
    teema: tila.teema,
    iskulause: ISKULAUSEET[tila.vuosi][tila.teema][tila.lause],
    nimi: tila.nimi,
    numero: tila.numero,
    hahmo: tila.hahmo,
  });
  nayta("n-juliste");
}

/* ---------- istunnon tyhjennys ---------- */

const ILMOITUKSET = {
  aika: "Istunto päättyi. Tiedot ja kuva poistettiin.",
  alusta: "Tiedot ja kuva poistettiin.",
};
let nollataan = false;

// Tyhjentää kaiken tämän sivun muistista.
function tyhjenna() {
  sammutaKamera();
  vapautaHahmo();
  for (const id of ["#juliste", "#hahmo-esikatselu"]) $(id).width = 0;
  $("#nimi").value = "";
  $("#nimi-virhe").textContent = "";
  $("#testikuva").value = "";
  tila = uusiTila();
  historia = [];
}

// Tyhjentää ja lataa sivun kokonaan uudelleen, jolloin myös selaimen muisti vapautuu.
function nollaa(syy) {
  if (nollataan) return;
  nollataan = true;
  tyhjenna();
  const osoite = new URL(location.href);
  osoite.hash = "";
  osoite.searchParams.delete("ilmoitus");
  if (syy) osoite.searchParams.set("ilmoitus", syy);
  location.replace(osoite.href);
}

function naytaLatausilmoitus() {
  const osoite = new URL(location.href);
  const syy = osoite.searchParams.get("ilmoitus");
  if (!syy) return;
  osoite.searchParams.delete("ilmoitus");
  history.replaceState(null, "", osoite.href);
  if (ILMOITUKSET[syy]) ilmoita(ILMOITUKSET[syy]);
}

function kaynnistaAikakatkaisu() {
  clearTimeout(aikakatkaisu);
  aikakatkaisu = setTimeout(() => {
    if (!document.querySelector("#n-aloitus.aktiivinen")) nollaa("aika");
  }, AIKAKATKAISU_MS);
}

/* ---------- tapahtumat ---------- */

function kytke() {
  document.querySelectorAll("[data-siirry]").forEach((b) => b.addEventListener("click", () => nayta(b.dataset.siirry)));
  document.querySelectorAll("[data-takaisin]").forEach((b) => b.addEventListener("click", takaisin));

  $("#vahvista-nimi").addEventListener("click", () => {
    const t = tarkistaNimi($("#nimi").value);
    if (t.virhe) { $("#nimi-virhe").textContent = t.virhe; return; }
    $("#nimi-virhe").textContent = "";
    tila.nimi = t.nimi;
    lataaSegmentoija().catch(() => {}); // ladataan valmiiksi taustalla
    nayta("n-kuvakysymys");
  });
  $("#nimi").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#vahvista-nimi").click(); });
  $("#ohita-nimi").addEventListener("click", () => { tila.nimi = ""; $("#nimi").value = ""; nayta("n-kuvakysymys"); });

  $("#ilman-kuvaa").addEventListener("click", () => { vapautaHahmo(); teeJuliste(); });
  $("#avaa-kamera").addEventListener("click", avaaKamera);
  $("#peru-kamera").addEventListener("click", () => { sammutaKamera(); takaisin(); });
  $("#ota-kuva").addEventListener("click", otaKuva);

  if (DEV) {
    $("#testikuva-nappi").hidden = false;
    $("#testikuva").addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const bmp = await createImageBitmap(f);
      const c = document.createElement("canvas");
      c.width = bmp.width; c.height = bmp.height;
      c.getContext("2d").drawImage(bmp, 0, 0);
      bmp.close();
      e.target.value = "";
      sammutaKamera();
      await kasitteleKuva(c);
    });
  }

  $("#hyvaksy-kuva").addEventListener("click", teeJuliste);
  $("#uusi-kuva").addEventListener("click", () => { vapautaHahmo(); historia.pop(); avaaKamera(); });
  $("#hylkaa-kuva").addEventListener("click", () => { vapautaHahmo(); teeJuliste(); });

  $("#vaihda-lause").addEventListener("click", () => { tila.lause = (tila.lause + 1) % 3; teeJuliste(); historia.pop(); });
  $("#alusta").addEventListener("click", () => nollaa("alusta"));
  $("#tulosta").addEventListener("click", () => window.print());
  window.addEventListener("afterprint", () => {
    if (!document.querySelector("#n-juliste.aktiivinen")) return;
    vapautaHahmo();
    nayta("n-kiitos", { kirjaa: false });
    setTimeout(() => nollaa(), KIITOS_MS);
  });

  for (const ev of ["pointerdown", "keydown", "touchstart"]) document.addEventListener(ev, kaynnistaAikakatkaisu, { passive: true });
  window.addEventListener("pagehide", tyhjenna);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !document.querySelector("#n-aloitus.aktiivinen")) nollaa();
  });
}

await lataaFontit();
if (TESTISARJA) {
  const maara = await lataaTaustat(TESTISARJA);
  valitseTaustat(TESTISARJA);
  console.info(`Testitila: taustat/${TESTISARJA}/ (${maara} kuvaa)`);
} else {
  await lataaTaustat();
}
rakennaValinnat();
kytke();
naytaLatausilmoitus();
kaynnistaAikakatkaisu();
