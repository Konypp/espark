// Jednoduche cteni kalendare ve formatu iCal (.ics) po znacich, bez nacteni celeho souboru do pameti.
// Umi jednorazove udalosti, celodenni udalosti a bezna opakovani (RRULE: DAILY, WEEKLY s BYDAY, MONTHLY, YEARLY,
// INTERVAL, COUNT, UNTIL) a EXDATE. Casy s TZID bere jako mistni cas desky.
#pragma once
#include <Arduino.h>
#include <time.h>

#define MAX_UDALOSTI 16
struct Udalost { time_t zac, kon; bool celyDen; char nazev[44]; };

// UTF-8 -> ASCII (displej nema hacky a carky); U+00C0..U+017F
static const char ASCII_LATIN[] =
  "AAAAAAACEEEEIIIIDNOOOOOxOUUUUYPsaaaaaaaceeeeiiiidnooooo/ouuuuypyAaAaAaCcCcCcCcDdDdEeEeEeEeEeGgGgGgGgHhHhIiIiIiIiIiJjJjKkkLlLlLlLlLlNnNnNnnNnOoOoOoOoRrRrRrSsSsSsSsTtTtTtUuUuUuUuUuUuWwYyYZzZzZzs";

static inline int64_t dnyOdEpochy(int y, unsigned m, unsigned d) {
  y -= m <= 2;
  const int era = (y >= 0 ? y : y - 399) / 400;
  const unsigned yoe = (unsigned)(y - era * 400);
  const unsigned doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
  const unsigned doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
  return (int64_t)era * 146097 + (int64_t)doe - 719468;
}

class IcalCtecka {
 public:
  void zacni(time_t od, time_t doo, Udalost* ven, int max) {
    _od = od; _do = doo; _ven = ven; _max = max; pocet = 0; _len = 0; _konecRadku = false; _vUdalosti = false;
  }
  void znak(char c) {
    if (c == '\r') return;
    if (_konecRadku) {
      _konecRadku = false;
      if (c == ' ' || c == '\t') return;        // pokracovani predchoziho radku
      radek(); _len = 0;
    }
    if (c == '\n') { _konecRadku = true; return; }
    if (_len < (int)sizeof(_r) - 1) _r[_len++] = c;
  }
  void konec() { if (_len) radek(); _len = 0; }
  int pocet = 0;

 private:
  time_t _od, _do; Udalost* _ven; int _max;
  char _r[320]; int _len; bool _konecRadku, _vUdalosti;
  // aktualni udalost
  time_t _zac, _kon; bool _celyDen, _maKon, _zrusena; long _trvani; char _nazev[44];
  char _freq; int _interval, _count; time_t _until; uint8_t _byday;
  time_t _ex[8]; int _exN;

  static int cislo(const char* p, int n) { int v = 0; for (int i = 0; i < n; i++) { if (p[i] < '0' || p[i] > '9') return -1; v = v * 10 + p[i] - '0'; } return v; }

