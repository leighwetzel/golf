#!/bin/bash
# Run on a Mac. Login comes from Keychain item "golf-foreup".
# Usage: ./mac-run.sh DATE TIME PLAYERS CARTS [MODE]
#   e.g. ./mac-run.sh 2026-12-09 10:00am 1 no dry-run
cd "$(dirname "$0")" || exit 1
TEE_DATE="$1" TEE_TIME="$2" PLAYERS="$3" CARTS="$4" MODE="${5:-dry-run}" \
HEADED="${HEADED:-1}" node book.mjs
echo
echo "Screenshots: $(pwd)/artifacts"
