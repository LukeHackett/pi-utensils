#!/usr/bin/env bash
# Runs Pi against this working copy in a throwaway agent directory, so the package can be tried
# end to end without touching your own Pi setup.
#
#   npm run pi:scratch                        install this repository into a scratch Pi and start it
#   npm run pi:scratch -- <extension>         load only extensions/<extension>
#   npm run pi:scratch -- [<extension>] ...   anything else is passed on to pi
#   npm run pi:scratch -- --clean             delete the scratch directory
#
# Your login (auth.json) and env file are copied into the scratch Pi, or an empty env file is
# created. PI_SCRATCH_DIR changes where the scratch Pi lives. PI_BIN picks the pi to run.
set -euo pipefail
umask 077

repo=$(cd "$(dirname "$0")/.." && pwd)
scratch=${PI_SCRATCH_DIR:-${TMPDIR:-/tmp}/pi-utensils-scratch}
scratch=${scratch%/}
agent=$scratch/agent
work=$scratch/work
marker=$scratch/.pi-utensils-scratch

if [[ ${1:-} == --clean ]]; then
  if [[ -d $scratch && ! -f $marker ]]; then
    echo "$scratch was not created by this script, so it is left alone." >&2
    exit 1
  fi
  rm -rf "${scratch:?}"
  echo "Removed $scratch"
  exit 0
fi

# npm puts this repository's pinned pi first on PATH, which can be older than the one you use.
if [[ -z ${PI_BIN:-} ]]; then
  PATH=$(printf %s "$PATH" | tr ':' '\n' | grep -vxF "$repo/node_modules/.bin" | paste -sd: -) || true
  PI_BIN=$(command -v pi) || {
    echo "Could not find pi on your PATH. Install it, or set PI_BIN." >&2
    exit 1
  }
fi

extension=
if [[ -n ${1:-} && $1 != -* ]]; then
  extension=$1
  shift
  if [[ ! -f $repo/extensions/$extension/index.ts ]]; then
    echo "No extension named \"$extension\". Available: $(ls "$repo/extensions" | tr '\n' ' ')" >&2
    exit 1
  fi
fi

mkdir -p "$agent" "$work"
touch "$marker"
real_agent=${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}
# Your login and env file are copied in once. Edits made in the scratch Pi are never overwritten.
if [[ -f $real_agent/auth.json && ! -f $agent/auth.json ]]; then
  cp "$real_agent/auth.json" "$agent/auth.json"
fi
if [[ ! -f $agent/env ]]; then
  if [[ -f $real_agent/env ]]; then
    cp "$real_agent/env" "$agent/env"
  else
    : > "$agent/env"
  fi
fi

echo "Scratch Pi: $scratch"
echo "Using:      $PI_BIN"
echo "Remove it afterwards with: npm run pi:scratch -- --clean"
echo

cd "$work"
extension_args=()
if [[ -n $extension ]]; then
  extension_args=(--no-extensions --no-skills --no-prompt-templates -e "$repo/extensions/$extension/index.ts")
else
  "$PI_BIN" --agent-dir "$agent" install "$repo"
fi
# macOS ships bash 3.2, which treats an empty array as unset under `set -u`.
exec "$PI_BIN" --agent-dir "$agent" ${extension_args[@]+"${extension_args[@]}"} "$@"
