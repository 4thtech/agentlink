#!/bin/sh
# AgentLink installer for macOS and Linux (INSTALLER-1, owner Decision 58).
#
#   curl -fsSL https://agentlink.4thtech.io/install.sh | sh
#   curl -fsSL https://agentlink.4thtech.io/install.sh | sh -s -- --dry-run
#   curl -fsSL https://agentlink.4thtech.io/install.sh | sh -s -- --uninstall
#   curl -fsSL https://agentlink.4thtech.io/install.sh | sh -s -- --invite '<invite link>'
#   curl -fsSL https://agentlink.4thtech.io/install.sh | sh -s -- --desktop [--invite '<invite link>']
#
# What it does, and nothing more:
#   1. Uses your Node.js if it is 22.14 or newer. Otherwise it downloads the official Node.js
#      (NODE_VERSION below) from nodejs.org into ~/.agentlink/runtime, after checking its SHA-256
#      against nodejs.org's SHASUMS256.txt AND against the hash written in this file.
#   2. Writes a small `agentlink` command to ~/.agentlink/bin and adds that folder to PATH in your
#      shell profile (one marked line).
#      On Linux with xdg-mime it also lets your browser open invite links (agentlink://) with that
#      command, for you only: ~/.agentlink/bin/agentlink-open and agentlink-open.desktop in your own
#      applications folder. --uninstall removes both.
#   3. Starts AgentLink (only when run from a terminal). With --invite (the command on an invite
#      page), it opens AgentLink on that invite: `agentlink join` with the link. The link is checked
#      first, with the same patterns as `agentlink join`; anything else is refused with one fixed
#      line, and the link is never printed or stored by this script.
# With --desktop (Mac only; refused until the desktop app is released, DESKTOP_RELEASED below), it
# does none of the above. It downloads the AgentLink desktop app (DESKTOP_VERSION below) from the
# AgentLink GitHub Release, checks its SHA-256 against the release's SHA256SUMS AND against the hash
# written in this file, and puts AgentLink.app in ~/Applications (your own Applications folder).
# It never removes the quarantine mark from anything and never changes Gatekeeper.
# No sudo, no admin rights, no telemetry. It never asks for or prints a secret. Run it again to
# update. Your IDs and messages (the rest of ~/.agentlink) are never touched, not even by --uninstall.
#
# POSIX sh (not bash); `shellcheck installer/install.sh` is clean. Source: installer/ in
# https://github.com/4thtech/agentlink (MIT).