  // "20261222T090000Z", "20261222T090000", "20261222"
  static time_t cas(const char* v, bool* celyDen) {
    int y = cislo(v, 4), m = cislo(v + 4, 2), d = cislo(v + 6, 2);
    if (y < 1900 || m < 1 || d < 1) return 0;
    bool den = v[8] != 'T';
    if (celyDen) *celyDen = den;
    int H = 0, M = 0, S = 0;
    if (!den) { H = cislo(v + 9, 2); M = cislo(v + 11, 2); S = cislo(v + 13, 2); if (H < 0 || M < 0) return 0; if (S < 0) S = 0; }
    if (!den && v[15] == 'Z') return (time_t)(dnyOdEpochy(y, m, d) * 86400 + H * 3600 + M * 60 + S);
    struct tm t = {}; t.tm_year = y - 1900; t.tm_mon = m - 1; t.tm_mday = d; t.tm_hour = H; t.tm_min = M; t.tm_sec = S; t.tm_isdst = -1;
    return mktime(&t);
  }
  static long trvani(const char* v) {   // P1D, PT1H30M, P1W
    long s = 0, n = 0; bool zap = false;
    for (const char* p = v; *p; p++) {
      if (*p == '-') zap = true;
      else if (*p >= '0' && *p <= '9') n = n * 10 + *p - '0';
      else { if (*p == 'W') s += n * 604800; if (*p == 'D') s += n * 86400; if (*p == 'H') s += n * 3600; if (*p == 'M') s += n * 60; if (*p == 'S') s += n; n = 0; }
    }
    return zap ? -s : s;
  }
  static void doAscii(const char* v, char* ven, size_t max) {
    size_t j = 0;
    for (const uint8_t* p = (const uint8_t*)v; *p && j < max - 1; ) {
      if (*p == '\\' && p[1]) { char c = p[1]; ven[j++] = (c == 'n' || c == 'N') ? ' ' : c; p += 2; continue; }
      if (*p < 0x80) { ven[j++] = *p++; continue; }
      uint32_t cp = 0; int n = 0;
      if ((*p & 0xE0) == 0xC0) { cp = *p & 0x1F; n = 1; } else if ((*p & 0xF0) == 0xE0) { cp = *p & 0x0F; n = 2; } else if ((*p & 0xF8) == 0xF0) { cp = *p & 0x07; n = 3; }
      p++;
      for (int k = 0; k < n && (*p & 0xC0) == 0x80; k++) cp = (cp << 6) | (*p++ & 0x3F);
      if (cp >= 0xC0 && cp < 0x180) ven[j++] = ASCII_LATIN[cp - 0xC0];
      else if (cp == 0x2013 || cp == 0x2014) ven[j++] = '-';
      else if (cp == 0x201E || cp == 0x201C || cp == 0x201D) ven[j++] = '"';
      else if (cp < 0x2000) ven[j++] = '?';     // emoji a jine znaky vynechame
    }
    ven[j] = 0;
  }
  void pridej(time_t z, time_t k) {
    if (k <= _od || z >= _do) return;
    for (int i = 0; i < _exN; i++) if (_ex[i] == z) return;
    if (pocet == _max && z >= _ven[_max - 1].zac) return;
    int i = pocet < _max ? pocet++ : _max - 1;
    while (i > 0 && _ven[i - 1].zac > z) { _ven[i] = _ven[i - 1]; i--; }
    _ven[i].zac = z; _ven[i].kon = k; _ven[i].celyDen = _celyDen; strncpy(_ven[i].nazev, _nazev, sizeof(_ven[i].nazev) - 1); _ven[i].nazev[sizeof(_ven[i].nazev) - 1] = 0;
  }
  static time_t posunDny(time_t t, long dny) { struct tm m; localtime_r(&t, &m); m.tm_mday += dny; m.tm_isdst = -1; return mktime(&m); }
  static time_t posunMesice(time_t t, long mes) { struct tm m; localtime_r(&t, &m); m.tm_mon += mes; m.tm_isdst = -1; return mktime(&m); }

  void hotovaUdalost() {
    if (_zrusena || !_zac) return;
    long delka = _maKon ? (long)(_kon - _zac) : _trvani ? _trvani : (_celyDen ? 86400 : 0);
    if (!_freq) { pridej(_zac, _zac + delka); return; }
    int interval = _interval > 0 ? _interval : 1;
    int n = 0;                     // poradi vyskytu (pro COUNT)
    for (int krok = 0; krok < 6000; krok++) {
      time_t zakl;
      if (_freq == 'D') zakl = posunDny(_zac, (long)krok * interval);
      else if (_freq == 'W') zakl = posunDny(_zac, (long)krok * 7 * interval);
      else if (_freq == 'M') zakl = posunMesice(_zac, (long)krok * interval);
      else zakl = posunMesice(_zac, (long)krok * 12 * interval);
      if (zakl - 7 * 86400 >= _do || (_until && zakl - 7 * 86400 > _until)) break;
      if (_freq == 'W' && _byday) {
        struct tm m; localtime_r(&zakl, &m);
        time_t pondeli = posunDny(zakl, -((m.tm_wday + 6) % 7));
        for (int d = 0; d < 7; d++) {
          if (!(_byday & (1 << ((d + 1) % 7)))) continue;    // bit 0 = nedele
          time_t z = posunDny(pondeli, d);
          if (z < _zac) continue;
          if (_until && z > _until) break;
          if (_count && n >= _count) return;
          n++; pridej(z, z + delka);
        }
      } else {
        if (_until && zakl > _until) break;
        if (_count && n >= _count) return;
        n++; pridej(zakl, zakl + delka);
      }
      // rychly skok dopredu u dlouhych opakovani bez COUNT
      if (!_count && krok == 0 && (_freq == 'D' || _freq == 'W')) {
        long perioda = (_freq == 'D' ? 1 : 7) * interval;
        long dnu = (long)((_od - _zac) / 86400) - 10;
        if (dnu > perioda) krok = dnu / perioda - 1;
      }
    }
  }

