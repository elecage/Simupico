#!/bin/sh
# Get the MicroPython release the simulator is built from and apply patches/.
set -e
cd "$(dirname "$0")"
TAG=v1.29.0
if [ ! -d upstream ]; then
    git clone --depth 1 -b $TAG https://github.com/micropython/micropython upstream
    git -C upstream submodule update --init --depth 1 lib/micropython-lib lib/lwip
    for p in patches/*.patch; do
        git -C upstream apply "../$p"
    done
fi
