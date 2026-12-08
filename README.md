# Tee oma vaalijuliste – esittelyversio

Kokeiluversio vaalimainosnäyttelyn (kevät 2027) interaktiivisesta osiosta. Kävijä valitsee vuosikymmenen, teeman ja iskulauseen, voi lisätä nimen ja oman kuvan ja saa julisteen vuosikymmenen tyyliin.

Kyseessä on keskeneräinen prototyyppi. Julisteet ovat näyttelyä varten tehtyjä kokeiluja, eivät oikeita vaalimainoksia.

## Käyttö

- **Kameralla:** valitse kuvavaiheessa ”Ota kuva ja liitä se julisteeseen”. Selain kysyy lupaa kameran käyttöön.
- **Valmiilla kuvalla:** lisää osoitteen perään `?dev=1`. Kameranäkymään tulee painike ”Testikuva tiedostosta”, jolla voi valita kuvan koneelta.

Toimii Chromessa ja Edgessä.

## Kuva ei lähde koneelta

- Henkilö irrotetaan taustasta selaimessa paikallisella MediaPipe-mallilla. Kuvaa ei lähetetä minnekään.
- Sivun sisältöturvakäytäntö (Content Security Policy) estää yhteydet muualle kuin sivun omiin tiedostoihin.
- Kuvaa ei tallenneta. Se poistetaan, kun aloitetaan alusta tai sivua ei käytetä kahteen minuuttiin, ja sivu ladataan silloin uudelleen.

## Tekoälyn käyttö

Taustakuvat, kuvitukset ja iskulauseiden käsin piirretyn näköiset kirjoitukset on tehty etukäteen OpenAI:n kuvamallilla (gpt-image-2.6) tyyliohjeiden pohjalta. Ne on esitarkistettu, mutta niitä ei ole vielä hyväksytty näyttelyyn. Iskulauseet ovat näyttelyä varten kirjoitettuja, eivät historiallisia lainauksia. Jokaisessa julisteessa on merkintä ”Tekoälyavusteinen näyttelyjuliste. Ei todellinen vaalimainos.”

## Paikallinen ajo

Tarvitaan Python 3. Käynnistä `kaynnista.cmd` tai komento `py palvelin.py` ja avaa `http://localhost:8765/`.

## Kolmannen osapuolen osat

- MediaPipe Tasks Vision 0.10.14 (`vendor/tasks-vision/`), Google, Apache License 2.0.
- Selfie Segmenter -malli (`models/selfie_segmenter.tflite`), Google MediaPipe, Apache License 2.0.

Lisenssin teksti on tiedostossa [`lisenssit/LICENSE-APACHE-2.0.txt`](lisenssit/LICENSE-APACHE-2.0.txt).

Fontit (`fontit/`) ovat SIL Open Font License 1.1 -lisenssin alaisia: UnifrakturMaguntia, Old Standard TT, Anton, Barlow, Barlow Condensed, Libre Franklin, Archivo Black, Inter, Caveat, Yesteryear, Poppins ja Fraunces. Lisenssi ja tekijät ovat jokaisen fontin kansiossa tiedostossa `OFL.txt`. Fontteja ei ole muokattu.
