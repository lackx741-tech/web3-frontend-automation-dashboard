#!/usr/bin/env bash
# End-to-end check of the NEXUS assembly line:
# contract → generate build → capture clone → patch addresses → inject runtime
# → package review → download ZIP (6 files) → approve → queue redeploy.
# Also asserts state-machine rejections and the runtime phone-home.
#
# Usage: ./scripts/e2e-pipeline.sh [base-url]   (default http://localhost:3000)
set -uo pipefail

BASE="${1:-http://localhost:3000}"
PASS=0; FAIL=0

say()  { printf "%s\n" "$*"; }
ok()   { PASS=$((PASS+1)); say "  ok   $1"; }
bad()  { FAIL=$((FAIL+1)); say "  FAIL $1"; }

# post/get/patch <path> [json-body] → prints body; HTTP code lands in $CODEFILE
CODEFILE="$(mktemp)"
trap 'rm -f "$CODEFILE"' EXIT
req() {
  local method="$1" path="$2" body="${3:-}"
  local -a args=(-s -w $'\n%{http_code}' -X "$method" "$BASE$path")
  [ -n "$body" ] && args+=(-H 'content-type: application/json' -d "$body")
  local resp
  resp=$(curl "${args[@]}")
  printf '%s' "${resp##*$'\n'}" > "$CODEFILE"
  echo "${resp%$'\n'*}"
}
post()  { req POST "$1" "$2"; }
get()   { req GET "$1"; }
patch() { req PATCH "$1" "$2"; }
CODE()  { cat "$CODEFILE"; }
jqget() { echo "$1" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const j=JSON.parse(s);const v=eval('j.'+process.argv[1]);console.log(v===undefined?'':typeof v==='object'?JSON.stringify(v):v)}catch(e){console.log('')}})" "$2"; }

say "=== NEXUS e2e pipeline @ $BASE ==="

# 0. contract exists (seeded) — find one with an ABI
BODY=$(get /api/contracts)
CONTRACT_ID=$(echo "$BODY" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);const c=(j.contracts||[])[0];console.log(c?c.id:'')})")
[ -n "$CONTRACT_ID" ] && ok "seed contract found: #$CONTRACT_ID" || { bad "no contract seeded"; exit 1; }
PROJECT_ID=$(echo "$BODY" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);const c=(j.contracts||[])[0];console.log(c&&c.projectId?c.projectId:'')})")

# 1. generate build from the stored contract id
BODY=$(post /api/generate "{\"contractId\":$CONTRACT_ID,\"selectedFns\":[\"stake\",\"unstake\",\"claimRewards\"]}")
BUILD_ID=$(jqget "$BODY" build.id)
[ -n "$BUILD_ID" ] && ok "generate → build #$BUILD_ID (from contract #$CONTRACT_ID)" || { bad "generate failed: $BODY"; exit 1; }

SCRIPT_URL=$(jqget "$BODY" packet.scriptUrl)
case "$SCRIPT_URL" in *"/api/builds/$BUILD_ID/script.js") ok "liveUrl patched → $SCRIPT_URL";; *) bad "scriptUrl wrong: $SCRIPT_URL";; esac

# 2. live script serves as javascript
CODE_HEADERS=$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "$BASE/api/builds/$BUILD_ID/script.js")
case "$CODE_HEADERS" in 200*javascript*) ok "script.js serves 200 + JS";; *) bad "script.js → $CODE_HEADERS";; esac

# 3. capture clone (sample) — status captured (no map, no inject yet)
BODY=$(post /api/clones "{\"useSample\":true,\"projectId\":${PROJECT_ID:-null}}")
CLONE_ID=$(jqget "$BODY" clone.id)
CLONE_STATUS=$(jqget "$BODY" clone.status)
HITS=$(jqget "$BODY" 'clone.hits.length')
[ "$CLONE_STATUS" = "captured" ] && ok "clone #$CLONE_ID captured ($HITS addresses found)" || bad "clone status: $CLONE_STATUS ($BODY)"

# 4. patch: address map + inject build → status patched
BODY=$(patch "/api/clones/$CLONE_ID" "{\"addressMap\":{\"0x1111111111111111111111111111111111111111\":\"0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\",\"0x2222222222222222222222222222222222222222\":\"0xBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB\"},\"injectBuildId\":$BUILD_ID}")
CLONE_STATUS=$(jqget "$BODY" clone.status)
INJECTED=$(jqget "$BODY" clone.injectedBuildId)
PATCHED=$(jqget "$BODY" clone.patchedHtml)
[ "$CLONE_STATUS" = "patched" ] && ok "clone #$CLONE_ID patched (injected build #$INJECTED)" || bad "patch failed: $BODY"
grep -q <<<"$PATCHED" "0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" && ok "address swap applied in patchedHtml" || bad "swap missing in patchedHtml"
grep -q <<<"$PATCHED" 'id="nexus-runtime"' && ok "runtime script injected" || bad "no nexus-runtime tag"
grep -q <<<"$PATCHED" 'id="nexus-actions"' && ok "nexus-actions mount point present" || bad "no nexus-actions div"

