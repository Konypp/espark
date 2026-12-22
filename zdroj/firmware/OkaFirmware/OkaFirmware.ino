// Univerzalni firmware pro kulaty displej GC9A01A (240x240) a ESP32-C3
// Obrazovky, barvy, animace a nastaveni si cte z oddilu "spiffs" (adresa 0x290000),
// kam je zapise webova aplikace ESPark. Neni potreba nic prekladat.
//
// Bluetooth: aplikace ESPark posle novy obsah bezdratove (kod pro potvrzeni ukaze displej).
//
// Tlacitko: kratky stisk = dalsi obrazovka (nebo vypnuti budiku), podrzet 1 s = budik zap/vyp

#include "typy.h"
#include "ical.h"
#include <SPI.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <time.h>
#include <esp_partition.h>
#include <esp_mac.h>
#include <ArduinoJson.h>
#include <Adafruit_GFX.h>
#include <Adafruit_GC9A01A.h>
#include "latin2.h"
#include "pismo_s9.h"      // FreeSans s ceskymi znaky (ISO-8859-2), viz zdroj/build/fontcz.py
#include "pismo_sb12.h"
#include "pismo_sb24.h"
#include <NimBLEDevice.h>

#define FW_VERSION "1.3"
#define MAX_SCREENS 12
#define MAX_FRAMES 200

// ---------------- barvy ----------------
#define CERNA 0x0000
#define BILA  0xFFFF
#define SEDA  0x4208

uint16_t barva565(const char* s, uint16_t vychozi) {
  if (!s || s[0] != '#' || strlen(s) < 7) return vychozi;
  long v = strtol(s + 1, nullptr, 16);
  uint8_t r = (v >> 16) & 255, g = (v >> 8) & 255, b = v & 255;
  return ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3);
}

// ---------------- nastaveni ----------------
struct Nastaveni {
  char ssid[33] = "", heslo[65] = "";
  char tz[64] = "CET-1CEST,M3.5.0,M10.5.0/3";
  char ical[300] = "";
  float sirka = 50.08, delka = 14.43;
  int sck = 6, mosi = 7, dc = 5, cs = 10, rst = 4, bl = -1, bzucak = 3, tlacitko = 9;
  int rotace = 0;
  long spiHz = 40000000;
  int autoSek = 0;                 // 0 = jen tlacitkem
  bool budikZap = false; int budikH = 7, budikM = 0;
  bool spanekZap = true; int spanekOd = 22, spanekDo = 6;
} S;

Obrazovka obr[MAX_SCREENS];
int pocetObr = 0;
Snimek snimky[MAX_FRAMES];
int pocetSnimku = 0;
const esp_partition_t* datOddil = nullptr;
uint32_t binarniStart = 0;          // kde v oddilu zacinaji snimky
uint32_t binarniDelka = 0;
bool mamObsah = false;

Adafruit_GC9A01A* tft = nullptr;
GFXcanvas16* c = nullptr;

// bitcoin (CoinGecko, bez klice)
int btcMena = -1;
bool chciBtc = false, mamBtc = false;
float btcCena = 0, btcZmena = 0, btcGraf[48];
int btcBodu = 0;
unsigned long dalsiBtc = 0;
const char* MENY[] = { "usd", "czk", "eur" };

// kalendar (stahuje se v samostatne uloze, aby displej nezamrzl)
bool chciKal = false;
volatile bool mamKal = false;
Udalost kalUd[MAX_UDALOSTI];
int kalPocet = 0;
SemaphoreHandle_t kalZamek = nullptr;
char kalChyba[24] = "";

// ---------------- nacteni obsahu ----------------
static const char VYCHOZI[] PROGMEM = R"({"settings":{},"screens":[{"type":"eyes"},{"type":"clock"}]})";

void nactiObrazovku(JsonObject o, Obrazovka& b) {
  memset(&b, 0, sizeof(b));
  const char* t = o["type"] | "eyes";
  b.pozadi = barva565(o["bg"] | "#000000", CERNA);
  if (!strcmp(t, "eyes")) {
    b.typ = T_OCI;
    b.barva = barva565(o["color"] | "#00ffff", 0x07FF);
    b.barva2 = barva565(o["angry"] | "#ffa500", 0xFD20);
    b.barva3 = barva565(o["pupilColor"] | "#000000", CERNA);
    b.w = o["w"] | 62; b.h = o["h"] | 86; b.mezera = o["gap"] | 44; b.y = o["y"] | 115;
    b.kulatost = o["round"] | 1.0f;
    const char* z = o["pupil"] | "round";
    b.zornice = !strcmp(z, "none") ? 0 : !strcmp(z, "slit") ? 2 : 1;
    b.zorniceR = o["pupilR"] | 16;
    b.odlesk = o["glint"] | true; b.pohled = o["look"] | true; b.mrkani = o["blink"] | true;
    b.spi = o["sleep"] | true;
    b.naladaSek = o["moodEvery"] | 8;
    JsonArray m = o["moods"];
    if (m.isNull()) b.nalady = 0x0F;
    else for (const char* n : m) {
      if (!strcmp(n, "happy")) b.nalady |= 1;
      if (!strcmp(n, "sleepy")) b.nalady |= 2;
      if (!strcmp(n, "angry")) b.nalady |= 4;
      if (!strcmp(n, "surprised")) b.nalady |= 8;
    }
  } else if (!strcmp(t, "clock") || !strcmp(t, "analog")) {
    b.typ = !strcmp(t, "clock") ? T_HODINY : T_ANALOG;
    b.barva = barva565(o["color"] | "#ffffff", BILA);
    b.barva2 = barva565(o["accent"] | "#00ffff", 0x07FF);
    b.barva3 = barva565(o["accent2"] | "#ffff00", 0xFFE0);
    b.jazyk = !strcmp(o["lang"] | "cs", "en") ? 1 : 0;
    b.krouzek = o["ring"] | true; b.datum = o["date"] | true; b.den = o["day"] | true; b.budik = o["alarm"] | true;
  } else if (!strcmp(t, "weather")) {
    b.typ = T_TEPLOTA;
    b.barva2 = barva565(o["accent"] | "#00ffff", 0x07FF);
    kopirujUtf8(b.nadpis, o["label"] | "Venku", sizeof(b.nadpis));
  } else if (!strcmp(t, "btc")) {
    b.typ = T_BTC;
    b.barva = barva565(o["color"] | "#ffffff", BILA);
    b.barva2 = barva565(o["accent"] | "#f7931a", 0xFC83);
    b.nahoru = barva565(o["up"] | "#2ee66b", 0x2F2D);
    b.dolu = barva565(o["down"] | "#ff4d4d", 0xFA69);
    const char* m = o["currency"] | "usd";
    b.mena = !strcmp(m, "czk") ? 1 : !strcmp(m, "eur") ? 2 : 0;
    b.graf = o["chart"] | true;
    kopirujUtf8(b.nadpis, o["label"] | "Bitcoin", sizeof(b.nadpis));
    if (btcMena < 0) btcMena = b.mena;
    chciBtc = true;
  } else if (!strcmp(t, "cal")) {
    b.typ = T_KAL;
    b.barva = barva565(o["color"] | "#ffffff", BILA);
    b.barva2 = barva565(o["accent"] | "#00ffff", 0x07FF);
    b.barva3 = barva565(o["accent2"] | "#ffd000", 0xFE80);
    b.styl = !strcmp(o["style"] | "next", "today") ? 1 : 0;
    kopirujUtf8(b.nadpis, o["label"] | "", sizeof(b.nadpis));
    chciKal = true;
  } else if (!strcmp(t, "text")) {
    b.typ = T_TEXT;
    b.blikat = o["blink"] | false;
    b.jazyk = !strcmp(o["lang"] | "cs", "en") ? 1 : 0;
    for (JsonObject r : o["lines"].as<JsonArray>()) {
      if (b.pocetRadku >= MAX_LINES) break;
      Radek& d = b.radky[b.pocetRadku++];
      kopirujUtf8(d.text, r["t"] | "", sizeof(d.text));
      d.vel = constrain((int)(r["s"] | 2), 1, 3);
      d.barva = barva565(r["c"] | "#ffffff", BILA);
    }
  } else if (!strcmp(t, "anim")) {
    b.typ = T_ANIM;
    b.prvniSnimek = pocetSnimku;
    for (JsonObject f : o["frames"].as<JsonArray>()) {
      if (pocetSnimku >= MAX_FRAMES) break;
      Snimek& s = snimky[pocetSnimku++];
      s.o = f["o"] | 0; s.n = f["n"] | 0; s.ms = f["ms"] | 100;
      b.pocetSnimku++;
    }
  }
}