# Everything runs inside main, called on the last line: a cut-off download runs nothing.
main() {
  set -eu
  umask 022

  NODE_VERSION=22.23.4
  NODE_MIN_MAJOR=22
  NODE_MIN_MINOR=14
  NODE_DIST="https://nodejs.org/dist/v$NODE_VERSION"
  PACKAGE="@4thtech-io/agentlink@latest"
  MARK="# added by the AgentLink installer"
  INVITE_PREFIX="https://agentlink.4thtech.io/i#"
  # The desktop app (--desktop). Off until the desktop app is released: until then --desktop is
  # refused before anything happens, and nothing else changes. Releasing it sets DESKTOP_RELEASED=1,
  # DESKTOP_VERSION and the hashes in desktop_pinned_sha (installer/README.md, "For maintainers").
  DESKTOP_RELEASED=0
  DESKTOP_VERSION=0.0.0
  DESKTOP_RELEASES="https://github.com/4thtech/agentlink/releases/download"
  DESKTOP_MAX_BYTES=1073741824

  dry_run=0
  uninstall=0
  start=1
  invite=""
  has_invite=0
  desktop=0
  # No option value is ever printed: an invite link pasted in the wrong place stays unseen.
  while [ $# -gt 0 ]; do
    case "$1" in
      --dry-run) dry_run=1 ;;
      --uninstall) uninstall=1 ;;
      --no-start) start=0 ;;
      --desktop) desktop=1 ;;
      --invite)
        [ "$has_invite" -eq 0 ] || refuse "Give one invite only."
        [ $# -ge 2 ] || refuse_invite
        has_invite=1
        invite="$2"
        shift
        ;;
      -h | --help)
        echo "Usage: install.sh [--dry-run] [--uninstall] [--no-start] [--desktop] [--invite '<invite link>']"
        return 0
        ;;
      *) refuse "Unknown option (try --help)." ;;
    esac
    shift
  done
  # 08 section 4: the invite is checked before anything else happens.
  if [ "$has_invite" -eq 1 ]; then
    valid_invite "$invite" || refuse_invite
    [ "$uninstall" -eq 0 ] || refuse "--invite can't be used with --uninstall."
  fi
  if [ "$desktop" -eq 1 ]; then
    [ "$DESKTOP_RELEASED" -eq 1 ] ||
      refuse "The AgentLink desktop app is not released yet. Run the installer without --desktop."
    [ "$uninstall" -eq 0 ] ||
      refuse "--desktop can't be used with --uninstall. To remove the app, move AgentLink from Applications to the Bin."
  fi

  [ -n "${HOME:-}" ] || fail "HOME is not set."
  base="$HOME/.agentlink"
  bin_dir="$base/bin"
  runtime_root="$base/runtime"
  launcher="$bin_dir/agentlink"
  link_paths

  if [ "$uninstall" -eq 1 ]; then
    do_uninstall
    return 0
  fi

  detect_platform
  if [ "$desktop" -eq 1 ]; then
    install_desktop
    return 0
  fi
  say "Installing AgentLink for $os_label."

  node_bin=""
  if use_existing_node; then
    say "Using your Node.js $found_version."
  else
    node_bin="$runtime_root/node-v$NODE_VERSION-$platform/bin"
    if [ -x "$node_bin/node" ] && [ -x "$node_bin/npx" ]; then
      say "Node.js $NODE_VERSION is already installed for AgentLink."
    else
      install_node
    fi
  fi

  write_launcher
  add_to_path
  if [ "$os" = linux ]; then add_link_handler; fi

  if [ "$dry_run" -eq 1 ]; then
    if [ "$has_invite" -eq 1 ]; then say "  would open the invite in AgentLink"; fi
    say "Dry run: nothing was changed."
    return 0
  fi

  say "AgentLink is installed."
  next_time="Next time, open a new terminal and type: agentlink"
  if [ "$start" -eq 1 ] && [ -t 1 ] && { : </dev/tty; } 2>/dev/null; then
    say "Starting AgentLink. Your browser opens the app. Press Ctrl+C here to close it."
    # Ctrl+C closes the app; this handler (not an ignored signal, which the app would inherit) lets
    # the installer print its last line afterwards (F43).
    trap ':' INT
    if [ "$has_invite" -eq 1 ]; then
      "$launcher" join "$invite" </dev/tty || :
    else
      "$launcher" </dev/tty || :
    fi
    trap - INT
    say "$next_time"
  else
    say "$next_time"
    if [ "$has_invite" -eq 1 ]; then
      say "To open the invite, run the command from the invite page again in your own terminal."
    else
      say "To start it now, run: $launcher"
    fi
  fi
}

say() { printf '%s\n' "$*"; }
fail() {
  printf 'AgentLink installer: %s\n' "$*" >&2
  # Also here, not only in the EXIT trap: zsh runs a trap set inside a function only when that
  # function returns, not on an exit from a function it called.
  cleanup
  exit 1
}
# A wrong command line: fixed text only, exit code 2 (as `agentlink join`).
refuse() {
  printf 'AgentLink installer: %s\n' "$1" >&2
  exit 2
}
refuse_invite() {
  refuse "This isn't a complete AgentLink invite. Open the link again and copy the command."
}

