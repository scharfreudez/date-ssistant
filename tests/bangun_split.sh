#!/usr/bin/env bash
# Buat docs/split.js dari supabase/functions/date/split.ts (satu sumber aturan untuk bot dan aplikasi).
cd "$(dirname "$0")/.." && npx --yes esbuild@0.24.0 supabase/functions/date/split.ts --bundle --format=iife --global-name=DATE_SPLIT --target=es2020 --charset=utf8 --banner:js="/* Dibuat dari supabase/functions/date/split.ts lewat tests/bangun_split.sh. Jangan diubah langsung. */" --footer:js="window.DATE_SPLIT = DATE_SPLIT;" --outfile=docs/split.js --log-level=error
