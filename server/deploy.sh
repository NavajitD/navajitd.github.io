#!/usr/bin/env bash
# Deploys what is in this folder, from Google Cloud Shell:
#   bash server/deploy.sh
# The projects belong to two Google accounts. It deploys to those the account
# signed in can reach and skips the others, so run it once in each.
set -euo pipefail
cd "$(dirname "$0")"

can_reach() { gcloud projects describe "$1" >/dev/null 2>&1; }
deploy() { # folder, project, what
  echo "── $2: $3"
  (cd "$1" && GOOGLE_CLOUD_QUOTA_PROJECT=$2 npx -y firebase-tools@15 deploy --project "$2" --only "$3")
}

# The proxy will answer only signed-in users of the two apps on
# navajitd.github.io. Stop if another site has been using it.
other_callers() {
  local callers
  callers=$(gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="healtheellm" AND httpRequest.requestMethod="POST" AND httpRequest.referer!=""' \
    --project numo-3984a --freshness=30d --limit=5000 --format='value(httpRequest.referer)') || return 1
  grep -v '^https://navajitd\.github\.io' <<< "$callers" | grep . | sort | uniq -c || true
}

# Asks each AI model the function uses. Providers retire them.
check_models() {
  local provider
  for provider in GROQ OPENROUTER CEREBRAS; do
    export "${provider}_API_KEYS=$(gcloud secrets versions access latest --secret "${provider}_API_KEYS" --project numo-3984a)"
  done
  node llm/check.mjs
}

done_any=
if can_reach numo-3984a; then
  others=$(other_callers)
  if [ -n "$others" ]; then
    echo "Other sites used healtheeLLM in the last 30 days, and would be refused:"
    echo "$others"
    read -rp "Deploy it anyway? [y/N] " answer
    [ "$answer" = y ] || { echo "Nothing deployed."; exit 1; }
  fi
  (check_models) || { echo "Nothing deployed."; exit 1; }
  npm ci --prefix llm/functions --no-audit --no-fund
  deploy llm numo-3984a functions:llm
  done_any=1
fi
if can_reach healthee-7e468; then deploy healthee healthee-7e468 firestore:rules; done_any=1; fi
if can_reach expense-tracker-navajitd; then deploy myexpenses expense-tracker-navajitd firestore:rules; done_any=1; fi

[ -n "$done_any" ] || { echo "This account reaches none of the projects: $(gcloud config get-value account 2>/dev/null)"; exit 1; }
echo "Done."
