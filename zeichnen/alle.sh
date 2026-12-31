#!/bin/bash
# bash alle.sh [name …] : Bilder in voller Größe rechnen und für Drazyx packen. Ohne Namen alle.
cd "$(dirname "$0")" && mkdir -p aus && gcc -O3 -march=native -ffast-math -shared -fPIC erosion.c -o aus/liberosion.so -lm || exit 1
[ $# = 0 ] && set -- berge gipfel polarlicht nebelwald stadt nachtfahrt meer duenen planet linien regen seide coupe kloetze
printf '%s\n' "$@" | OMP_NUM_THREADS=1 xargs -P"$(($(nproc) < 4 ? $(nproc) : 4))" -I{} python3 {}.py && python3 packe.py "$@"