void nactiObsah() {
  const char* json = VYCHOZI;
  size_t delka = strlen(VYCHOZI);
  char* precteno = nullptr;
  datOddil = esp_partition_find_first(ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_DATA_SPIFFS, nullptr);
  if (datOddil) {
    uint8_t h[12];
    uint32_t jl, bl;
    if (esp_partition_read(datOddil, 0, h, 12) == ESP_OK) {
      memcpy(&jl, h + 4, 4); memcpy(&bl, h + 8, 4);
      if (!memcmp(h, "OKA1", 4) && jl < 200000 && 12 + jl + bl <= datOddil->size && (precteno = (char*)malloc(jl + 1))) {
        if (esp_partition_read(datOddil, 12, precteno, jl) == ESP_OK) {
          json = precteno; delka = jl;
          binarniStart = 12 + jl; binarniDelka = bl;
          mamObsah = true;
        }
      }
    }
  }
  JsonDocument doc;
  if (deserializeJson(doc, json, delka)) { deserializeJson(doc, VYCHOZI); mamObsah = false; }

  JsonObject n = doc["settings"];
  strlcpy(S.ssid, n["ssid"] | "", sizeof(S.ssid));
  strlcpy(S.heslo, n["pass"] | "", sizeof(S.heslo));
  strlcpy(S.tz, n["tz"] | S.tz, sizeof(S.tz));
  strlcpy(S.ical, n["ical"] | "", sizeof(S.ical));
  S.sirka = n["lat"] | S.sirka; S.delka = n["lon"] | S.delka;
  JsonObject pin = n["pins"];
  S.sck = pin["sck"] | S.sck; S.mosi = pin["mosi"] | S.mosi; S.dc = pin["dc"] | S.dc; S.cs = pin["cs"] | S.cs;
  S.rst = pin["rst"] | S.rst; S.bl = pin["bl"] | S.bl; S.bzucak = pin["buzzer"] | S.bzucak; S.tlacitko = pin["button"] | S.tlacitko;
  S.rotace = n["rotation"] | 0;
  S.spiHz = n["spiHz"] | S.spiHz;
  S.autoSek = n["auto"] | 0;
  S.budikZap = n["alarm"]["on"] | false; S.budikH = n["alarm"]["h"] | 7; S.budikM = n["alarm"]["m"] | 0;
  S.spanekZap = n["night"]["on"] | true; S.spanekOd = n["night"]["from"] | 22; S.spanekDo = n["night"]["to"] | 6;

  for (JsonObject o : doc["screens"].as<JsonArray>()) {
    if (pocetObr >= MAX_SCREENS) break;
    nactiObrazovku(o, obr[pocetObr++]);
  }
  if (precteno) free(precteno);
  if (pocetObr == 0) { JsonDocument d2; deserializeJson(d2, VYCHOZI); for (JsonObject o : d2["screens"].as<JsonArray>()) nactiObrazovku(o, obr[pocetObr++]); }
}

// ---------------- stav ----------------
int aktualni = 0;
unsigned long dalsiPrepnuti = 0;
int nalada = NORMALNI;
float pohledX = 0, pohledY = 0, cilX = 0, cilY = 0;
unsigned long dalsiPohled = 0, dalsiNalada = 6000, dalsiMrknuti = 2000, zacatekMrknuti = 0;
bool mamTeplotu = false; float teplota = 0;
unsigned long dalsiTeplota = 0, dalsiWifi = 30000;
bool casSpusten = false, chciTeplotu = false;
bool budikZvoni = false; int denBudiku = -1; unsigned long zacatekZvoneni = 0;
unsigned long zpravaDo = 0; const char* zprava = "";
int snimek = 0; unsigned long dalsiSnimek = 0;

bool zjistiCas(struct tm& t) {
  time_t ted = time(nullptr);
  if (ted < 1700000000) return false;
  localtime_r(&ted, &t);
  return true;
}

const GFXfont* pismo(int vel) { return vel == 1 ? &FreeSans9ptCZ : vel == 2 ? &FreeSansBold12ptCZ : &FreeSansBold24ptCZ; }

void textNaStred(const char* utf, int y, const GFXfont* f, uint16_t barva, int x = 120) {
  char text[128]; doLatin2(utf, text, sizeof(text));
  int16_t x1, y1; uint16_t w, h;
  c->setFont(f); c->setTextSize(1); c->setTextColor(barva);
  c->getTextBounds(text, 0, 0, &x1, &y1, &w, &h);
  c->setCursor(x - w / 2 - x1, y - h / 2 - y1);
  c->print(text);
}

// ---------------- oci ----------------
void nakresliOko(const Obrazovka& b, int x, int y, float otevreni, int druh, bool leve, uint16_t barva) {
  if (druh == VESELA) {
    int r = b.w * 34 / 62;
    c->fillCircle(x, y + 10, r, barva);
    c->fillCircle(x, y + 22, r, b.pozadi);
    return;
  }
  if (druh == SPICI) { c->fillRoundRect(x - b.w / 2 + 1, y + 14, b.w - 2, 8, 4, barva); return; }
  int w = b.w, h = b.h;
  if (druh == PREKVAPENA) { w = w * 74 / 62; h = h * 98 / 86; }
  h = max(6, (int)(h * otevreni));
  int r = (int)((min(w, h) / 2 - 1) * b.kulatost);
  c->fillRoundRect(x - w / 2, y - h / 2, w, h, max(0, r), barva);
  if (h > 40 && b.zornice) {
    int zx = x + pohledX * 0.35, zy = y + pohledY * 0.35, zr = b.zorniceR;
    if (druh == PREKVAPENA) zr = zr * 3 / 4;
    if (b.zornice == 1) c->fillCircle(zx, zy, zr, b.barva3);
    else { int v = min(zr * 3 / 2, h / 2 - 8); c->fillRoundRect(zx - zr / 3, zy - v, zr * 2 / 3, 2 * v, zr / 3, b.barva3); }
    if (b.odlesk) c->fillCircle(zx + zr * 6 / 16, zy - zr * 6 / 16, max(2, zr * 5 / 16), BILA);
  }
  if (druh == OSPALA) c->fillRect(x - w / 2 - 8, y - h / 2 - 9, w + 16, h / 2 + 3, b.pozadi);
  if (druh == NASTVANA) {
    int t = y - h / 2 - 7, d = y - 4, a = x - w / 2 - 8, e = x + w / 2 + 8;
    if (leve) c->fillTriangle(a, t, e, t, e, d, b.pozadi);
    else      c->fillTriangle(a, t, e, t, a, d, b.pozadi);
  }
}

