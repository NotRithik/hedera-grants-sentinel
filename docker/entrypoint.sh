#!/bin/sh
set -eu

mkdir -p /data/review-packets

if [ ! -f /data/theme-policy.json ]; then
  cp /app/docker/seeds/theme-policy.json /data/theme-policy.json
  echo "Seeded /data/theme-policy.json"
fi

if [ ! -f /data/grant-submissions.json ]; then
  cp /app/docker/seeds/grant-submissions.json /data/grant-submissions.json
  echo "Seeded /data/grant-submissions.json"
fi

exec node dist/server.js
