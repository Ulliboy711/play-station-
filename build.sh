#!/bin/sh
set -eu
mkdir -p dist
cp -R index.html admin.html config.example.js css js assets _headers dist/
