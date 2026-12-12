#!/usr/bin/env bash
# Übersicht の widgets フォルダを dotfiles の ubersicht/widgets へリンクする。
# Übersicht はシンボリックリンクのウィジェットファイルを読み込まないため、
# Stow でファイル単位にリンクせず、widgets フォルダごとリンクする。

set -euo pipefail

source_dir=$1
widgets_dir="$HOME/Library/Application Support/Übersicht/widgets"

[ -d "$source_dir" ] || {
  printf 'リンク元のフォルダがありません: %s\n' "$source_dir" >&2
  exit 1
}

if [ -L "$widgets_dir" ]; then
  current=$(readlink "$widgets_dir")
  if [ "$current" = "$source_dir" ]; then
    printf 'リンク済みです: %s -> %s\n' "$widgets_dir" "$source_dir"
    exit 0
  fi
  printf '管理外のリンクがあります: %s -> %s\n' "$widgets_dir" "$current" >&2
  exit 1
fi

if [ -e "$widgets_dir" ]; then
  backup="$widgets_dir.backup.$(date +%Y%m%d%H%M%S)"
  mv "$widgets_dir" "$backup"
  printf '既存の widgets フォルダを退避しました: %s\n' "$backup"
fi

mkdir -p "$(dirname "$widgets_dir")"
ln -s "$source_dir" "$widgets_dir"
printf 'リンクしました: %s -> %s\n' "$widgets_dir" "$source_dir"
