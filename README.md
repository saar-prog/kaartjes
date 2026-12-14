# Kaartjes

Een kleine web-app om klantenkaarten op je telefoon te bewaren.

- Kaart toevoegen door de barcode of QR-code te scannen, of het nummer in te typen.
- Aan de kassa toont de app de barcode groot op een wit scherm.
- Alles blijft op je eigen telefoon (localStorage). Geen account, geen server, geen tracking.
- Werkt zonder internet nadat je hem één keer hebt geopend.

Gebruikt [ZXing](https://github.com/zxing-js/library) (Apache 2.0) om te scannen en [bwip-js](https://github.com/metafloor/bwip-js) (MIT) om barcodes te tekenen; beide zitten in `lib/`.

Hosten kan op elke webserver met https: zet de bestanden in één map, er is geen build-stap.
