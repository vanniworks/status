#!/bin/sh
# web/ -> assets/, which the status website serves as it is.  npm i && npm run site
cd "$(dirname "$0")/.." && O="--minify --target=es2021 --format=esm"
npx esbuild web/lake.js --bundle $O --legal-comments=eof --outfile=assets/lake.js && npx esbuild web/status.js $O --outfile=assets/status.js && cp web/guard.js assets/guard.js && cp web/status.css assets/vanniworks.css
