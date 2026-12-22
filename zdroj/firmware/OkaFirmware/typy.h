#pragma once
#include <Arduino.h>
#define MAX_LINES 4
enum Typ { T_OCI, T_HODINY, T_ANALOG, T_TEPLOTA, T_TEXT, T_ANIM, T_BTC, T_KAL };
enum Nalada { NORMALNI, VESELA, OSPALA, NASTVANA, PREKVAPENA, SPICI };

struct Radek { char text[64]; uint8_t vel; uint16_t barva; };
struct Snimek { uint32_t o, n; uint16_t ms; };

struct Obrazovka {
  uint8_t typ;
  uint16_t pozadi, barva, barva2, barva3;
  // oci
  int w, h, mezera, y; float kulatost; uint8_t zornice; int zorniceR; bool odlesk, pohled, mrkani, spi;
  uint8_t nalady;   // bitova maska VESELA..PREKVAPENA
  int naladaSek;
  // hodiny
  bool krouzek, datum, den, budik;
  uint8_t jazyk;    // 0 = cestina, 1 = anglictina
  // text
  Radek radky[MAX_LINES]; uint8_t pocetRadku; bool blikat;
  char nadpis[32];
  // kalendar: 0 = pristi udalost, 1 = dnesni seznam
  uint8_t styl;
  // bitcoin
  uint16_t nahoru, dolu; uint8_t mena; bool graf;
  // animace
  uint16_t prvniSnimek, pocetSnimku;
};