bool jeNoc() {
  struct tm t;
  if (!S.spanekZap || !zjistiCas(t)) return false;
  if (S.spanekOd > S.spanekDo) return t.tm_hour >= S.spanekOd || t.tm_hour < S.spanekDo;
  return t.tm_hour >= S.spanekOd && t.tm_hour < S.spanekDo;
}

void kresliOci(const Obrazovka& b, unsigned long ted) {
  int lx = 120 - b.mezera, px = 120 + b.mezera;
  if (b.spi && jeNoc()) {
    int dych = 4 * sin(ted / 900.0);
    nakresliOko(b, lx, b.y + dych, 1, SPICI, true, b.barva);
    nakresliOko(b, px, b.y + dych, 1, SPICI, false, b.barva);
    int kolik = (ted / 700) % 4;
    c->setFont(nullptr); c->setTextColor(b.barva);
    for (int i = 0; i < kolik; i++) { c->setTextSize(i + 2); c->setCursor(140 + i * 18, 80 - i * 22); c->print("z"); }
    return;
  }
  if (b.pohled && ted > dalsiPohled) { cilX = random(-22, 23); cilY = random(-14, 15); dalsiPohled = ted + random(900, 3000); }
  if (!b.pohled) cilX = cilY = 0;
  pohledX += (cilX - pohledX) * 0.25; pohledY += (cilY - pohledY) * 0.25;

  if (ted > dalsiNalada) {
    if (nalada == NORMALNI && b.nalady) {
      int moznosti[4], n = 0;
      for (int i = 0; i < 4; i++) if (b.nalady & (1 << i)) moznosti[n++] = VESELA + i;
      nalada = moznosti[random(n)];
      dalsiNalada = ted + random(2000, 3500);
    } else {
      nalada = NORMALNI;
      dalsiNalada = ted + random(b.naladaSek * 600, b.naladaSek * 1250);
    }
  }
  if (!b.nalady) nalada = NORMALNI;
  float otevreni = 1;
  if (b.mrkani) {
    if (ted > dalsiMrknuti) { zacatekMrknuti = ted; dalsiMrknuti = ted + random(2000, 5500); }
    unsigned long m = ted - zacatekMrknuti;
    if (zacatekMrknuti > 0 && m < 240) otevreni = fabs(m - 120.0) / 120.0;
  }
  uint16_t barva = nalada == NASTVANA ? b.barva2 : b.barva;
  nakresliOko(b, lx + pohledX, b.y + pohledY, otevreni, nalada, true, barva);
  nakresliOko(b, px + pohledX, b.y + pohledY, otevreni, nalada, false, barva);
}

// ---------------- hodiny ----------------
const char* const DNY[2][7] = { { "Neděle", "Pondělí", "Úterý", "Středa", "Čtvrtek", "Pátek", "Sobota" },
                                { "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday" } };
const char* const MESICE[2][12] = { { "leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec" },
                                   { "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December" } };
// datum podle jazyka: 0 = 22. 12. 2026 / December 22, 2026; kratce bez roku
void datumText(const struct tm& t, uint8_t jazyk, bool kratce, char* ven, size_t max) {
  if (jazyk == 1) { if (kratce) snprintf(ven, max, "%.3s %d", MESICE[1][t.tm_mon], t.tm_mday); else snprintf(ven, max, "%s %d, %d", MESICE[1][t.tm_mon], t.tm_mday, t.tm_year + 1900); }
  else if (kratce) snprintf(ven, max, "%d. %d.", t.tm_mday, t.tm_mon + 1);
  else snprintf(ven, max, "%d. %d. %d", t.tm_mday, t.tm_mon + 1, t.tm_year + 1900);
}

bool cekamNaCas(int y) {
  textNaStred("--:--", y, &FreeSansBold24ptCZ, SEDA);
  textNaStred(S.ssid[0] == 0 ? "nastav WiFi" : WiFi.status() == WL_CONNECTED ? "zjišťuji čas" : "hledám WiFi", y + 50, &FreeSans9ptCZ, BILA);
  return false;
}

void kresliHodiny(const Obrazovka& b) {
  struct tm t;
  if (!zjistiCas(t)) { cekamNaCas(115); return; }
  if (b.krouzek) for (int i = 0; i < 60; i++) {
    float u = i * PI / 30 - PI / 2;
    c->fillCircle(120 + 111 * cos(u), 120 + 111 * sin(u), i % 5 == 0 ? 4 : 2, i <= t.tm_sec ? b.barva2 : SEDA);
  }
  char text[32];
  snprintf(text, sizeof(text), "%d:%02d", t.tm_hour, t.tm_min);
  textNaStred(text, 112, &FreeSansBold24ptCZ, b.barva);
  if (b.den) textNaStred(DNY[b.jazyk][t.tm_wday], 62, &FreeSansBold12ptCZ, b.barva2);
  if (b.datum) { datumText(t, b.jazyk, false, text, sizeof(text)); textNaStred(text, 157, &FreeSans9ptCZ, b.barva); }
  if (b.budik) {
    if (S.budikZap) snprintf(text, sizeof(text), b.jazyk ? "alarm %d:%02d" : "budík %d:%02d", S.budikH, S.budikM); else strlcpy(text, b.jazyk ? "alarm off" : "budík vypnutý", sizeof(text));
    textNaStred(text, 186, &FreeSans9ptCZ, S.budikZap ? b.barva3 : SEDA);
  }
}

void rucicka(float uhel, int delka, int sirka, uint16_t barva) {
  float u = uhel - PI / 2, cx = cos(u), sy = sin(u);
  int x = 120 + delka * cx, y = 120 + delka * sy;
  int ox = -sy * sirka / 2.0, oy = cx * sirka / 2.0;
  c->fillTriangle(120 + ox, 120 + oy, 120 - ox, 120 - oy, x, y, barva);
  c->fillCircle(x, y, max(1, sirka / 2 - 1), barva);
}

