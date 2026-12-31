#!/bin/bash
set -eu
display_id=53
while [[ -e /tmp/.X${display_id}-lock ]]; do ((display_id+=1)); done
xauth -f "$PWD/work/xauth" add "localhost:$display_id" . "$(python -c 'import secrets;print(secrets.token_hex(16))')"
export DISPLAY=127.0.0.1:$display_id XAUTHORITY="$PWD/work/xauth"
/usr/lib/xorg/Xorg ":$display_id" -config "$PWD/work/xorg.conf" -noreset -nolisten unix -nolisten local -listen tcp -auth "$XAUTHORITY" -logfile "$PWD/work/xtest.log" >work/xserver.log 2>&1 &
xpid=$!
trap 'kill "$xpid" 2>/dev/null || true' EXIT
sleep 0.8
export XDG_DATA_HOME="$(mktemp -d "$PWD/work/data-XXXX")" XDG_CONFIG_HOME="$(mktemp -d "$PWD/work/config-XXXX")"
python "$@"
