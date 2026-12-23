<img src="logo/espark-180.png" width="90" alt="ESPark logo">

# ESPark

Webová aplikace pro ESP32 s kulatým displejem. Vyberete hotový program nebo si obrazovky složíte sami a přes USB je nahrajete do desky. Nic se nepřekládá a aplikaci si můžete nainstalovat do počítače i telefonu.

## Spuštění

1. Otevřete **[konypp.github.io/espark](https://konypp.github.io/espark/)** v Chrome nebo Edge na počítači. Firefox a Safari se k desce přes USB připojit neumí.
2. Bez internetu můžete použít stažený soubor [`espark.html`](espark.html) (na jeho stránce tlačítko **Download raw file**), který otevřete ve stejném prohlížeči.
3. V **Nastavení desky** vyplňte WiFi a město, pokud chcete čas, teplotu nebo cenu bitcoinu. Pro události z kalendáře vložte tajnou adresu iCal (Google Kalendář nebo Outlook). Ukládá se jen v prohlížeči a v desce.
4. Připojte desku přes USB, vyberte program a klikněte na **Nahrát**.
5. Další úpravy už můžete posílat **přes Bluetooth**, i z Chrome na Androidu: v okně nahrávání zvolte *Poslat přes Bluetooth* a opište čtyřmístný kód, který ukáže displej.

Název a heslo WiFi se ukládají jen ve vašem prohlížeči a do desky. V tomto repozitáři nejsou.

## Instalace jako aplikace

Otevřete [konypp.github.io/espark](https://konypp.github.io/espark/) a klikněte nahoře na **Nainstalovat**. Když tam tlačítko není, použijte nabídku prohlížeče:

- **Android (Chrome):** ⋮ → *Přidat na plochu* → *Nainstalovat*
- **Počítač (Chrome):** ikona instalace v adresním řádku
- **Počítač (Edge):** … → *Aplikace* → *Nainstalovat tento web jako aplikaci*

Nainstalovaná aplikace se spustí i bez internetu, má stejné výtvory a nastavení jako web ve stejném prohlížeči a novou verzi sama nabídne. Odinstalací s volbou smazat data se smažou i uložené výtvory.

## Co umí

- **Knihovna:** 26 hotových programů s živým náhledem (oči, hodiny, teploměr, kalendář, cena bitcoinu, vzkaz, animace), i v angličtině.
- **Editor bez kódu:** skládání obrazovek a kreslení animací, i z obrázku nebo GIFu.
- **Ruční nahrání:** vlastní soubory `.bin` a `.hex` na zvolené adresy.
- **Export:** výtvor jako soubor `.espark` (sdílení, přenos mezi zařízeními, Načíst ze souboru) nebo jako hotový `.bin` pro desku na adresu 0x0.
- **Bluetooth:** bezdrátové posílání obrazovek a nastavení do desky (firmware 1.1 a novější).
- **Čeština na displeji:** háčky a čárky ve všech textech, dnech i kalendáři (firmware 1.3, písma vytvořená skriptem zdroj/build/fontcz.py).
- **Sériový monitor:** čtení výstupu desky a odesílání textu.

## Podporovaný hardware

Knihovna a editor fungují pro ESP32-C3 (Super Mini) s displejem GC9A01A 240×240. Výchozí zapojení, které jde v aplikaci změnit:

| Displej / součástka | Pin |
| --- | --- |
| SCL | 6 |
| SDA | 7 |
| DC | 5 |
| CS | 10 |
| RST | 4 |
| Bzučák | 3 |
| Tlačítko (BOOT) | 9 |

> Aplikace zatím nebyla vyzkoušená na skutečné desce.

## Zdrojové soubory

- `zdroj/app/`: webová aplikace, v `fw/` je přeložený firmware
- `zdroj/firmware/OkaFirmware/`: firmware pro Arduino
- `zdroj/build/`: skript, který vše složí do `espark.html` a vedle něj vytvoří `manifest.webmanifest` a `sw.js` (instalace a běh bez internetu)

Sestavení (potřebuje Node.js):

```sh
npm pack esptool-js@0.7.1
tar xzf esptool-js-0.7.1.tgz
node zdroj/build/build2.mjs package/bundle.js zdroj/app espark.html
```

Firmware se překládá s jádrem ESP32 3.3.13 a knihovnami Adafruit GFX, Adafruit GC9A01A, ArduinoJson 7 a NimBLE-Arduino 2.6, deska `esp32:esp32:esp32c3:CDCOnBoot=cdc,PartitionScheme=no_ota`. Obsah z aplikace leží v oddílu spiffs na adrese 0x210000.

Aplikace obsahuje [esptool-js](https://github.com/espressif/esptool-js) od Espressif Systems (licence Apache 2.0).
