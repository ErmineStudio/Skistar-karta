# Skistar-map

Chrome-tillägg för eget bruk som visar lediga SkiStar-boenden på en karta. Det lägger till knappen
**Visa på karta** bredvid Meny och Destinationer på SkiStars bokningssida och visar boendet du tittar
på tillsammans med andra lediga boenden i närheten.

Tillägget är fristående och har ingen koppling till SkiStar.

## Lägg till i Chrome

1. **Hämta filerna.** Klicka på **Code** och sedan **Download ZIP** på GitHub-sidan och packa upp filen.
   Du kan också klona repot med `git clone`.
2. Lägg mappen där den kan ligga kvar. Chrome läser tillägget därifrån, så det slutar fungera om mappen flyttas eller tas bort.
3. Öppna `chrome://extensions` i Chrome.
4. Slå på **Programmerarläge** (Developer mode) uppe till höger.
5. Klicka på **Läs in okomprimerat tillägg** (Load unpacked) och välj mappen som innehåller `manifest.json`.
6. Öppna eller ladda om [SkiStars bokningssida](https://www.skistar.com/sv/boka-online/Catalog2). Knappen **Visa på karta** ligger i raden högst upp.

### Uppdatera

Ersätt filerna i mappen med de nya, eller kör `git pull`. Klicka sedan på uppdateringspilen på tilläggets
kort i `chrome://extensions` och ladda om SkiStars sida.

### Ta bort

Klicka på **Ta bort** på tilläggets kort i `chrome://extensions`.

## Använda

- **På ett boende:** det du tittar på visas i rött och andra lediga i vitt. Välj avstånd och antal dygn överst.
- **I en söklista:** alla lediga boenden på de orter du sökt på visas. Byt eller lägg till orter i kartvyn.
- **Filter:** sovrum, bäddar, avstånd till lift, yta, pris, typ (en eller flera), bastu, kamin och husdjur. Boendet du tittar på visas alltid.
- Klicka på en markör för pris, bäddar, storlek och länk. Boenden på samma koordinat delar markör.

## Så fungerar det

SkiStar skickar med hela sökresultatet, med koordinater, i sidans HTML. Tillägget läser det
(`src/data.js`) och ritar kartan (`src/map.js`). Om du byter datum eller gäster utan att sidan
laddas om hämtar tillägget sidan du har öppen en gång till. SkiStars API:er anropas inte.

Kartbilderna kommer från OpenStreetMap, som därför ser vilket kartområde du tittar på.

## Begränsningar

- Bara boenden som är lediga från vald ankomstdag visas. Utan valt datum gäller dagens datum.
- Listan tar inte hänsyn till antal gäster, så använd filtret för bäddar.
- Paket med skipass visas inte.
- Koordinaterna är SkiStars egna och gäller ofta huset, inte den enskilda lägenheten.
- Formatet är odokumenterat. Ändrar SkiStar sidan kan tillägget sluta fungera.

## Testa

`node test/data.test.js` kontrollerar tolkningen av sökresultatet. Leaflet 1.9.4 ligger i `vendor/leaflet`.

## Licens

[MIT](LICENSE). Du får använda, ändra, utveckla och sprida tillägget fritt, så länge upphovsraden med länken
till originalet och licenstexten följer med.

Leaflet i `vendor/leaflet` har en egen licens, BSD 2-Clause. Den finns i `vendor/leaflet/LICENSE`.
