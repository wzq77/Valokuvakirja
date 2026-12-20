#!/bin/sh
# Julkaisee selainversion GitHub Pagesiin: kääntää web/dist:n ja pushaa sen gh-pages-haaraan
# (pakotettuna, ilman historiaa). Pages-asetus kerran: Settings → Pages → Deploy from a branch → gh-pages / (root).
# Ajo: npm run web:deploy
set -e
cd "$(dirname "$0")/.."
REMOTE=$(git remote get-url origin)
NAME=$(git config user.name); EMAIL=$(git config user.email)
REV=$(git rev-parse --short HEAD)
npm run web:build
TMP=$(mktemp -d)
cp -R web/dist/. "$TMP/"
touch "$TMP/.nojekyll" # GitHub Pages: ei Jekyll-käsittelyä
cd "$TMP"
git init -q -b gh-pages
git -c user.name="$NAME" -c user.email="$EMAIL" add -A
git -c user.name="$NAME" -c user.email="$EMAIL" commit -q -m "Selainversio ($REV)"
git push -q -f "$REMOTE" gh-pages
cd - >/dev/null
rm -rf "$TMP"
echo "Julkaistu gh-pages-haaraan ($REV)."
