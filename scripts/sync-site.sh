#!/bin/sh
# The site's data (collection JSON, gloss pools, translations, recitation
# timings) lives in R2: hadith-audio/hadithaudio/site/. Git holds the code.
#   sh scripts/sync-site.sh pull     # download data from R2 into public/
#   sh scripts/sync-site.sh push     # upload public/ to R2
#   sh scripts/sync-site.sh deploy   # copy R2 site into .site-build/ and deploy the Worker with it
#
# IMPORTANT: the live site is served as static assets from .site-build/, NOT straight from R2.
# After every "push" you must run "deploy", or visitors keep seeing the old files.
# (Static assets are free and do not count toward the Workers daily request limit.)
set -e
cd "$(dirname "$0")/.."
R2=r2:hadith-audio/hadithaudio/site
case "$1" in
  pull) rclone copy "$R2" public --transfers 32 ;;
  push) rclone copy public "$R2" --exclude "/gloss-lazy/**" --exclude "/darimi/**" --transfers 32 --s3-no-check-bucket
        echo "Uploaded to R2. Now run: sh scripts/sync-site.sh deploy" ;;
  deploy)
    rclone sync "$R2" .site-build --transfers 32
    rclone sync r2:hadith-audio/hadithaudio/darimi .site-build/darimi --exclude "*.m4a" --exclude "*.mp3" --transfers 32
    printf '*.mp3\n*.m4a\n*.ogg\n' > .site-build/.assetsignore   # audio stays in R2 (needs range requests)
    python scripts/build-sitemap.py .site-build          # sitemap.xml + one file per collection (every hadith page)
    python scripts/add-hadithto-search.py .site-build    # Hadith.to Translation English in the search data
    npx wrangler deploy ;;
  *) echo "usage: $0 pull|push|deploy"; exit 1 ;;
esac