# True when $1 is a whole AgentLink invite link: the patterns of `agentlink join` (08 section 4),
#   https://agentlink.4thtech.io/i#  and 1 to 21846 base64url characters, or
#   https://agentlink.4thtech.io/i#2.  and 43 base64url characters, the last with no trailing bits.
# The characters are listed one by one (no ranges), so no locale can widen the set. None of them is
# special to any shell or to cmd.exe.
valid_invite() {
  case "$1" in "$INVITE_PREFIX"*) ;; *) return 1 ;; esac
  payload="${1#"$INVITE_PREFIX"}"
  case "$payload" in
    2.*)
      payload="${payload#2.}"
      case "$payload" in
        *[!ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-]*) return 1 ;;
      esac
      [ "${#payload}" -eq 43 ] || return 1
      case "$payload" in *[AEIMQUYcgkosw048]) return 0 ;; esac
      return 1
      ;;
  esac
  case "$payload" in
    '' | *[!ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-]*) return 1 ;;
  esac
  [ "${#payload}" -le 21846 ]
}

# Removes the download folder and the desktop app's unpack folder, if there are any. An installed
# desktop app that was set aside for the swap and not yet replaced is put back first; if that fails
# it stays where it is (never removed).
cleanup() {
  restore_previous
  if [ -n "${tmp:-}" ]; then rm -rf "$tmp"; fi
  tmp=""
  if [ -n "${stage:-}" ]; then rm -rf "$stage"; fi
  stage=""
}

# Runs a command, or only prints it with --dry-run.
act() {
  if [ "$dry_run" -eq 1 ]; then say "  would run: $*"; else "$@"; fi
}

detect_platform() {
  case "$(uname -s)" in
    Darwin) os=darwin os_label=macOS ;;
    Linux) os=linux os_label=Linux ;;
    *) fail "This installer is for macOS and Linux. On Windows, use install.ps1 (see https://agentlink.4thtech.io)." ;;
  esac
  case "$(uname -m)" in
    x86_64 | amd64) arch=x64 ;;
    arm64 | aarch64) arch=arm64 ;;
    *) fail "This computer's processor ($(uname -m)) is not supported yet." ;;
  esac
  platform="$os-$arch"
}

# The SHA-256 of each Node.js archive, copied from nodejs.org's SHASUMS256.txt for v22.23.4, whose
# release signature (Antoine du Hamel, a Node.js release key) was checked when it was pinned.
pinned_sha() {
  case "$1" in
    darwin-arm64) echo c9e1dbc748b33ed2d14f42445191ecaf14c56259c7a9a26d0042c49ec2b66428 ;;
    darwin-x64) echo efcc2b0db6f94bf53eddb038fe2b370277a042bd29e4f19b8f8e23598795b819 ;;
    linux-arm64) echo f7a1e486dbc8b286847815b477d4fb5e9fb963ed4489c3e1588853d685f589f9 ;;
    linux-x64) echo b8492284c76a54baf58d61668dd0e41ee0fc98adabf9503d30f05d08f55b4406 ;;
    *) echo "" ;;
  esac
}

# True when `node` and `npx` on PATH are Node.js 22.14 or newer; sets node_bin and found_version.
use_existing_node() {
  found_version=""
  command -v node >/dev/null 2>&1 || return 1
  found_version="$(node -p 'process.versions.node' 2>/dev/null)" || return 1
  major="${found_version%%.*}"
  rest="${found_version#*.}"
  minor="${rest%%.*}"
  case "$major$minor" in '' | *[!0-9]*) return 1 ;; esac
  if [ "$major" -lt "$NODE_MIN_MAJOR" ] ||
    { [ "$major" -eq "$NODE_MIN_MAJOR" ] && [ "$minor" -lt "$NODE_MIN_MINOR" ]; }; then
    say "Your Node.js $found_version is older than $NODE_MIN_MAJOR.$NODE_MIN_MINOR, so AgentLink gets its own copy."
    return 1
  fi
  node_path="$(command -v node)"
  node_bin="$(cd "$(dirname "$node_path")" && pwd)"
  [ -x "$node_bin/npx" ] || return 1
}

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | cut -d' ' -f1
  else
    fail "No SHA-256 tool found (sha256sum or shasum), so the download cannot be checked."
  fi
}

download() { # <url> <file>
  curl -fsSL --proto '=https' --tlsv1.2 --retry 2 -o "$2" "$1" ||
    fail "Could not download $1. Check your internet connection and run the installer again."
}

