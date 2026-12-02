#!/usr/bin/env bash
# Installs Playwright's headless Chromium and the system packages it needs,
# for CI's end-to-end jobs.
#
# GitHub's Ubuntu runners come with Google Chrome, so the libraries Chromium
# needs are normally there already: the browser alone is downloaded (from
# Playwright's CDN, and cached by the workflow) and launched once to prove
# it. Only when that launch fails are the system packages installed with apt,
# because the Ubuntu mirror a runner is given is sometimes very slow: 22 MB,
# mostly CJK and Thai fonts this English-only site never uses, once took
# over two and a half minutes.
#
# `playwright install --with-deps` runs `apt-get update` and then installs
# fonts and libraries, several of them from Ubuntu's universe component. Now
# and then a hosted runner's update never reaches the Ubuntu archive, so the
# install fails with "Unable to locate package ..." and the like. Each failed
# attempt is tried again; when no Ubuntu archive lists were fetched at all,
# the main archive is added as a source first.
#
# The packages it downloads are kept in ~/.cache/apt-debs, which the
# workflow caches (actions/cache) for the runner image, so apt installs them
# from /var/cache/apt/archives without downloading them again.
set -uo pipefail

attempts=3
debs="$HOME/.cache/apt-debs"

launches() {
  node --input-type=module -e "
    import { chromium } from '@playwright/test';
    const browser = await chromium.launch();
    await browser.close();
  "
}

if pnpm exec playwright install --only-shell chromium && launches; then
  echo "Chromium launches with the runner's own libraries; no system packages needed."
  exit 0
fi
echo "Chromium needs system packages; installing them."

if compgen -G "$debs/*.deb" >/dev/null; then
  echo "Reusing $(ls "$debs"/*.deb | wc -l) cached packages."
  sudo cp "$debs"/*.deb /var/cache/apt/archives/
fi

# Keeps what apt downloaded, for the cache to save.
keep_debs() {
  mkdir -p "$debs"
  if compgen -G "/var/cache/apt/archives/*.deb" >/dev/null; then
    cp /var/cache/apt/archives/*.deb "$debs"/
  fi
}

for attempt in $(seq 1 "$attempts"); do
  if pnpm exec playwright install --with-deps --only-shell chromium; then
    keep_debs
    exit 0
  fi
  if [ "$attempt" -eq "$attempts" ]; then
    break
  fi
  echo "::warning::Installing Chromium failed (attempt $attempt of $attempts); trying again."
  if ! ls /var/lib/apt/lists/ | grep -q "ubuntu.com_ubuntu_dists"; then
    # shellcheck source=/dev/null
    . /etc/os-release
    echo "No Ubuntu archive lists were fetched; adding archive.ubuntu.com for $VERSION_CODENAME."
    sudo tee /etc/apt/sources.list.d/ci-ubuntu-archive.sources >/dev/null <<EOF
Types: deb
URIs: http://archive.ubuntu.com/ubuntu/
Suites: $VERSION_CODENAME $VERSION_CODENAME-updates $VERSION_CODENAME-security
Components: main restricted universe multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
EOF
  fi
  sleep $((attempt * 10))
done

echo "::error::Installing Chromium failed after $attempts attempts."
exit 1