  void radek() {
    _r[_len] = 0;
    char* dv = strchr(_r, ':');
    if (!dv) return;
    *dv = 0; const char* hodnota = dv + 1;
    char* strednik = strchr(_r, ';');
    const char* param = "";
    if (strednik) { *strednik = 0; param = strednik + 1; }
    const char* nazev = _r;
    if (!strcmp(nazev, "BEGIN") && !strcmp(hodnota, "VEVENT")) {
      _vUdalosti = true; _zac = _kon = 0; _celyDen = _maKon = _zrusena = false; _trvani = 0; strcpy(_nazev, "(bez nazvu)");
      _freq = 0; _interval = 1; _count = 0; _until = 0; _byday = 0; _exN = 0;
      return;
    }
    if (!_vUdalosti) return;
    if (!strcmp(nazev, "END") && !strcmp(hodnota, "VEVENT")) { _vUdalosti = false; hotovaUdalost(); return; }
    if (!strcmp(nazev, "DTSTART")) { _zac = cas(hodnota, &_celyDen); if (strstr(param, "VALUE=DATE") && !strstr(param, "DATE-TIME")) _celyDen = true; }
    else if (!strcmp(nazev, "DTEND")) { _kon = cas(hodnota, nullptr); _maKon = _kon != 0; }
    else if (!strcmp(nazev, "DURATION")) _trvani = trvani(hodnota);
    else if (!strcmp(nazev, "SUMMARY")) doAscii(hodnota, _nazev, sizeof(_nazev));
    else if (!strcmp(nazev, "STATUS")) _zrusena = !strcmp(hodnota, "CANCELLED");
    else if (!strcmp(nazev, "EXDATE")) {
      const char* p = hodnota;
      while (*p && _exN < 8) { _ex[_exN++] = cas(p, nullptr); const char* c = strchr(p, ','); if (!c) break; p = c + 1; }
    } else if (!strcmp(nazev, "RRULE")) {
      char kopie[200]; strncpy(kopie, hodnota, sizeof(kopie) - 1); kopie[sizeof(kopie) - 1] = 0;
      for (char* cast = strtok(kopie, ";"); cast; cast = strtok(nullptr, ";")) {
        char* rov = strchr(cast, '='); if (!rov) continue; *rov = 0; const char* v = rov + 1;
        if (!strcmp(cast, "FREQ")) _freq = !strcmp(v, "DAILY") ? 'D' : !strcmp(v, "WEEKLY") ? 'W' : !strcmp(v, "MONTHLY") ? 'M' : !strcmp(v, "YEARLY") ? 'Y' : 0;
        else if (!strcmp(cast, "INTERVAL")) _interval = atoi(v);
        else if (!strcmp(cast, "COUNT")) _count = atoi(v);
        else if (!strcmp(cast, "UNTIL")) _until = cas(v, nullptr);
        else if (!strcmp(cast, "BYDAY")) {
          const char* dny[] = { "SU", "MO", "TU", "WE", "TH", "FR", "SA" };
          for (int i = 0; i < 7; i++) if (strstr(v, dny[i])) _byday |= 1 << i;
        }
      }
      if (_freq == 'M' || _freq == 'Y') _byday = 0;   // BYDAY u mesicnich neumime, bereme stejny den
    }
  }
};
