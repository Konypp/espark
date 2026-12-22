#!/usr/bin/env python3
"""Port Adafruit fontconvert: GFXfont s kodovanim ISO-8859-2 (cestina).
python3 fontcz.py <font.ttf> <velikost pt> <jmeno> > jmeno.h"""
import sys, freetype
ttf, size, name = sys.argv[1], int(sys.argv[2]), sys.argv[3]
FIRST, LAST, DPI = 0x20, 0xFE, 141
face = freetype.Face(ttf)
face.set_char_size(size << 6, 0, DPI, 0)
bits, glyphs, acc, nbit = bytearray(), [], 0, 0
def put(b):
    global acc, nbit
    acc = (acc << 1) | b; nbit += 1
    if nbit == 8: bits.append(acc); acc = 0; nbit = 0
for code in range(FIRST, LAST + 1):
    off = len(bits)
    ch = bytes([code]).decode('iso8859_2', errors='replace') if code >= 0xA0 else (chr(code) if code < 0x7F else None)
    if ch is None or ch == '\ufffd':
        glyphs.append((off, 0, 0, 0, 0, 0)); continue
    face.load_char(ch, freetype.FT_LOAD_TARGET_MONO | freetype.FT_LOAD_RENDER)
    g = face.glyph; bm = g.bitmap
    if face.get_char_index(ch) == 0: glyphs.append((off, 0, 0, 0, 0, 0)); continue
    if code == 0x20: glyphs.append((off, 0, 0, g.advance.x >> 6, 0, 1)); continue
    for y in range(bm.rows):
        for x in range(bm.width):
            put((bm.buffer[y * bm.pitch + x // 8] >> (7 - x % 8)) & 1)
    while nbit: put(0)
    glyphs.append((off, bm.width, bm.rows, g.advance.x >> 6, g.bitmap_left, 1 - g.bitmap_top))
print(f"// {name}: {ttf.split('/')[-1]} {size}pt, znaky 0x20-0xFE v kodovani ISO-8859-2 (vytvoril zdroj/build/fontcz.py)")
print("#pragma once\n#include <Adafruit_GFX.h>")
print(f"const uint8_t {name}Bitmaps[] PROGMEM = {{")
for i in range(0, len(bits), 16): print("  " + ", ".join(f"0x{b:02X}" for b in bits[i:i+16]) + ",")
print("};")
print(f"const GFXglyph {name}Glyphs[] PROGMEM = {{")
for i, g in enumerate(glyphs): print(f"  {{ {g[0]}, {g[1]}, {g[2]}, {g[3]}, {g[4]}, {g[5]} }}, // 0x{FIRST+i:02X}")
print("};")
print(f"const GFXfont {name} PROGMEM = {{ (uint8_t*){name}Bitmaps, (GFXglyph*){name}Glyphs, 0x{FIRST:02X}, 0x{LAST:02X}, {face.size.height >> 6} }};")
