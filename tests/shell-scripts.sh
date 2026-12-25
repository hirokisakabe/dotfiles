#!/usr/bin/env bash

set -euo pipefail

repo_root=$(cd "$(dirname "$0")/.." && pwd)
test_root=$(mktemp -d)
trap 'rm -rf "$test_root"' EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
bin_dir="$test_root/bin"
mkdir -p "$bin_dir"

fail() {
  printf 'FAIL: %s\n' "$1" >&2
  exit 1
}

assert_contains() {
  case "$1" in *"$2"*) ;; *) fail "expected output to contain: $2" ;; esac
}

test_claude_presence() {
  local script presence_bin output
  script="$repo_root/packages/claude/.claude/presence.sh"
  presence_bin="$test_root/presence-bin"
  mkdir -p "$presence_bin"
  cat >"$presence_bin/ioreg" <<'EOF'
#!/usr/bin/env bash
case "$*" in
  *HIDIdleTime*) [ -z "${FAKE_IDLE:-}" ] || echo "  |   \"HIDIdleTime\" = ${FAKE_IDLE}000000000" ;;
  *) echo "    \"IOConsoleLocked\" = ${FAKE_LOCKED:-No}" ;;
esac
EOF
  chmod +x "$presence_bin/ioreg"

  output=$(FAKE_IDLE=299 PATH="$presence_bin:$PATH" "$script" hook)
  [ -z "$output" ] || fail 'presence hook should stay silent while the user is present'
  output=$(PATH="$presence_bin:$PATH" "$script" hook)
  [ -z "$output" ] || fail 'presence hook should stay silent when idle time is unavailable'
  output=$(FAKE_IDLE=300 PATH="$presence_bin:$PATH" "$script" hook)
  printf '%s' "$output" | python3 -m json.tool >/dev/null || fail 'presence hook should print valid JSON'
  assert_contains "$output" '"permissionDecision":"deny"'
  output=$(FAKE_IDLE=0 FAKE_LOCKED=Yes PATH="$presence_bin:$PATH" "$script" hook)
  assert_contains "$output" '画面がロックされています'
}

