// Julisteiden ja käyttöliittymän fontit. Ne ovat sovelluksen omassa kansiossa (fontit/), joten juliste
// näyttää samalta jokaisella koneella eikä selain hae mitään verkosta. Kaikki ovat SIL Open Font
// License 1.1 -lisenssin alaisia, ja lisenssi on jokaisen fontin vieressä (fontit/<perhe>/OFL.txt).
//
// Yksipainoisille fonteille annetaan koko painoalue (100–900), jottei selain lihavoi niitä keinotekoisesti,
// jos pohja pyytää lihavaa. Muuttuvassa fontissa paino rajataan alueeseen: Libre Franklin on aina
// 900 (Franklin Gothic Heavyn tilalle) ja Caveat 400–700.

const KAIKKI = "100 900";
const FONTIT = [
  ["UnifrakturMaguntia", "unifrakturmaguntia/UnifrakturMaguntia-Book.ttf", { weight: KAIKKI }],
  ["Old Standard TT", "oldstandardtt/OldStandard-Bold.ttf", { weight: "700" }],
  ["Old Standard TT", "oldstandardtt/OldStandard-Italic.ttf", { weight: "400", style: "italic" }],
  ["Anton", "anton/Anton-Regular.ttf", { weight: KAIKKI }],
  ["Barlow Condensed", "barlowcondensed/BarlowCondensed-Bold.ttf", { weight: KAIKKI }],
  ["Barlow", "barlow/Barlow-Bold.ttf", { weight: KAIKKI }],
  ["Libre Franklin", "librefranklin/LibreFranklin-VF.ttf", { weight: "900" }],
  ["Archivo Black", "archivoblack/ArchivoBlack-Regular.ttf", { weight: KAIKKI }],
  ["Inter", "inter/Inter-VF.ttf", { weight: KAIKKI }],
  ["Inter", "inter/Inter-Italic-VF.ttf", { weight: KAIKKI, style: "italic" }],
  ["Caveat", "caveat/Caveat-VF.ttf", { weight: "400 700" }],
  ["Yesteryear", "yesteryear/Yesteryear-Regular.ttf", { weight: KAIKKI }],
  ["Poppins", "poppins/Poppins-Bold.ttf", { weight: KAIKKI }],
  ["Fraunces Soft", "fraunces/Fraunces72ptSuperSoft-Black.ttf", { weight: KAIKKI }],
];

// Lataa fontit ennen ensimmäistä piirtoa: canvas ei odota fonttia, vaan piirtää heti varafontilla.
// Jos jokin fontti puuttuu, pohjat käyttävät fonttiluettelon seuraavaa vaihtoehtoa.
export async function lataaFontit() {
  const tulokset = await Promise.allSettled(FONTIT.map(async ([perhe, tiedosto, kuvaus]) => {
    const fontti = new FontFace(perhe, `url("fontit/${tiedosto}")`, kuvaus);
    document.fonts.add(fontti);
    await fontti.load();
  }));
  const puuttuvat = FONTIT.filter((_, i) => tulokset[i].status === "rejected").map(([, tiedosto]) => tiedosto);
  if (puuttuvat.length) console.warn("Fontteja ei saatu ladattua:", puuttuvat.join(", "));
  return FONTIT.length - puuttuvat.length;
}