void kresliAnalog(const Obrazovka& b) {
  struct tm t;
  if (!zjistiCas(t)) { cekamNaCas(115); return; }
  for (int i = 0; i < 60; i++) {
    float u = i * PI / 30 - PI / 2;
    if (i % 5 == 0) c->fillCircle(120 + 106 * cos(u), 120 + 106 * sin(u), 4, b.barva);
    else if (b.krouzek) c->fillCircle(120 + 106 * cos(u), 120 + 106 * sin(u), 1, SEDA);
  }
  char text[20];
  if (b.den) textNaStred(DNY[b.jazyk][t.tm_wday], 72, &FreeSans9ptCZ, b.barva2);
  if (b.datum) { datumText(t, b.jazyk, true, text, sizeof(text)); textNaStred(text, 172, &FreeSans9ptCZ, b.barva); }
  rucicka(((t.tm_hour % 12) + t.tm_min / 60.0) * PI / 6, 58, 10, b.barva);
  rucicka((t.tm_min + t.tm_sec / 60.0) * PI / 30, 86, 6, b.barva);
  rucicka(t.tm_sec * PI / 30, 94, 2, b.barva3);
  c->fillCircle(120, 120, 6, b.barva3);
}

// ---------------- teplota ----------------
uint16_t barvaTeploty(float t) { return t < 5 ? 0x5D9F : t < 18 ? 0x07FF : t < 27 ? 0xFFE0 : 0xF800; }

void kresliTeplotu(const Obrazovka& b) {
  chciTeplotu = true;
  textNaStred(b.nadpis, 58, &FreeSansBold12ptCZ, b.barva2);
  if (!mamTeplotu) {
    textNaStred("--", 118, &FreeSansBold24ptCZ, SEDA);
    textNaStred(S.ssid[0] == 0 ? "nastav WiFi" : WiFi.status() == WL_CONNECTED ? "zjišťuji" : "hledám WiFi", 170, &FreeSans9ptCZ, BILA);
    return;
  }
  uint16_t barva = barvaTeploty(teplota);
  char text[16];
  snprintf(text, sizeof(text), "%d C", (int)lround(teplota));
  int16_t x1, y1; uint16_t w, h;
  textNaStred(text, 118, &FreeSansBold24ptCZ, barva);
  c->getTextBounds(text, 0, 0, &x1, &y1, &w, &h);
  int konec = 120 + w / 2;
  c->drawCircle(konec - 40, 105, 5, barva);
  c->drawCircle(konec - 40, 105, 4, barva);
  c->drawRoundRect(50, 160, 140, 16, 8, SEDA);
  int delka = constrain((int)((teplota + 15) / 55 * 132), 8, 132);
  c->fillRoundRect(54, 164, delka, 8, 4, barva);
}

void stahniTeplotu() {
  char adresa[160];
  snprintf(adresa, sizeof(adresa), "http://api.open-meteo.com/v1/forecast?latitude=%.2f&longitude=%.2f&current=temperature_2m", S.sirka, S.delka);
  HTTPClient http; http.setConnectTimeout(3000); http.setTimeout(3000);
  bool ok = false;
  if (http.begin(adresa)) {
    if (http.GET() == 200) {
      String o = http.getString();
      int a = o.indexOf("\"current\":");
      int b = a < 0 ? -1 : o.indexOf("\"temperature_2m\":", a);
      if (b >= 0) { teplota = o.substring(b + 17).toFloat(); mamTeplotu = ok = true; }
    }
    http.end();
  }
  dalsiTeplota = millis() + (ok ? 15UL * 60000UL : 60000UL);
}

// ---------------- bitcoin ----------------
void stahniBtc() {
  int m = btcMena < 0 ? 0 : btcMena;
  char adresa[140];
  snprintf(adresa, sizeof(adresa), "https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=%s&days=1", MENY[m]);
  WiFiClientSecure klient; klient.setInsecure();
  HTTPClient http; http.useHTTP10(true); http.setConnectTimeout(5000); http.setTimeout(8000);
  bool ok = false;
  if (http.begin(klient, adresa)) {
    int kod = http.GET();
    if (kod == 200) {
      JsonDocument filtr; filtr["prices"] = true;
      JsonDocument doc;
      if (!deserializeJson(doc, http.getStream(), DeserializationOption::Filter(filtr))) {
        JsonArray p = doc["prices"];
        int n = p.size();
        if (n >= 2) {
          float prvni = p[0][1], posledni = p[n - 1][1];
          btcCena = posledni; btcZmena = (posledni - prvni) / prvni * 100;
          btcBodu = min(48, n);
          for (int i = 0; i < btcBodu; i++) btcGraf[i] = p[(long)i * (n - 1) / (btcBodu - 1)][1];
          mamBtc = ok = true;
        }
      }
    }
    Serial.printf("BTC: HTTP %d, %s\n", kod, ok ? "ok" : "chyba");
    http.end();
  }
  dalsiBtc = millis() + (ok ? 5UL * 60000UL : 90000UL);
}

void formatCena(float v, int mena, char* ven, size_t max) {
  long cela = lround(v);
  char cisla[16]; snprintf(cisla, sizeof(cisla), "%ld", cela);
  int n = strlen(cisla), j = 0;
  char t[24];
  for (int i = 0; i < n; i++) { if (i && (n - i) % 3 == 0) t[j++] = ' '; t[j++] = cisla[i]; }
  t[j] = 0;
  if (mena == 0) snprintf(ven, max, "$%s", t); else strlcpy(ven, t, max);
}

void kresliBtc(const Obrazovka& b) {
  chciBtc = true;
  textNaStred(b.nadpis, 52, &FreeSansBold12ptCZ, b.barva2);
  if (!mamBtc) {
    textNaStred("--", 112, &FreeSansBold24ptCZ, SEDA);
    textNaStred(S.ssid[0] == 0 ? "nastav WiFi" : WiFi.status() == WL_CONNECTED ? "zjišťuji cenu" : "hledám WiFi", 160, &FreeSans9ptCZ, BILA);
    return;
  }
  char text[28];
  formatCena(btcCena, btcMena, text, sizeof(text));
  int16_t x1, y1; uint16_t w, h;
  c->setFont(&FreeSansBold24ptCZ); c->getTextBounds(text, 0, 0, &x1, &y1, &w, &h);
  bool velke = w <= 200;
  textNaStred(text, velke ? 100 : 98, velke ? &FreeSansBold24ptCZ : &FreeSansBold12ptCZ, b.barva);
  const char* jednotka[] = { "USD", "Kč", "EUR" };
  uint16_t smer = btcZmena >= 0 ? b.nahoru : b.dolu;
  snprintf(text, sizeof(text), "%s  %s%.2f %%", jednotka[btcMena < 0 ? 0 : btcMena], btcZmena >= 0 ? "+" : "", btcZmena);
  textNaStred(text, 138, &FreeSans9ptCZ, smer);
  if (b.graf && btcBodu > 1) {
    float lo = btcGraf[0], hi = btcGraf[0];
    for (int i = 1; i < btcBodu; i++) { lo = min(lo, btcGraf[i]); hi = max(hi, btcGraf[i]); }
    if (hi - lo < 1) hi = lo + 1;
    int x0 = 48, sirka = 144, yh = 156, vys = 38, px = 0, py = 0;
    for (int i = 0; i < btcBodu; i++) {
      int x = x0 + (long)i * sirka / (btcBodu - 1), y = yh + vys - (int)((btcGraf[i] - lo) / (hi - lo) * vys);
      if (i) { c->drawLine(px, py, x, y, smer); c->drawLine(px, py + 1, x, y + 1, smer); }
      px = x; py = y;
    }
    textNaStred("24 h", 208, &FreeSans9ptCZ, SEDA);
  }
}

