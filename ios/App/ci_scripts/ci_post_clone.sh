#!/bin/bash
set -euo pipefail
cd "${CI_PRIMARY_REPOSITORY_PATH:?}"
case "${COMMAND_MODE:?Set COMMAND_MODE to checks or release}" in
  checks)
    [[ -z "${COMMAND_ARTIFACT_TOKEN:-}" ]] || exit 1
    ;;
  release)
    [[ -z "${CI_PULL_REQUEST_NUMBER:-}" && "${CI_START_CONDITION:?}" == manual ]]
    [[ "$CI_BRANCH" == main || "$CI_BRANCH" == t3/* ]]
    [[ "$(git rev-parse HEAD)" == "${CI_COMMIT:?}" ]]
    python3 ios/App/ci_scripts/receive.py
    ;;
  *) exit 1 ;;
esac
