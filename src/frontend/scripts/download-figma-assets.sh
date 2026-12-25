#!/usr/bin/env bash
set -euo pipefail

# Exact original asset URLs surfaced for Figma node 421:2388 (Light).
# These are time-limited download URLs: if they expire, re-export assets from Figma.
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../public/figma-assets"

get_asset() {
  local name="$1" url="$2"
  echo "Downloading $name ..."
  curl --fail --location --retry 2 --silent --show-error "$url" -o "$name.tmp"
  test -s "$name.tmp"
  mv -- "$name.tmp" "$name"
}
get_asset 'aurevix-logo.png' 'https://www.figma.com/api/mcp/asset/5761dc46-5e70-45b2-9193-6e8ea8aa0cdf.png'
get_asset 'package.svg' 'https://www.figma.com/api/mcp/asset/b047bbcb-8e8f-4270-968f-a7bc3b7a688b.svg'
get_asset 'building.svg' 'https://www.figma.com/api/mcp/asset/0a67f439-6154-47b5-a98d-24735f90e0a3.svg'
get_asset 'shield.svg' 'https://www.figma.com/api/mcp/asset/a8c6aa84-b609-47f9-9e85-6f55c7309c77.svg'
get_asset 'security-illustration.svg' 'https://www.figma.com/api/mcp/asset/1a8336ec-dbd7-43eb-9516-75de1c6dccfb.svg'
get_asset 'user.svg' 'https://www.figma.com/api/mcp/asset/60756818-dc16-4290-8cbd-70ee8e59ff89.svg'
get_asset 'eye.svg' 'https://www.figma.com/api/mcp/asset/40903f04-b463-45c3-8935-9a3ac6f86159.svg'
get_asset 'arrow.svg' 'https://www.figma.com/api/mcp/asset/167da18b-a32d-4651-b55a-3cfca159d768.svg'
get_asset 'lock.svg' 'https://www.figma.com/api/mcp/asset/22c85728-72e6-4d09-bab8-831d3fbf28bc.svg'
echo 'Assets ready.'