test_skills_install() {
  local home output
  home="$test_root/skills-home"
  cat >"$bin_dir/gh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
repository=$3
skill_source=$4
skill=${skill_source##*/}
directory=$6
case "$skill_source" in
  */*) skill_path="$skill_source" ;;
  *) skill_path="skills/$skill_source" ;;
esac
mkdir -p "$directory/$skill"
cat >"$directory/$skill/SKILL.md" <<SKILL
---
metadata:
    github-repo: https://github.com/$repository
    github-path: $skill_path
    github-tree-sha: 0123456789abcdef0123456789abcdef01234567
---
SKILL
EOF
  chmod +x "$bin_dir/gh"

  make -s -C "$repo_root" skills-install \
    HOME="$home" PATH="$bin_dir:$PATH" \
    AGENT_SKILLS='owner/repo:example owner/repo:collection/skills/nested-example' \
    AGENT_SKILLS_DIR="$home/.agents/skills" \
    CLAUDE_SKILLS_DIR="$home/.claude/skills"
  [ -f "$home/.agents/skills/example/SKILL.md" ] || fail 'skill was not installed'
  [ -f "$home/.agents/skills/nested-example/SKILL.md" ] || fail 'nested skill was not installed'
  [ -L "$home/.claude/skills/example" ] || fail 'Claude skill link was not created'
  [ -L "$home/.claude/skills/nested-example" ] || fail 'nested Claude skill link was not created'

  HOME="$home" PATH="$bin_dir:$PATH" \
    AGENT_SKILLS_DIR="$home/.agents/skills" \
    CLAUDE_SKILLS_DIR="$home/.claude/skills" \
    "$repo_root/scripts/skills-install.sh" owner/repo:collection/skills/nested-example

  mkdir -p "$home/.agents/skills/unmanaged"
  printf 'unmanaged\n' >"$home/.agents/skills/unmanaged/SKILL.md"
  if output=$(HOME="$home" PATH="$bin_dir:$PATH" \
    AGENT_SKILLS_DIR="$home/.agents/skills" \
    CLAUDE_SKILLS_DIR="$home/.claude/skills" \
    "$repo_root/scripts/skills-install.sh" owner/repo:unmanaged 2>&1); then
    fail 'unmanaged skill collision was accepted'
  fi
  assert_contains "$output" '管理外の既存 skill と競合しています'
}

write_doctor_mocks() {
  local command
  for command in brew zsh mise; do
    cat >"$bin_dir/$command" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
    chmod +x "$bin_dir/$command"
  done
  cat >"$bin_dir/bat" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' Iceberg
EOF
  cat >"$bin_dir/gh" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' 'dlvhdr/gh-dash' 'babarot/gh-infra'
EOF
  cat >"$bin_dir/stow" <<'EOF'
#!/usr/bin/env bash
[ "${STOW_CHANGES-}" != 1 ] || printf '%s\n' 'LINK: .example'
EOF
  chmod +x "$bin_dir/bat" "$bin_dir/gh" "$bin_dir/stow"
}

test_doctor() {
  local home output
  home="$test_root/doctor-home"
  mkdir -p "$home/.git-extensions" "$home/.vim/pack/themes/start/catppuccin"
  : >"$home/.git-extensions/gitalias.txt"
  mkdir -p "$home/Library/Application Support/Übersicht"
  ln -s "$repo_root/ubersicht/widgets" "$home/Library/Application Support/Übersicht/widgets"
  write_doctor_mocks

  output=$(make -s -C "$repo_root" doctor HOME="$home" PATH="$bin_dir:$PATH" PACKAGES=zsh)
  assert_contains "$output" 'All checks passed.'
  if output=$(cd "$repo_root" && HOME="$home" PATH="$bin_dir:$PATH" STOW_CHANGES=1 ./scripts/doctor.sh zsh 2>&1); then
    fail 'doctor accepted pending Stow changes'
  fi
  assert_contains "$output" '[FAIL] Stow links'
}

test_ubersicht_link() {
  local home source widgets output backup
  home="$test_root/ubersicht-home"
  source="$test_root/ubersicht-source"
  widgets="$home/Library/Application Support/Übersicht/widgets"
  mkdir -p "$source" "$widgets"
  printf 'existing\n' >"$widgets/existing.jsx"

  HOME="$home" "$repo_root/scripts/ubersicht-link.sh" "$source" >/dev/null
  [ "$(readlink "$widgets")" = "$source" ] || fail 'widgets folder was not linked'
  backup=$(find "$home/Library/Application Support/Übersicht" -maxdepth 1 -name 'widgets.backup.*' -print -quit)
  [ -f "$backup/existing.jsx" ] || fail 'existing widgets folder was not backed up'

  output=$(HOME="$home" "$repo_root/scripts/ubersicht-link.sh" "$source")
  assert_contains "$output" 'リンク済みです'

  rm "$widgets"
  ln -s "$test_root" "$widgets"
  if output=$(HOME="$home" "$repo_root/scripts/ubersicht-link.sh" "$source" 2>&1); then
    fail 'unmanaged widgets link was replaced'
  fi
  assert_contains "$output" '管理外のリンクがあります'
}

test_macos_defaults() {
  local log output
  log="$test_root/macos-defaults.log"
  cat >"$bin_dir/defaults" <<'EOF'
#!/usr/bin/env bash
printf 'defaults %s\n' "$*" >>"$MACOS_DEFAULTS_LOG"
EOF
  cat >"$bin_dir/killall" <<'EOF'
#!/usr/bin/env bash
printf 'killall %s\n' "$*" >>"$MACOS_DEFAULTS_LOG"
EOF
  chmod +x "$bin_dir/defaults" "$bin_dir/killall"

  output=$(PATH="$bin_dir:$PATH" MACOS_DEFAULTS_LOG="$log" "$repo_root/scripts/macos-defaults.sh")
  assert_contains "$output" 'macOS の defaults 設定を適用しました'
  output=$(cat "$log")
  assert_contains "$output" 'defaults write com.apple.dock autohide -bool true'
  assert_contains "$output" 'defaults -currentHost write NSGlobalDomain com.apple.mouse.tapBehavior -int 1'
  assert_contains "$output" 'defaults write com.apple.controlcenter NSStatusItem Visible Battery -bool false'
  assert_contains "$output" 'killall SystemUIServer'
  rm -f "$bin_dir/defaults" "$bin_dir/killall"
}

test_claude_presence
test_skills_install
test_doctor
test_macos_defaults
test_ubersicht_link
printf 'All shell script tests passed.\n'
