// Etukäteen generoidut ja tarkistetut taustakuvat kansiosta taustat/.
// Palvelin kertoo kansion kuvat osoitteessa taustat/luettelo.json. Kuvat ladataan kerran käynnistyksessä.
// Jos kuvaa ei ole, julistepohja piirtää väliaikaisen taustan koodilla.
//
// Tiedoston nimi = tunnus (+ valinnainen teema), esim. 1940-maisema.jpg tai 1940-maisema-luonto.jpg.
// Teemaversio voittaa yleisversion.
//
// Sovellus käyttää vain taustat/-kansion omia kuvia. Vertailusivu (vertailu.html) voi ladata myös
// alikansioiden sarjoja, esim. taustat/pilotti/gemini/, ja vaihtaa niiden välillä.

const SARJAT = new Map(); // kansio ("" = taustat/) -> Map(tunnus -> Image)
const PAATE = /\.(jpe?g|png|webp)$/i;
const ALIKANSIO = /^[a-z0-9-]+(\/[a-z0-9-]+)*$/;
let valittu = "";

export async function lataaTaustat(kansio = "") {
  if (kansio && !ALIKANSIO.test(kansio)) return 0;
  const polku = "taustat/" + (kansio ? kansio + "/" : "");
  const kuvat = new Map();
  SARJAT.set(kansio, kuvat);
  let tiedostot = [];
  try {
    const vastaus = await fetch(polku + "luettelo.json", { cache: "no-store" });
    if (vastaus.ok) tiedostot = await vastaus.json();
  } catch {
    return 0; // ei taustoja, käytetään koodilla piirrettyjä
  }
  await Promise.all(tiedostot.filter((n) => PAATE.test(n)).map(async (nimi) => {
    const kuva = new Image();
    kuva.src = polku + encodeURIComponent(nimi);
    try {
      await kuva.decode();
      kuvat.set(nimi.replace(PAATE, "").toLowerCase(), kuva);
    } catch {
      console.warn("Taustakuvaa ei voitu lukea:", polku + nimi);
    }
  }));
  return kuvat.size;
}

// Vain vertailusivulle: valitsee ladatun sarjan. null = ei taustakuvia (koodilla piirretyt taustat).
export function valitseTaustat(kansio) {
  valittu = kansio;
}

export function taustakuva(tunnus, teema) {
  const kuvat = SARJAT.get(valittu);
  if (!kuvat) return null;
  return (teema && kuvat.get(`${tunnus}-${teema}`)) || kuvat.get(tunnus) || null;
}

// Iskulauseen käsin piirretty kirjoitus: teksti-<vuosi>-<teema>-<tiiviste>.png. Tiiviste lasketaan iskulauseen
// tekstistä, joten muutettu iskulause ei koskaan saa vanhaa kirjoitusta, vaan pohja käyttää fonttia.
export function tekstikuva(vuosi, teema, iskulause) {
  const kuvat = SARJAT.get(valittu);
  return (kuvat && kuvat.get(`teksti-${vuosi}-${teema}-${tiiviste(iskulause)}`)) || null;
}

// FNV-1a 32 bit UTF-8-tavuista, sama kuin tyokalut/generoi_taustat.py:n tiiviste().
function tiiviste(teksti) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(teksti)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}