// ---------------- kalendar ----------------
void kalendarUloha(void*) {
  static Udalost nove[MAX_UDALOSTI];
  static IcalCtecka ctecka;
  for (;;) {
    time_t ted = time(nullptr);
    if (!S.ical[0] || WiFi.status() != WL_CONNECTED || ted < 1700000000 || budikZvoni) { vTaskDelay(pdMS_TO_TICKS(5000)); continue; }
    bool ok = false;
    {
      WiFiClientSecure klient; klient.setInsecure();
      HTTPClient http; http.useHTTP10(true); http.setConnectTimeout(8000); http.setTimeout(10000);
      http.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);
      bool zabezpecene = !strncmp(S.ical, "https", 5);
      WiFiClient obyc;
      bool zacal = zabezpecene ? http.begin(klient, S.ical) : http.begin(obyc, S.ical);
      if (zacal) {
        int kod = http.GET();
        if (kod == 200) {
          ctecka.zacni(ted - 12 * 3600, ted + 8 * 86400, nove, MAX_UDALOSTI);
          WiFiClient* s = http.getStreamPtr();
          static char buf[512];
          unsigned long konec = millis() + 90000;
          while ((http.connected() || s->available()) && millis() < konec) {
            int n = s->available();
            if (n <= 0) { vTaskDelay(pdMS_TO_TICKS(10)); continue; }
            n = s->readBytes(buf, min(n, (int)sizeof(buf)));
            for (int i = 0; i < n; i++) ctecka.znak(buf[i]);
          }
          ctecka.konec();
          xSemaphoreTake(kalZamek, portMAX_DELAY);
          memcpy(kalUd, nove, sizeof(nove)); kalPocet = ctecka.pocet;
          xSemaphoreGive(kalZamek);
          mamKal = ok = true; kalChyba[0] = 0;
        } else snprintf(kalChyba, sizeof(kalChyba), "chyba %d", kod);
        Serial.printf("Kalendar: HTTP %d, udalosti %d, volna pamet %u\n", kod, ok ? ctecka.pocet : 0, ESP.getFreeHeap());
        http.end();
      } else strcpy(kalChyba, "špatná adresa");
    }
    vTaskDelay(pdMS_TO_TICKS(ok ? 15UL * 60000UL : 120000UL));
  }
}

// text, ktery se vejde do sirky; kdyz ne, zkusi mensi pismo a pak zkrati
void textVejit(const char* utf, int y, int sirka, const GFXfont* f1, const GFXfont* f2, uint16_t barva, int x = 120) {
  char text[64]; doLatin2(utf, text, sizeof(text));
  int16_t x1, y1; uint16_t w, h;
  c->setFont(f1); c->getTextBounds(text, 0, 0, &x1, &y1, &w, &h);
  if (w <= sirka) { textNaStred(text, y, f1, barva, x); return; }
  char t[64]; strlcpy(t, text, sizeof(t));
  c->setFont(f2);
  for (int n = strlen(t); n > 1; n--) {
    if (n < (int)strlen(text)) { t[n] = 0; if (n > 3) { t[n - 1] = '.'; t[n - 2] = '.'; } }
    c->getTextBounds(t, 0, 0, &x1, &y1, &w, &h);
    if (w <= sirka) break;
  }
  textNaStred(t, y, f2, barva, x);
}

const char* DNY_KRATCE[] = { "ne", "po", "út", "st", "čt", "pá", "so" };
void kdyUdalost(const Udalost& u, char* ven, size_t max) {
  time_t ted = time(nullptr);
  struct tm a, b; localtime_r(&ted, &a); localtime_r(&u.zac, &b);
  long dnyRozdil = (long)(dnyOdEpochy(b.tm_year + 1900, b.tm_mon + 1, b.tm_mday) - dnyOdEpochy(a.tm_year + 1900, a.tm_mon + 1, a.tm_mday));
  char den[20];
  if (dnyRozdil == 0) strcpy(den, "dnes"); else if (dnyRozdil == 1) strcpy(den, "zítra");
  else if (dnyRozdil < 0) strcpy(den, "od včera");
  else snprintf(den, sizeof(den), "%s %d. %d.", DNY_KRATCE[b.tm_wday], b.tm_mday, b.tm_mon + 1);
  if (u.celyDen) snprintf(ven, max, "%s, celý den", den);
  else snprintf(ven, max, "%s %d:%02d", den, b.tm_hour, b.tm_min);
}