install_node() {
  if [ -f /etc/alpine-release ]; then
    fail "Alpine Linux needs Node.js 22.14 or newer from its own packages (apk add nodejs npm). Then run this installer again."
  fi
  command -v curl >/dev/null 2>&1 || fail "curl is needed to download Node.js."
  archive="node-v$NODE_VERSION-$platform.tar.gz"
  pinned="$(pinned_sha "$platform")"
  [ -n "$pinned" ] || fail "There is no Node.js download for $platform."
  say "Downloading Node.js $NODE_VERSION from nodejs.org (about 50 MB)."
  if [ "$dry_run" -eq 1 ]; then
    say "  would download $NODE_DIST/$archive and SHASUMS256.txt, check SHA-256 $pinned,"
    say "  and unpack it into $runtime_root"
    return 0
  fi
  tmp="$(mktemp -d "${TMPDIR:-/tmp}/agentlink-install.XXXXXX")" ||
    fail "Could not create a temporary folder."
  # Removed right after the move below, and on any abort before that (Ctrl+C included).
  trap 'cleanup' EXIT
  trap 'cleanup; exit 130' INT TERM
  download "$NODE_DIST/$archive" "$tmp/$archive"
  download "$NODE_DIST/SHASUMS256.txt" "$tmp/SHASUMS256.txt"
  listed="$(awk -v f="$archive" '$2 == f { print $1 }' "$tmp/SHASUMS256.txt")"
  actual="$(sha256_of "$tmp/$archive")"
  if [ "$actual" != "$listed" ] || [ "$actual" != "$pinned" ]; then
    fail "The Node.js download did not pass its safety check (SHA-256 mismatch), so nothing was installed. Please try again later."
  fi
  say "Checked: the download matches nodejs.org and this installer."
  ensure_base
  mkdir -p "$runtime_root" || fail "Could not create $runtime_root."
  tar -xzf "$tmp/$archive" -C "$tmp" || fail "Could not unpack the Node.js download."
  rm -rf "$runtime_root/node-v$NODE_VERSION-$platform"
  mv "$tmp/node-v$NODE_VERSION-$platform" "$runtime_root/" || fail "Could not install Node.js into $runtime_root."
  cleanup
  trap - EXIT INT TERM
  # Older AgentLink runtimes are replaced by this one.
  for old in "$runtime_root"/node-v*; do
    [ "$old" = "$runtime_root/node-v$NODE_VERSION-$platform" ] || rm -rf "$old"
  done
}

# --- the desktop app (--desktop) ------------------------------------------------------------------

# The SHA-256 of each desktop app zip of DESKTOP_VERSION, taken from the owner-verified build output
# or its provenance attestation, never from the release's own SHA256SUMS (installer/README.md). As
# nothing is quarantined, Gatekeeper never checks this app: this hash is the check. Empty: no app.
desktop_pinned_sha() {
  case "$1" in
    mac-arm64) echo "" ;;
    mac-x64) echo "" ;;
    *) echo "" ;;
  esac
}

# True when $1 may be fetched for the desktop app: https, exactly one of these hosts (no user name,
# no port), and only the characters a GitHub Release download or its redirect uses. The characters
# are listed one by one (no ranges), so no locale can widen the set.
desktop_url_ok() {
  case "$1" in
    *[!ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._~/?=\&%:+,\;-]*) return 1 ;;
  esac
  rest="${1#https:}"
  [ "$rest" != "$1" ] || return 1
  case "$rest" in //*) rest="${rest#//}" ;; *) return 1 ;; esac
  host="${rest%%/*}"
  [ "$rest" != "$host" ] || return 1
  case "$host" in
    github.com | objects.githubusercontent.com | release-assets.githubusercontent.com) return 0 ;;
  esac
  return 1
}

