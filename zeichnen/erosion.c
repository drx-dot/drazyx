// Regen, der Rinnen und Grate in ein Gebirge schneidet (Tropfen für Tropfen)
#include <math.h>
#include <stdlib.h>
#include <string.h>
static unsigned long long z1 = 88172645463325252ULL;
static double zufall(void) { z1 ^= z1 << 13; z1 ^= z1 >> 7; z1 ^= z1 << 17; return (z1 >> 11) * (1.0 / 9007199254740992.0); }
void regen(float *h, int n, long tropfen, unsigned long long saat, int radius, float nimmt, float laesst, float fasst, float dunst, float traeg, int weg) {
  z1 = saat | 1;
  int r2 = 0; static int dx[4096], dy[4096]; static float gw[4096]; float sum = 0;
  for (int y = -radius; y <= radius; y++) for (int x = -radius; x <= radius; x++) { float d = sqrtf(x * x + y * y); if (d < radius) { dx[r2] = x; dy[r2] = y; gw[r2] = radius - d; sum += gw[r2++]; } }
  for (int i = 0; i < r2; i++) gw[i] /= sum;
  for (long t = 0; t < tropfen; t++) {
    float px = 1 + zufall() * (n - 3), py = 1 + zufall() * (n - 3), rx = 0, ry = 0, tempo = 1, wasser = 1, last = 0;
    for (int s = 0; s < weg; s++) {
      int ix = (int)px, iy = (int)py; float u = px - ix, v = py - iy; float *p = h + (long)iy * n + ix;
      float a = p[0], b = p[1], c = p[n], d = p[n + 1];
      float gx = (b - a) * (1 - v) + (d - c) * v, gy = (c - a) * (1 - u) + (d - b) * u, alt = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
      rx = rx * traeg - gx * (1 - traeg); ry = ry * traeg - gy * (1 - traeg);
      float l = sqrtf(rx * rx + ry * ry); if (l < 1e-9f) break; rx /= l; ry /= l;
      px += rx; py += ry; if (px < radius + 1 || py < radius + 1 || px > n - radius - 3 || py > n - radius - 3) break;
      int jx = (int)px, jy = (int)py; float u2 = px - jx, v2 = py - jy; float *q = h + (long)jy * n + jx;
      float neu = q[0] * (1 - u2) * (1 - v2) + q[1] * u2 * (1 - v2) + q[n] * (1 - u2) * v2 + q[n + 1] * u2 * v2, dh = neu - alt;
      float kann = fmaxf(-dh, 0.0005f) * tempo * wasser * fasst;
      if (last > kann || dh > 0) {
        float gib = dh > 0 ? fminf(dh, last) : (last - kann) * laesst; last -= gib;
        p[0] += gib * (1 - u) * (1 - v); p[1] += gib * u * (1 - v); p[n] += gib * (1 - u) * v; p[n + 1] += gib * u * v;
      } else {
        float hol = fminf((kann - last) * nimmt, -dh); last += hol;
        for (int i = 0; i < r2; i++) { int X = ix + dx[i], Y = iy + dy[i]; if (X >= 0 && Y >= 0 && X < n && Y < n) h[(long)Y * n + X] -= hol * gw[i]; }
      }
      tempo = sqrtf(fmaxf(0, tempo * tempo - dh * 4)); wasser *= 1 - dunst;
    }
  }
}