void kresliKalendar(const Obrazovka& b) {
  if (!S.ical[0]) { textNaStred("Kalendář", 95, &FreeSansBold12ptCZ, b.barva2); textNaStred("vložte adresu", 130, &FreeSans9ptCZ, BILA); textNaStred("v Nastavení desky", 152, &FreeSans9ptCZ, BILA); return; }
  if (!mamKal) {
    textNaStred("Kalendář", 95, &FreeSansBold12ptCZ, b.barva2);
    textNaStred(kalChyba[0] ? kalChyba : S.ssid[0] == 0 ? "nastav WiFi" : WiFi.status() == WL_CONNECTED ? "načítám..." : "hledám WiFi", 135, &FreeSans9ptCZ, BILA);
    return;
  }
  Udalost u[MAX_UDALOSTI]; int n;
  xSemaphoreTake(kalZamek, portMAX_DELAY); n = kalPocet; memcpy(u, kalUd, sizeof(u)); xSemaphoreGive(kalZamek);
  time_t ted = time(nullptr);
  char t[48];
  if (b.styl == 0) {
    int i = 0; while (i < n && u[i].kon <= ted) i++;
    textNaStred(b.nadpis[0] ? b.nadpis : "Příští událost", 52, &FreeSans9ptCZ, b.barva2);
    if (i >= n) { textNaStred("Nic v plánu", 118, &FreeSansBold12ptCZ, b.barva); textNaStred("příštích 8 dní", 150, &FreeSans9ptCZ, SEDA); return; }
    const Udalost& e = u[i];
    textVejit(e.nazev, 95, 196, &FreeSansBold12ptCZ, &FreeSans9ptCZ, b.barva);
    kdyUdalost(e, t, sizeof(t));
    textNaStred(t, 132, &FreeSans9ptCZ, b.barva);
    long s = (long)(e.zac - ted);
    if (s <= 0) { long z = (long)(e.kon - ted) / 60; if (e.celyDen) strcpy(t, "dnes"); else if (z < 60) snprintf(t, sizeof(t), "ještě %ld min", z); else snprintf(t, sizeof(t), "ještě %ld h %ld min", z / 60, z % 60); textNaStred("právě teď", 168, &FreeSansBold12ptCZ, b.barva3); textNaStred(t, 196, &FreeSans9ptCZ, SEDA); }
    else {
      long m = (s + 59) / 60;
      if (m < 60) snprintf(t, sizeof(t), "za %ld min", m);
      else if (m < 24 * 60) snprintf(t, sizeof(t), "za %ld h %ld min", m / 60, m % 60);
      else { long d = m / (24 * 60); snprintf(t, sizeof(t), "za %ld %s", d, d < 5 ? "dny" : "dní"); }
      textNaStred(t, 172, &FreeSansBold12ptCZ, b.barva3);
    }
  } else {
    struct tm a; localtime_r(&ted, &a);
    struct tm p = a; p.tm_hour = 0; p.tm_min = 0; p.tm_sec = 0; p.tm_isdst = -1; time_t pulnoc = mktime(&p);
    p.tm_mday += 1; p.tm_isdst = -1; time_t zitra = mktime(&p);
    textNaStred(b.nadpis[0] ? b.nadpis : "Dnes", 48, &FreeSansBold12ptCZ, b.barva2);
    const int Y[] = { 86, 116, 146, 176 };
    int r = 0, zbyva = 0;
    for (int i = 0; i < n; i++) {
      if (u[i].zac >= zitra || u[i].kon <= pulnoc || u[i].kon <= ted) continue;
      if (r >= 4) { zbyva++; continue; }
      struct tm z; localtime_r(&u[i].zac, &z);
      char cas[12];
      if (u[i].celyDen) strcpy(cas, "den"); else if (u[i].zac < pulnoc) strcpy(cas, "..."); else snprintf(cas, sizeof(cas), "%d:%02d", z.tm_hour, z.tm_min);
      int y = Y[r], pul = (int)sqrt(118.0 * 118 - (y - 120) * (y - 120)) - 14;
      textVejit(cas, y, 60, &FreeSansBold12ptCZ, &FreeSans9ptCZ, b.barva3, 120 - pul + 30);
      textVejit(u[i].nazev, y, 2 * pul - 70, &FreeSans9ptCZ, &FreeSans9ptCZ, b.barva, 120 + 35);
      r++;
    }
    if (r == 4 && zbyva) {
      // posledni radek nahradime souhrnem
    }
    if (zbyva) { snprintf(t, sizeof(t), "+ %d další", zbyva); textNaStred(t, 204, &FreeSans9ptCZ, SEDA); }
    if (r == 0) {
      textNaStred("Dnes nic", 108, &FreeSansBold12ptCZ, b.barva);
      int i = 0; while (i < n && u[i].zac < zitra) i++;
      if (i < n) { char k[32]; kdyUdalost(u[i], k, sizeof(k)); snprintf(t, sizeof(t), "pak: %s", k); textNaStred(t, 145, &FreeSans9ptCZ, SEDA); textVejit(u[i].nazev, 170, 180, &FreeSans9ptCZ, &FreeSans9ptCZ, b.barva); }
    }
  }
}

// ---------------- text ----------------
void dosad(const char* vzor, char* ven, size_t max, uint8_t jazyk) {
  struct tm t; bool cas = zjistiCas(t);
  size_t n = 0;
  for (const char* p = vzor; *p && n < max - 1; ) {
    char tmp[32] = ""; int skok = 0;
    if (!strncmp(p, "{cas}", 5)) { skok = 5; if (cas) snprintf(tmp, sizeof(tmp), "%d:%02d", t.tm_hour, t.tm_min); else strcpy(tmp, "--:--"); }
    else if (!strncmp(p, "{datum}", 7)) { skok = 7; if (cas) datumText(t, jazyk, false, tmp, sizeof(tmp)); }
    else if (!strncmp(p, "{mesic}", 7)) { skok = 7; if (cas) strcpy(tmp, MESICE[jazyk][t.tm_mon]); }
    else if (!strncmp(p, "{den}", 5)) { skok = 5; if (cas) strcpy(tmp, DNY[jazyk][t.tm_wday]); }
    else if (!strncmp(p, "{btc}", 5)) { skok = 5; chciBtc = true; if (mamBtc) formatCena(btcCena, btcMena < 0 ? 0 : btcMena, tmp, sizeof(tmp)); else strcpy(tmp, "--"); }
    else if (!strncmp(p, "{teplota}", 9)) { skok = 9; chciTeplotu = true; if (mamTeplotu) snprintf(tmp, sizeof(tmp), "%d °C", (int)lround(teplota)); else strcpy(tmp, "--"); }
    if (skok) { for (char* q = tmp; *q && n < max - 1; q++) ven[n++] = *q; p += skok; }
    else ven[n++] = *p++;
  }
  ven[n] = 0;
}

const int VYSKA[] = { 0, 22, 30, 52 };

void kresliText(const Obrazovka& b, unsigned long ted) {
  if (b.blikat && (ted / 600) % 2) return;
  int celkem = 0;
  for (int i = 0; i < b.pocetRadku; i++) celkem += VYSKA[b.radky[i].vel] + (i ? 10 : 0);
  int y = 120 - celkem / 2;
  for (int i = 0; i < b.pocetRadku; i++) {
    const Radek& r = b.radky[i];
    if (i) y += 10;
    char text[96]; dosad(r.text, text, sizeof(text), b.jazyk);
    textNaStred(text, y + VYSKA[r.vel] / 2, pismo(r.vel), r.barva);
    y += VYSKA[r.vel];
  }
}

// ---------------- animace ----------------
void kresliAnimaci(const Obrazovka& b, unsigned long ted) {
  if (!b.pocetSnimku || !datOddil || !mamObsah) { textNaStred("prázdná animace", 120, &FreeSans9ptCZ, SEDA); return; }
  if (snimek >= b.pocetSnimku) snimek = 0;
  const Snimek& s = snimky[b.prvniSnimek + snimek];
  if (s.o + s.n <= binarniDelka) {          // RLE: [pocet u16][barva u16] ..., cteno po kouscich z flash
    static uint8_t d[2048];
    uint16_t* buf = c->getBuffer();
    uint32_t hotovo = 0, px = 0;
    while (hotovo < s.n && px < 240 * 240) {
      uint32_t kus = min((uint32_t)sizeof(d), s.n - hotovo);
      if (esp_partition_read(datOddil, binarniStart + s.o + hotovo, d, kus) != ESP_OK) break;
      for (uint32_t i = 0; i + 4 <= kus && px < 240 * 240; i += 4) {
        uint16_t n = d[i] | (d[i + 1] << 8), col = d[i + 2] | (d[i + 3] << 8);
        while (n-- && px < 240 * 240) buf[px++] = col;
      }
      hotovo += kus;
    }
  }
  if (ted >= dalsiSnimek) { snimek = (snimek + 1) % b.pocetSnimku; dalsiSnimek = ted + s.ms; }
}

// ---------------- budik ----------------
void vypniZvoneni() { budikZvoni = false; if (S.bzucak >= 0) noTone(S.bzucak); }

void zkontrolujBudik(unsigned long ted) {
  struct tm t;
  if (!budikZvoni && S.budikZap && zjistiCas(t) && t.tm_hour == S.budikH && t.tm_min == S.budikM && t.tm_yday != denBudiku) {
    denBudiku = t.tm_yday; budikZvoni = true; zacatekZvoneni = ted;
  }
  if (budikZvoni && ted - zacatekZvoneni > 120000) vypniZvoneni();
}