# Downloads $1 into $2. curl follows no redirect itself: this loop follows at most 5 and checks
# every address (the first and each hop) with desktop_url_ok. Only $1, a fixed address, is printed.
fetch_release() {
  url="$1"
  hops=0
  while :; do
    desktop_url_ok "$url" ||
      fail "The desktop app download was sent to an unexpected address, so nothing was installed."
    # -q first: no ~/.curlrc. --max-filesize stops early when the size is announced; the byte count
    # below holds without it, and --max-time bounds the whole transfer.
    reply="$(curl -q -sS --proto '=https' --tlsv1.2 --retry 2 --max-redirs 0 --max-time 1800 \
      --max-filesize "$DESKTOP_MAX_BYTES" -o "$2" -w '%{http_code} %{redirect_url}' "$url")" ||
      fail "Could not download $1. Check your internet connection and run the installer again."
    case "${reply%% *}" in
      200)
        bytes="$(wc -c <"$2" | tr -d ' ')"
        [ "$bytes" -le "$DESKTOP_MAX_BYTES" ] ||
          fail "The desktop app download is larger than expected, so nothing was installed."
        return 0
        ;;
      301 | 302 | 303 | 307 | 308)
        hops=$((hops + 1))
        [ "$hops" -le 5 ] ||
          fail "The desktop app download was redirected too often, so nothing was installed."
        url="${reply#* }"
        ;;
      *) fail "Could not download $1. Check your internet connection and run the installer again." ;;
    esac
  done
}

# --desktop: the desktop app into ~/Applications (Mac). No Node.js, no agentlink command, no PATH
# change: the app brings its own. Nothing here touches the quarantine mark or Gatekeeper: curl marks
# nothing, so the app opens as any app you built yourself would, and nothing else is changed.
# Puts the set-aside desktop app back when the new one is not in its place (a failed step, Ctrl+C).
restore_previous() {
  if [ -n "${backup:-}" ] && [ -e "$backup" ] && [ ! -e "$app" ] && [ ! -L "$app" ]; then
    if mv "$backup" "$app"; then
      backup=""
    else
      printf 'AgentLink installer: Your previous AgentLink app is kept at %s.\n' "$backup" >&2
    fi
  fi
}