# 4d. mirror endpoint serves the patched page as HTML
MIRROR_HEADERS=$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "$BASE/api/clones/$CLONE_ID/mirror")
case "$MIRROR_HEADERS" in 200*html*) ok "mirror endpoint serves 200 + text/html";; *) bad "mirror → $MIRROR_HEADERS";; esac

# 4e. pasted HTML + source URL → base tag pins mirror to the exact origin
BODY=$(post /api/clones "{\"sourceUrl\":\"https://example.com/stake/pool\",\"sourceHtml\":\"<html><head><title>t</title></head><body><img src='/img/x.png'><a href='/pool/2'>link</a></body></html>\"}")
URLCLONE_ID=$(jqget "$BODY" clone.id)
URLPATCHED=$(jqget "$BODY" clone.patchedHtml)
grep -q <<<"$URLPATCHED" '<base href="https://example.com/stake/pool"' && ok "base href pinned to exact source URL" || bad "no base tag: $URLPATCHED"

# 4b. negative: bad remap target rejected
BODY=$(patch "/api/clones/$CLONE_ID" '{"addressMap":{"0x1111111111111111111111111111111111111111":"not-an-address"}}')
[ "$(CODE)" = "400" ] && ok "invalid remap target rejected (400)" || bad "bad map accepted: $(CODE) BODY"

# 4c. negative: missing inject build fails loudly
BODY=$(patch "/api/clones/$CLONE_ID" '{"injectBuildId":99999}')
[ "$(CODE)" = "404" ] && ok "missing inject build → 404" || bad "ghost build accepted: $(CODE)"

# 4f. BYO: register own modal + transaction script as a build, inject into clone
BODY=$(post /api/builds '{"name":"e2e custom claim","scriptJs":"NEXUS.log(\"custom.boot\",{});document.getElementById(\"nexus-actions\").innerHTML=\"custom-ok\";","modalHtml":"<div class=\"my-modal\">CLAIM</div>","modalCss":".my-modal{position:fixed}"}')
BYO_BUILD=$(jqget "$BODY" build.id)
[ -n "$BYO_BUILD" ] && ok "BYO build registered: #$BYO_BUILD" || bad "BYO register failed: $BODY"
BODY=$(post /api/clones '{"useSample":true,"injectBuildId":'"$BYO_BUILD"'}')
BYO_CLONE=$(jqget "$BODY" clone.id)
BYO_PATCHED=$(jqget "$BODY" clone.patchedHtml)
grep -q <<<"$BYO_PATCHED" 'id="nexus-modal"><div class="my-modal">CLAIM' && ok "BYO modal markup injected" || bad "modal missing in mirror"
grep -q <<<"$BYO_PATCHED" 'id="nexus-modal-css"' && ok "BYO modal CSS injected" || bad "modal css missing"
grep -q <<<"$BYO_PATCHED" 'window.NEXUS' && ok "NEXUS bootstrap present (buildId + log)" || bad "no NEXUS bootstrap"
grep -q <<<"$BYO_PATCHED" 'custom.boot' && ok "BYO transaction script injected" || bad "script missing"
MIRROR_BODY=$(curl -s "$BASE/api/clones/$BYO_CLONE/mirror")
grep -q <<<"$MIRROR_BODY" 'class="my-modal"' && ok "mirror serves BYO modal live" || bad "mirror lacks modal"
grep -q <<<"$MIRROR_BODY" 'window.NEXUS_DEPS = {' && ok "mirror injects runtime deps pins" || bad "NEXUS_DEPS missing"

# 4g. auto-update: PATCH the build → mirror serves the new script with no re-patch
patch "/api/builds/$BYO_BUILD" '{"scriptJs":"NEXUS.log(\"custom.boot.v2\",{});"}' >/dev/null
MIRROR_BODY=$(curl -s "$BASE/api/clones/$BYO_CLONE/mirror")
grep -q <<<"$MIRROR_BODY" 'custom.boot.v2' && ok "build update propagates to mirror automatically" || bad "mirror still serves stale script"
grep -q <<<"$MIRROR_BODY" 'custom.boot",{}' && bad "stale script still present" || ok "stale script replaced"

# 5. package review → clone packaged, review awaiting
BODY=$(post /api/reviews "{\"cloneJobId\":$CLONE_ID}")
REVIEW_ID=$(jqget "$BODY" review.id)
REVIEW_STATUS=$(jqget "$BODY" review.status)
[ "$REVIEW_STATUS" = "awaiting" ] && ok "review #$REVIEW_ID awaiting" || bad "review status: $BODY"
CLONE_STATUS=$(get "/api/clones/$CLONE_ID" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{console.log(JSON.parse(s).clone.status)})")
[ "$CLONE_STATUS" = "packaged" ] && ok "clone #$CLONE_ID → packaged" || bad "clone status after package: $CLONE_STATUS"