void kresliBudik(unsigned long ted) {
  static bool piskal = false;
  bool blik = (ted / 400) % 2 == 0;
  if (blik != piskal && S.bzucak >= 0) { if (blik) tone(S.bzucak, 2000); else noTone(S.bzucak); }
  piskal = blik;
  c->fillScreen(blik ? 0xF800 : CERNA);
  Obrazovka b; memset(&b, 0, sizeof(b));
  b.w = 62; b.h = 86; b.kulatost = 1; b.zornice = 1; b.zorniceR = 16; b.odlesk = true; b.pozadi = blik ? 0xF800 : CERNA;
  pohledX = pohledY = 0;
  int tres = blik ? 4 : -4;
  nakresliOko(b, 76 + tres, 100, 1, PREKVAPENA, true, BILA);
  nakresliOko(b, 164 + tres, 100, 1, PREKVAPENA, false, BILA);
  textNaStred("Vstávej!", 185, &FreeSansBold12ptCZ, BILA);
}

// ---------------- tlacitko ----------------
void prepni(int kam) { aktualni = (kam + pocetObr) % pocetObr; snimek = 0; dalsiSnimek = 0; dalsiPrepnuti = millis() + S.autoSek * 1000UL; }

void ctiTlacitko(unsigned long ted) {
  if (S.tlacitko < 0) return;
  static bool drzim = false, dlouhy = false; static unsigned long od = 0;
  bool stisk = digitalRead(S.tlacitko) == LOW;
  if (stisk && !drzim) { drzim = true; dlouhy = false; od = ted; }
  if (stisk && drzim && !dlouhy && ted - od > 1000) {
    dlouhy = true;
    if (budikZvoni) vypniZvoneni();
    else { S.budikZap = !S.budikZap; zprava = S.budikZap ? "Budík ZAP" : "Budík VYP"; zpravaDo = ted + 1500; }
  }
  if (!stisk && drzim) {
    drzim = false;
    if (!dlouhy && ted - od > 30) { if (budikZvoni) vypniZvoneni(); else prepni(aktualni + 1); }
  }
}

// ---------------- WiFi ----------------
void obsluzWifi(unsigned long ted) {
  if (!S.ssid[0]) return;
  if (WiFi.status() != WL_CONNECTED) {
    if (ted > dalsiWifi) { WiFi.reconnect(); dalsiWifi = ted + 30000; }
    return;
  }
  if (!casSpusten) {
    configTzTime(S.tz, "pool.ntp.org", "time.google.com");
    casSpusten = true;
    Serial.print("WiFi OK, IP: "); Serial.println(WiFi.localIP());
  }
  if (chciTeplotu && ted > dalsiTeplota && !budikZvoni) stahniTeplotu();
  else if (chciBtc && ted > dalsiBtc && !budikZvoni) stahniBtc();
}

// ---------------- Bluetooth ----------------
#define BLE_SLUZBA "7b1e0001-5e5a-4d8b-9c3a-2f6d0e5a7a01"
#define BLE_PRIKAZ "7b1e0002-5e5a-4d8b-9c3a-2f6d0e5a7a01"
#define BLE_DATA   "7b1e0003-5e5a-4d8b-9c3a-2f6d0e5a7a01"
#define BLE_INFO   "7b1e0004-5e5a-4d8b-9c3a-2f6d0e5a7a01"

enum { B_NIC, B_MAZU, B_PRIJIMAM, B_KONTROLA };
NimBLECharacteristic* blePrikaz = nullptr;
volatile bool bleKlient = false, bleOvereno = false;
volatile int bleStav = B_NIC, blePozadavek = 0;   // 1 = zacit, 2 = potvrdit
volatile uint32_t bleVelikost = 0, blePrijato = 0, bleCrc = 0;
uint16_t bleKod = 0;
char bleJmeno[16];

uint32_t crc32Pridej(uint32_t crc, const uint8_t* d, size_t n) {
  crc = ~crc;
  while (n--) { crc ^= *d++; for (int k = 0; k < 8; k++) crc = (crc >> 1) ^ (0xEDB88320 & (0 - (crc & 1))); }
  return ~crc;
}
void bleOdpoved(uint8_t kod, uint32_t hodnota = 0) {
  if (!blePrikaz) return;
  uint8_t o[5] = { kod, (uint8_t)hodnota, (uint8_t)(hodnota >> 8), (uint8_t)(hodnota >> 16), (uint8_t)(hodnota >> 24) };
  blePrikaz->setValue(o, 5); blePrikaz->notify();
}
uint32_t le32(const uint8_t* p) { return p[0] | (p[1] << 8) | (p[2] << 16) | ((uint32_t)p[3] << 24); }

class BleServer : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer* s, NimBLEConnInfo& i) override { bleKlient = true; bleOvereno = false; bleKod = 1000 + esp_random() % 9000; }
  void onDisconnect(NimBLEServer* s, NimBLEConnInfo& i, int r) override {
    bleKlient = false; bleOvereno = false;
    if (bleStav != B_NIC) ESP.restart();   // prenos se prerusil, zacneme znovu s tim, co v pameti je
    NimBLEDevice::startAdvertising();
  }
} bleServerCb;

class BlePrikazCb : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* ch, NimBLEConnInfo& i) override {
    NimBLEAttValue v = ch->getValue(); const uint8_t* d = v.data(); size_t n = v.size();
    if (n >= 7 && d[0] == 1) {                        // zacit: [1][kod u16][velikost u32]
      uint16_t kod = d[1] | (d[2] << 8); uint32_t vel = le32(d + 3);
      if (kod != bleKod) { bleOdpoved(0xE1); return; }
      if (!datOddil || vel < 12 || vel > datOddil->size) { bleOdpoved(0xE2, datOddil ? datOddil->size : 0); return; }
      bleOvereno = true; bleVelikost = vel; blePrijato = 0; blePozadavek = 1;
    } else if (n >= 5 && d[0] == 2 && bleOvereno) {   // potvrdit: [2][crc32]
      bleCrc = le32(d + 1); blePozadavek = 2;
    } else if (n >= 1 && d[0] == 3) {                 // zrusit
      if (bleStav != B_NIC) ESP.restart();
    }
  }
} blePrikazCb;

class BleDataCb : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* ch, NimBLEConnInfo& i) override {
    if (bleStav != B_PRIJIMAM || !bleOvereno) return;
    NimBLEAttValue v = ch->getValue(); const uint8_t* d = v.data(); size_t n = v.size();
    if (n < 5) return;
    uint32_t off = le32(d);
    if (off + n - 4 > bleVelikost) { bleOdpoved(0xE4); return; }
    if (esp_partition_write(datOddil, off, d + 4, n - 4) != ESP_OK) { bleOdpoved(0xE5); return; }
    blePrijato += n - 4;
  }
} bleDataCb;