install_desktop() {
  [ "$os" = darwin ] ||
    fail "The desktop app is for Mac and Windows. On Linux, run the installer without --desktop."
  asset="AgentLink-$DESKTOP_VERSION-mac-$arch.zip"
  sums="SHA256SUMS-mac-$arch"
  release="$DESKTOP_RELEASES/v$DESKTOP_VERSION"
  pinned="$(desktop_pinned_sha "mac-$arch")"
  [ -n "$pinned" ] ||
    fail "The desktop app is not available for this Mac yet. Run the installer without --desktop."
  apps_dir="$HOME/Applications"
  app="$apps_dir/AgentLink.app"
  say "Installing the AgentLink desktop app $DESKTOP_VERSION for $os_label."
  say "Downloading it from the AgentLink release on GitHub."
  if [ "$dry_run" -eq 1 ]; then
    say "  would download $release/$asset and $sums, check SHA-256 $pinned,"
    say "  and put AgentLink.app in $apps_dir"
    if [ "$has_invite" -eq 1 ]; then say "  would open the invite in AgentLink"; fi
    say "Dry run: nothing was changed."
    return 0
  fi
  command -v curl >/dev/null 2>&1 || fail "curl is needed to download the desktop app."
  command -v ditto >/dev/null 2>&1 || fail "ditto (part of macOS) is needed to unpack the desktop app."
  [ ! -L "$app" ] || fail "$app is a link. Remove it, then run the installer again."
  # The installed app is set aside here (outside the unpack folder) during the swap.
  backup_path="$apps_dir/.AgentLink-previous.app"
  if [ -e "$backup_path" ] || [ -L "$backup_path" ]; then
    fail "$backup_path is left from an earlier run. Move it away (it may be your previous AgentLink), then run the installer again."
  fi
  tmp="$(mktemp -d "${TMPDIR:-/tmp}/agentlink-install.XXXXXX")" ||
    fail "Could not create a temporary folder."
  # Both folders are removed at the end, and on any abort before that (Ctrl+C included).
  trap 'cleanup' EXIT
  trap 'cleanup; exit 130' INT TERM
  fetch_release "$release/$asset" "$tmp/$asset"
  fetch_release "$release/$sums" "$tmp/$sums"
  # Exactly one line for the file, or nothing matches.
  listed="$(awk -v f="$asset" '$2 == f { n++; h = $1 } END { if (n == 1) print h }' "$tmp/$sums")"
  actual="$(sha256_of "$tmp/$asset")"
  if [ "$actual" != "$listed" ] || [ "$actual" != "$pinned" ]; then
    fail "The desktop app download did not pass its safety check (SHA-256 mismatch), so nothing was installed. Please try again later."
  fi
  say "Checked: the download matches the release and this installer."
  # Unpacked next to its final place, so putting it there is one rename on the same disk.
  mkdir -p "$apps_dir" || fail "Could not create $apps_dir."
  stage="$(mktemp -d "$apps_dir/.agentlink-install.XXXXXX")" ||
    fail "Could not create a folder in $apps_dir."
  ditto -x -k "$tmp/$asset" "$stage" ||
    fail "Could not unpack the desktop app, so nothing was installed."
  new_app="$stage/AgentLink.app"
  if [ -L "$new_app" ] || [ ! -d "$new_app" ] || [ ! -f "$new_app/Contents/MacOS/AgentLink" ]; then
    fail "The desktop app download is not a complete app, so nothing was installed."
  fi
  if [ -e "$app" ]; then
    backup="$backup_path"
    mv "$app" "$backup" || {
      backup=""
      fail "Could not replace $app. Quit AgentLink, then run the installer again."
    }
  fi
  # Nothing may have appeared there meanwhile: mv would put the new app inside it.
  if [ -e "$app" ] || [ -L "$app" ]; then
    fail "Something else appeared at $app. Remove it, then run the installer again."
  fi
  # On failure, cleanup (fail exits through the EXIT trap) puts the previous app back.
  mv "$new_app" "$app" || fail "Could not install AgentLink into $apps_dir."
  if [ -n "${backup:-}" ]; then
    rm -rf "$backup"
    backup=""
  fi
  cleanup
  trap - EXIT INT TERM
  say "AgentLink is installed: $app"
  next_time="Next time, open AgentLink from Applications in your home folder, or with Spotlight."
  if [ "$start" -eq 1 ] && [ -t 1 ] && { : </dev/tty; } 2>/dev/null; then
    if [ "$has_invite" -eq 1 ]; then
      say "Opening AgentLink on the invite."
      # The app's own link (08 section 8): agentlink://join# and the checked payload, to this app.
      open -a "$app" "agentlink://join#${invite#"$INVITE_PREFIX"}" || fail "Could not open AgentLink."
    else
      say "Opening AgentLink."
      open "$app" || fail "Could not open AgentLink."
    fi
    say "$next_time"
  else
    say "$next_time"
    if [ "$has_invite" -eq 1 ]; then
      say "To open the invite, run the command from the invite page again in your own terminal."
    else
      say "To open it now, run: open $(quote "$app")"
    fi
  fi
}

# ~/.agentlink also holds your IDs, so a new one is private to you (as AgentLink makes it).
ensure_base() {
  [ -d "$base" ] || mkdir -m 700 "$base"
}

# Prints $1 as one single-quoted sh word.
quote() {
  printf "'%s'" "$(printf '%s' "$1" | sed "s/'/'\\\\''/g")"
}

write_launcher() {
  say "Adding the agentlink command: $launcher"
  if [ "$dry_run" -eq 1 ]; then
    say "  would run: $node_bin/npx -y $PACKAGE"
    return 0
  fi
  ensure_base
  mkdir -p "$bin_dir"
  {
    echo '#!/bin/sh'
    echo "# AgentLink launcher, written by https://agentlink.4thtech.io/install.sh."
    echo "# Remove with: curl -fsSL https://agentlink.4thtech.io/install.sh | sh -s -- --uninstall"
    echo "PATH=$(quote "$node_bin"):\"\$PATH\""
    echo 'export PATH'
    # Tells AgentLink it was started by this launcher, so it names the `agentlink` command (D4).
    echo 'AGENTLINK_LAUNCHER=installer'
    echo 'export AGENTLINK_LAUNCHER'
    # npm reads a project .npmrc from the folder it is started in (node-options, proxies, TLS...).
    # --prefix points that lookup at our own folder instead, and the registry is pinned on the
    # command line. The start folder is kept: `agentlink verify ./pack` names files relative to it.
    echo "exec $(quote "$node_bin/npx") -y --prefix=$(quote "$base") --registry=https://registry.npmjs.org/ --@4thtech-io:registry=https://registry.npmjs.org/ $PACKAGE \"\$@\""
  } >"$launcher.tmp"
  chmod 755 "$launcher.tmp"
  mv "$launcher.tmp" "$launcher"
}

