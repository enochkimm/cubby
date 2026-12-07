#!/bin/bash
# Decides whether a push should deploy the website. Vercel runs this before every build
# (see "ignoreCommand" in vercel.json) and reads the exit code the opposite way round from
# most tools: 0 means skip the build, anything else means build.
#
# The site is deployed only from the production branch, and only when a file it is built
# from has changed since the last successful deployment. Work the teams save lives in
# workspace/, which git ignores, so saving work can never start a deployment.

SKIP=0
BUILD=1

if [ "$VERCEL_ENV" != "production" ]; then
  echo "Not the production branch: skipping."
  exit $SKIP
fi

# The commit of the last successful deployment. Empty the first time the project deploys.
since="$VERCEL_GIT_PREVIOUS_SHA"
if [ -z "$since" ] || ! git cat-file -e "$since^{commit}" 2>/dev/null; then
  echo "No earlier deployment to compare with: building."
  exit $BUILD
fi

if git diff --quiet "$since" HEAD -- site src examples scripts package.json package-lock.json vite.config.ts vercel.json; then
  echo "Nothing the site is built from has changed since $since: skipping."
  exit $SKIP
fi

echo "Site files have changed since $since: building."
exit $BUILD