void bleStart() {
  uint8_t mac[6]; esp_read_mac(mac, ESP_MAC_BT);
  snprintf(bleJmeno, sizeof(bleJmeno), "ESPark-%02X%02X", mac[4], mac[5]);
  NimBLEDevice::init(bleJmeno);
  NimBLEDevice::setMTU(517);
  NimBLEServer* srv = NimBLEDevice::createServer();
  srv->setCallbacks(&bleServerCb);
  NimBLEService* sl = srv->createService(BLE_SLUZBA);
  blePrikaz = sl->createCharacteristic(BLE_PRIKAZ, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::NOTIFY);
  blePrikaz->setCallbacks(&blePrikazCb);
  NimBLECharacteristic* data = sl->createCharacteristic(BLE_DATA, NIMBLE_PROPERTY::WRITE, 512);
  data->setCallbacks(&bleDataCb);
  NimBLECharacteristic* info = sl->createCharacteristic(BLE_INFO, NIMBLE_PROPERTY::READ);
  char t[96]; snprintf(t, sizeof(t), "{\"fw\":\"%s\",\"max\":%lu,\"name\":\"%s\"}", FW_VERSION, (unsigned long)(datOddil ? datOddil->size : 0), bleJmeno);
  info->setValue(t);
  sl->start();
  NimBLEAdvertising* adv = NimBLEDevice::getAdvertising();
  adv->addServiceUUID(BLE_SLUZBA);
  adv->enableScanResponse(true);
  adv->setName(bleJmeno);
  adv->start();
  Serial.printf("Bluetooth: %s\n", bleJmeno);
}

// obsluha v hlavni smycce; vraci true, kdyz se kresli obrazovka Bluetooth
bool bleObsluha() {
  if (blePozadavek == 1) {
    blePozadavek = 0; bleStav = B_MAZU;
    c->fillScreen(CERNA); textNaStred("Bluetooth", 90, &FreeSansBold12ptCZ, 0x07FF); textNaStred("připravuji paměť", 130, &FreeSans9ptCZ, BILA);
    tft->drawRGBBitmap(0, 0, c->getBuffer(), 240, 240);
    uint32_t vel = (bleVelikost + 4095) & ~4095UL;
    if (esp_partition_erase_range(datOddil, 0, min(vel, (uint32_t)datOddil->size)) == ESP_OK) { bleStav = B_PRIJIMAM; bleOdpoved(0x10); }
    else { bleStav = B_NIC; bleOdpoved(0xE3); }
  }
  if (blePozadavek == 2) {
    blePozadavek = 0; bleStav = B_KONTROLA;
    static uint8_t buf[1024]; uint32_t crc = 0;
    for (uint32_t o = 0; o < bleVelikost; o += sizeof(buf)) {
      uint32_t k = min((uint32_t)sizeof(buf), bleVelikost - o);
      esp_partition_read(datOddil, o, buf, k); crc = crc32Pridej(crc, buf, k);
    }
    if (crc == bleCrc) {
      bleOdpoved(0x11);
      c->fillScreen(CERNA); textNaStred("Hotovo", 105, &FreeSansBold12ptCZ, 0x2F2D); textNaStred("restartuji", 140, &FreeSans9ptCZ, BILA);
      tft->drawRGBBitmap(0, 0, c->getBuffer(), 240, 240);
      delay(800); ESP.restart();
    } else { bleOdpoved(0xE6, crc); bleStav = B_PRIJIMAM; }
  }
  if (bleStav == B_PRIJIMAM || bleStav == B_KONTROLA) {
    c->fillScreen(CERNA);
    textNaStred("Bluetooth", 80, &FreeSansBold12ptCZ, 0x07FF);
    int pct = bleVelikost ? (int)((uint64_t)blePrijato * 100 / bleVelikost) : 0;
    char t[24]; snprintf(t, sizeof(t), "%d %%", min(pct, 100));
    textNaStred(t, 122, &FreeSansBold24ptCZ, BILA);
    c->drawRoundRect(50, 160, 140, 16, 8, SEDA);
    c->fillRoundRect(54, 164, max(8, min(132, pct * 132 / 100)), 8, 4, 0x07FF);
    return true;
  }
  if (bleKlient && !bleOvereno) {
    c->fillScreen(CERNA);
    textNaStred("Bluetooth", 70, &FreeSansBold12ptCZ, 0x07FF);
    textNaStred("kód pro aplikaci", 100, &FreeSans9ptCZ, BILA);
    char t[8]; snprintf(t, sizeof(t), "%u", bleKod);
    textNaStred(t, 145, &FreeSansBold24ptCZ, 0xFFE0);
    return true;
  }
  return false;
}

// ---------------- start ----------------
void setup() {
  Serial.begin(115200);
  nactiObsah();
  Serial.printf("OKA firmware %s, obsah %s, obrazovek %d, snimku %d\n", FW_VERSION, mamObsah ? "nahran" : "vychozi", pocetObr, pocetSnimku);

  if (S.tlacitko >= 0) pinMode(S.tlacitko, INPUT_PULLUP);
  if (S.bzucak >= 0) pinMode(S.bzucak, OUTPUT);
  if (S.bl >= 0) { pinMode(S.bl, OUTPUT); digitalWrite(S.bl, HIGH); }

  SPI.begin(S.sck, -1, S.mosi, -1);
  tft = new Adafruit_GC9A01A(&SPI, S.dc, S.cs, S.rst);
  tft->begin(S.spiHz);
  tft->setRotation(S.rotace & 3);
  tft->fillScreen(CERNA);

  c = new GFXcanvas16(240, 240);
  if (!c->getBuffer()) {
    tft->setTextColor(0xF800); tft->setTextSize(2); tft->setCursor(50, 110); tft->print("Malo pameti");
    while (true) delay(1000);
  }
  c->setTextWrap(false);

  if (S.ssid[0]) {
    WiFi.mode(WIFI_STA);
    WiFi.begin(S.ssid, S.heslo);
    WiFi.setTxPower(WIFI_POWER_8_5dBm);
  }
  dalsiPrepnuti = millis() + S.autoSek * 1000UL;
  bleStart();
  kalZamek = xSemaphoreCreateMutex();
  if (chciKal && S.ical[0]) xTaskCreate(kalendarUloha, "kalendar", 12288, nullptr, 1, nullptr);
  Serial.printf("Volna pamet: %u B\n", ESP.getFreeHeap());
}

void loop() {
  unsigned long ted = millis();
  ctiTlacitko(ted);
  obsluzWifi(ted);
  zkontrolujBudik(ted);
  if (S.autoSek > 0 && pocetObr > 1 && ted > dalsiPrepnuti && !budikZvoni) prepni(aktualni + 1);

  const Obrazovka& b = obr[aktualni];
  c->fillScreen(b.pozadi);
  if (bleObsluha())          { }
  else if (budikZvoni)       kresliBudik(ted);
  else if (ted < zpravaDo)   textNaStred(zprava, 120, &FreeSansBold12ptCZ, 0xFFE0);
  else switch (b.typ) {
    case T_OCI:     kresliOci(b, ted); break;
    case T_HODINY:  kresliHodiny(b); break;
    case T_ANALOG:  kresliAnalog(b); break;
    case T_TEPLOTA: kresliTeplotu(b); break;
    case T_TEXT:    kresliText(b, ted); break;
    case T_ANIM:    kresliAnimaci(b, ted); break;
    case T_BTC:     kresliBtc(b); break;
    case T_KAL:     kresliKalendar(b); break;
  }
  tft->drawRGBBitmap(0, 0, c->getBuffer(), 240, 240);
  delay(5);
}