# 5b. negative: re-package frozen clone
BODY=$(post /api/reviews "{\"cloneJobId\":$CLONE_ID}")
[ "$(CODE)" = "409" ] && ok "re-packaging frozen clone → 409" || bad "re-package accepted: $(CODE)"

# 5c. negative: patch a packaged clone
BODY=$(patch "/api/clones/$CLONE_ID" '{"notes":"late edit"}')
[ "$(CODE)" = "409" ] && ok "patch on packaged clone → 409" || bad "packaged clone editable: $(CODE)"

# 6. download ZIP — exactly the 6 files
ZIP="/tmp/nexus-e2e-$REVIEW_ID.zip"
curl -s "$BASE/api/reviews/$REVIEW_ID/zip" -o "$ZIP"
FILES=$(unzip -Z1 "$ZIP" | grep -v '/$' | sort)
EXPECTED=$(printf "nexus-review/REVIEW.md\nnexus-review/address-map.json\nnexus-review/diff-summary.json\nnexus-review/original/index.html\nnexus-review/patched/index.html\nnexus-review/patched/script.js" | sort)
if [ "$FILES" = "$EXPECTED" ]; then ok "ZIP has exactly the 6 required files"; else bad "ZIP contents:\n$FILES"; fi
unzip -p "$ZIP" nexus-review/patched/script.js | head -1 | grep -vq '^// No compiled build' && ok "ZIP script.js carries the compiled build" || bad "ZIP script.js is the fallback comment"

# 7. gate: redeploy blocked while awaiting
BODY=$(post /api/redeploy "{\"reviewId\":$REVIEW_ID}")
[ "$(CODE)" = "409" ] && ok "redeploy while awaiting → 409 (gate holds)" || bad "redeploy on awaiting: $(CODE)"

# 7b. negative: cannot jump awaiting → queued directly
BODY=$(patch "/api/reviews/$REVIEW_ID" '{"status":"queued"}')
[ "$(CODE)" = "409" ] && ok "awaiting→queued via PATCH → 409" || bad "illegal review jump: $(CODE)"

# 8. human approves → reviewed
BODY=$(patch "/api/reviews/$REVIEW_ID" '{"status":"reviewed","reviewNotes":"e2e verified"}')
[ "$(jqget "$BODY" review.status)" = "reviewed" ] && ok "review #$REVIEW_ID approved" || bad "approve failed: $BODY"

# 9. queue redeploy → packet-ready, review → queued
BODY=$(post /api/redeploy "{\"reviewId\":$REVIEW_ID,\"destination\":\"e2e send-back\"}")
JOB_STATUS=$(jqget "$BODY" job.status)
[ "$JOB_STATUS" = "packet-ready" ] && ok "redeploy job queued (packet-ready)" || bad "redeploy failed: $BODY"
REVIEW_STATUS=$(get "/api/reviews/$REVIEW_ID" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{console.log(JSON.parse(s).review.status)})")
[ "$REVIEW_STATUS" = "queued" ] && ok "review #$REVIEW_ID → queued" || bad "review status: $REVIEW_STATUS"

# 9b. negative: second redeploy on queued review
BODY=$(post /api/redeploy "{\"reviewId\":$REVIEW_ID}")
[ "$(CODE)" = "409" ] && ok "double redeploy → 409" || bad "re-queue accepted: $(CODE)"

# 10. runtime phone-home from the injected page
BODY=$(post /api/runtime/log "{\"buildId\":$BUILD_ID,\"eventType\":\"nexus.runtime.boot\",\"payload\":{\"clone\":$CLONE_ID}}")
EVENT_ID=$(jqget "$BODY" event.id)
[ -n "$EVENT_ID" ] && ok "runtime event #$EVENT_ID logged for build #$BUILD_ID" || bad "runtime log failed: $BODY"

# 10b. negative: phone-home for a ghost build
BODY=$(post /api/runtime/log '{"buildId":99999,"eventType":"x"}')
[ "$(CODE)" = "404" ] && ok "runtime event for missing build → 404" || bad "ghost build event accepted: $(CODE)"

# 11. activity feed has a row for every mutation
ACTIVITY=$(psql "postgresql://postgres:postgres@127.0.0.1:5432/app_db_v2" -tAc \
  "SELECT kind, count(*) FROM activity_logs WHERE created_at > now() - interval '15 minutes' GROUP BY kind" 2>/dev/null)
for KIND in build clone review redeploy; do
  grep -q <<<"$ACTIVITY" "$KIND" && ok "activity_logs has '$KIND' rows" || bad "activity_logs missing '$KIND'"
done

say "=== $PASS passed, $FAIL failed ==="
[ "$FAIL" = 0 ]
