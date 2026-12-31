#!/usr/bin/env bash
set -euo pipefail

# Compact GitHub Actions watcher & deploy-supabase dispatcher for this repo.
# Reads check-run annotations (not raw job logs) so it works cleanly in restricted environments.

REPO="${GITHUB_REPOSITORY:-$(gh repo view --json nameWithOwner -q .nameWithOwner 2>/dev/null || echo "enver-isliamov/oraza.ru")}"

usage() {
  cat <<'EOF'
Usage:
  scripts/gh-watch.sh <run_id>
  scripts/gh-watch.sh latest [workflow_file] [branch]
  scripts/gh-watch.sh deploy-supabase [--migration FILE] [--sync-auth-urls] [--sync-secrets] [--deploy-functions] [--verify-endpoints=true|false] [--ref BRANCH]
EOF
  exit 1
}

print_annotations() {
  local job_id="$1"
  local job_name="$2"
  local anns
  anns="$(gh api "repos/${REPO}/check-runs/${job_id}/annotations" --jq '.[] | "  [\(.annotation_level)] \(.title // ""): \(.message)"' 2>/dev/null || true)"
  if [ -n "$anns" ]; then
    echo "Annotations for ${job_name} (job ${job_id}):"
    printf '%s\n' "$anns"
  fi
}

watch_run() {
  local run_id="$1"
  local max_attempts=60
  local attempt=0
  local run_json status conclusion html_url

  while [ "$attempt" -lt "$max_attempts" ]; do
    attempt=$((attempt + 1))
    run_json="$(gh api "repos/${REPO}/actions/runs/${run_id}")"
    status="$(printf '%s' "$run_json" | jq -r '.status')"
    conclusion="$(printf '%s' "$run_json" | jq -r '.conclusion // ""')"
    html_url="$(printf '%s' "$run_json" | jq -r '.html_url')"
    if [ "$status" = "completed" ]; then
      echo "Run ${run_id}: ${conclusion} (${html_url})"
      local jobs_json
      jobs_json="$(gh api "repos/${REPO}/actions/runs/${run_id}/jobs")"
      printf '%s' "$jobs_json" | jq -r '.jobs[] | "- \(.name): \(.conclusion // .status)\n" + (.steps | map("    [\(.conclusion // .status)] \(.name)") | join("\n"))'
      while IFS=$'\t' read -r jid jname jconc; do
        [ -z "$jid" ] && continue
        if [ "$jconc" != "success" ] || [ "${SHOW_NOTICE_ANNOTATIONS:-0}" = "1" ]; then
          print_annotations "$jid" "$jname"
        fi
      done < <(printf '%s' "$jobs_json" | jq -r '.jobs[] | "\(.id)\t\(.name)\t\(.conclusion // "")"')
      if [ "$conclusion" != "success" ]; then
        exit 1
      fi
      exit 0
    fi
    if [ "$attempt" -eq 1 ] || [ $((attempt % 3)) -eq 0 ]; then
      echo "Polling run ${run_id} (${attempt}/${max_attempts}): status=${status}"
    fi
    sleep 10
  done

  echo "Timed out waiting for run ${run_id} (${html_url})" >&2
  exit 1
}

[ $# -ge 1 ] || usage
cmd="$1"
shift

case "$cmd" in
  latest)
    wf="${1:-ci.yml}"
    branch="${2:-$(git branch --show-current)}"
    run_id="$(gh run list --repo "$REPO" --workflow="$wf" --branch "$branch" --limit 1 --json databaseId -q '.[0].databaseId // empty')"
    if [ -z "$run_id" ]; then
      echo "No workflow run found for ${wf} on branch ${branch}" >&2
      exit 1
    fi
    echo "Watching latest ${wf} run ${run_id} on ${branch}"
    watch_run "$run_id"
    ;;
  deploy-supabase)
    ref="$(git branch --show-current)"
    migration=""
    sync_auth_urls="false"
    sync_secrets="false"
    deploy_functions="false"
    verify_endpoints="true"
    while [ $# -gt 0 ]; do
      case "$1" in
        --migration) migration="$2"; shift 2 ;;
        --migration=*) migration="${1#*=}"; shift ;;
        --sync-auth-urls) sync_auth_urls="true"; shift ;;
        --sync-secrets) sync_secrets="true"; shift ;;
        --deploy-functions) deploy_functions="true"; shift ;;
        --verify-endpoints=*) verify_endpoints="${1#*=}"; shift ;;
        --verify-endpoints) verify_endpoints="$2"; shift 2 ;;
        --ref) ref="$2"; shift 2 ;;
        --ref=*) ref="${1#*=}"; shift ;;
        *) echo "Unknown flag: $1" >&2; usage ;;
      esac
    done

    prev_id="$(gh run list --repo "$REPO" --workflow=deploy-supabase.yml --branch "$ref" --limit 1 --json databaseId -q '.[0].databaseId // empty')"
    args=(workflow run deploy-supabase.yml --repo "$REPO" --ref "$ref"
      -f "sync_auth_urls=${sync_auth_urls}"
      -f "sync_secrets=${sync_secrets}"
      -f "deploy_functions=${deploy_functions}"
      -f "verify_endpoints=${verify_endpoints}"
    )
    if [ -n "$migration" ]; then
      args+=(-f "migration_file=${migration}")
    fi
    echo "Dispatching deploy-supabase.yml on ${ref} (migration=${migration:-none}, sync_auth_urls=${sync_auth_urls}, sync_secrets=${sync_secrets}, deploy_functions=${deploy_functions}, verify_endpoints=${verify_endpoints})"
    gh "${args[@]}"

    run_id=""
    for _ in 1 2 3 4 5 6; do
      sleep 5
      run_id="$(gh run list --repo "$REPO" --workflow=deploy-supabase.yml --branch "$ref" --limit 1 --json databaseId -q '.[0].databaseId // empty')"
      if [ -n "$run_id" ] && [ "$run_id" != "$prev_id" ]; then
        break
      fi
    done
    if [ -z "$run_id" ] || [ "$run_id" = "$prev_id" ]; then
      echo "Could not detect newly dispatched deploy-supabase.yml run on ${ref}" >&2
      exit 1
    fi
    SHOW_NOTICE_ANNOTATIONS=1 watch_run "$run_id"
    ;;
  *)
    if [[ "$cmd" =~ ^[0-9]+$ ]]; then
      watch_run "$cmd"
    else
      usage
    fi
    ;;
esac
