#!/bin/sh
# QA branch only: automatic deployments remain disabled in vercel.json.
# Explicit manual non-production builds must not be skipped by the production filter.
if [ "${VERCEL_GIT_COMMIT_REF:-}" = "qa/laboratoire-prive" ] && [ "${VERCEL_ENV:-}" != "production" ]; then
  echo 'Manual QA build permitted; production remains untouched.'
  exit 1
fi
echo 'Not the isolated manual QA branch; skipping.'
exit 0