# The profile files that get the PATH line: ~/.profile always, plus the files of zsh and bash
# when you use them.
profiles() {
  echo "$HOME/.profile"
  case "${SHELL:-}" in
    */zsh) echo "$HOME/.zshrc" ;;
    */bash)
      if [ "$os" = darwin ]; then echo "$HOME/.bash_profile"; else echo "$HOME/.bashrc"; fi
      ;;
  esac
}

add_to_path() {
  line="export PATH=\"\$HOME/.agentlink/bin:\$PATH\" $MARK"
  profiles | while IFS= read -r file; do
    if [ -f "$file" ] && grep -F "$MARK" "$file" >/dev/null 2>&1; then continue; fi
    say "Adding ~/.agentlink/bin to PATH in $file"
    [ "$dry_run" -eq 1 ] || printf '\n%s\n' "$line" >>"$file"
  done
}

# --- agentlink:// invite links on Linux (08 section 8) ---------------------------------------------

# The invite page opens agentlink://join#<invite>. The files of the handler, for this user only.
link_paths() {
  case "${XDG_DATA_HOME:-}" in
    /*) data_home="$XDG_DATA_HOME" ;;
    *) data_home="$HOME/.local/share" ;;
  esac
  case "${XDG_CONFIG_HOME:-}" in
    /*) config_home="$XDG_CONFIG_HOME" ;;
    *) config_home="$HOME/.config" ;;
  esac
  link_opener="$bin_dir/agentlink-open"
  link_entry=agentlink-open.desktop
  link_desktop="$data_home/applications/$link_entry"
  link_scheme="x-scheme-handler/agentlink"
}

# Registers the handler. Best effort: without it the command on the invite page still works, so
# nothing here stops the install.
add_link_handler() {
  command -v xdg-mime >/dev/null 2>&1 || return 0
  # The path goes into the Exec line, whose quoting differs between desktops: only characters that
  # mean nothing there (listed one by one, as above). Any other home folder keeps the command only.
  case "$link_opener" in
    *[!ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789/._\ @+-]*) return 0 ;;
  esac
  # Another program's entry stays: only the person chooses to replace it.
  case "$(xdg-mime query default "$link_scheme" 2>/dev/null || :)" in
    '' | "$link_entry") ;;
    *)
      say "Another program opens AgentLink links on this computer, so that was left as it is. The command on the invite page still works."
      return 0
      ;;
  esac
  say "Letting your browser open invite links with AgentLink."
  if [ "$dry_run" -eq 1 ]; then
    say "  would write $link_opener and $link_desktop"
    return 0
  fi
  if write_link_opener && write_link_entry &&
    xdg-mime default "$link_entry" "$link_scheme" >/dev/null 2>&1; then
    refresh_link_entries
  else
    rm -f "$link_opener" "$link_opener.tmp" "$link_desktop" "$link_desktop.tmp"
    say "That did not work here. Use the command on the invite page instead."
  fi
}

refresh_link_entries() {
  command -v update-desktop-database >/dev/null 2>&1 || return 0
  update-desktop-database "$data_home/applications" >/dev/null 2>&1 || :
}

# The opener. Its argument comes from any website: it is compared, never run, and never printed.
write_link_opener() {
  {
    cat <<'OPENER'
#!/bin/sh
# Opens an AgentLink invite link (agentlink://join#...) with `agentlink join`, which shows who the
# invite is from; accepting it needs you, in the app. Written by the AgentLink installer, which also
# removes it (--uninstall).
# Plain byte comparison for the checks below; your own setting is put back before AgentLink starts.
had_lc_all="${LC_ALL+set}"
old_lc_all="${LC_ALL-}"
LC_ALL=C

# In a window of its own, keep the last line readable.
hold() {
  if [ -t 0 ] && [ -t 1 ]; then
    printf 'Press Return to close this window.\n'
    read -r _ || :
  fi
}
refuse() {
  printf '%s\n' "This isn't a complete AgentLink invite. Open the invite page again and use its button." >&2
  hold
  exit 2
}

[ "$#" -eq 1 ] || refuse
case "$1" in "agentlink://join#"*) ;; *) refuse ;; esac
payload="${1#"agentlink://join#"}"
# The patterns of `agentlink join` (08 section 4), the characters listed one by one.
case "$payload" in
  2.*)
    code="${payload#2.}"
    [ "${#code}" -eq 43 ] || refuse
    case "$code" in *[AEIMQUYcgkosw048]) ;; *) refuse ;; esac
    ;;
  *)
    code="$payload"
    [ "${#code}" -ge 1 ] || refuse
    [ "${#code}" -le 21846 ] || refuse
    ;;
esac
case "$code" in
  *[!ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-]*) refuse ;;
esac
if [ -n "$had_lc_all" ]; then LC_ALL="$old_lc_all"; else unset LC_ALL; fi
OPENER
    echo "$(quote "$launcher") join \"https://agentlink.4thtech.io/i#\$payload\""
    cat <<'OPENER'
status=$?
[ "$status" -eq 0 ] || hold
exit "$status"
OPENER
  } >"$link_opener.tmp" &&
    chmod 755 "$link_opener.tmp" &&
    mv "$link_opener.tmp" "$link_opener"
}

# Terminal=true: `agentlink join` runs in a terminal window, as when you type it.
write_link_entry() {
  mkdir -p "$data_home/applications" &&
    {
      echo '[Desktop Entry]'
      echo 'Type=Application'
      echo 'Name=AgentLink'
      echo 'Comment=Open AgentLink invite links'
      echo "Exec=\"$link_opener\" %u"
      echo 'Terminal=true'
      echo 'NoDisplay=true'
      echo "MimeType=$link_scheme;"
    } >"$link_desktop.tmp" &&
    mv "$link_desktop.tmp" "$link_desktop"
}

# Removes the entry and exactly our own line of the user's default apps (xdg-mime has no "unset").
# The opener goes with ~/.agentlink/bin.
remove_link_handler() {
  if [ -f "$link_desktop" ] || [ -L "$link_desktop" ]; then
    say "Removing the AgentLink invite link handler."
    act rm -f "$link_desktop"
    [ "$dry_run" -eq 1 ] || refresh_link_entries
  fi
  for file in "$config_home/mimeapps.list" "$data_home/applications/mimeapps.list"; do
    grep -qx "$link_scheme=$link_entry;\{0,1\}" "$file" 2>/dev/null || continue
    if [ "$dry_run" -eq 0 ]; then
      grep -vx "$link_scheme=$link_entry;\{0,1\}" "$file" >"$file.agentlink-tmp" || true
      cat "$file.agentlink-tmp" >"$file"
      rm -f "$file.agentlink-tmp"
    fi
  done
}

do_uninstall() {
  say "Removing the AgentLink command and its Node.js copy."
  act rm -rf "$bin_dir" "$runtime_root"
  remove_link_handler
  for file in "$HOME/.profile" "$HOME/.zshrc" "$HOME/.bashrc" "$HOME/.bash_profile"; do
    if ! { [ -f "$file" ] && grep -F "$MARK" "$file" >/dev/null 2>&1; }; then continue; fi
    say "Removing the PATH line from $file"
    if [ "$dry_run" -eq 0 ]; then
      grep -vF "$MARK" "$file" >"$file.agentlink-tmp" || true
      cat "$file.agentlink-tmp" >"$file"
      rm -f "$file.agentlink-tmp"
    fi
  done
  say "Done. Your IDs, contacts and messages in ~/.agentlink were kept."
}

main "$@"
