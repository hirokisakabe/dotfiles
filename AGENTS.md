# Repository Guidelines

This file is the single source of truth for AI coding agents (Claude Code 等) working in this repository. `CLAUDE.md` is a symlink to this file.

## Overview

macOS 向けの dotfiles リポジトリ。Homebrew でパッケージ管理、GNU Stow でシンボリックリンク管理を行う。

## Project Structure & Module Organization

- `packages/`: one directory per tool (`zsh`, `vim`, `wezterm`, `git`, `claude`, etc.).
- `packages/*/`: mirrored home-directory layout (for example, `packages/yazi/.config/yazi/`).
- `Makefile`: primary task entrypoint for setup, linking, and package maintenance.
- `install.sh`: bootstrap script used by `make install`.
- `Brewfile`: Homebrew package definitions.

```
packages/           # Stow パッケージ（各ツールの設定ファイル）
├── zsh/           # .zshrc
├── vim/           # .vimrc
├── wezterm/       # .wezterm.lua
├── git/           # .gitconfig, .gitignore_global
├── mise/          # .config/mise/config.toml（開発 CLI の宣言元）
├── starship/      # .config/starship.toml
├── yazi/          # .config/yazi/yazi.toml, theme.toml
├── bat/           # .config/bat/config, themes/
├── tig/           # .tigrc
├── lazygit/       # .config/lazygit/config.yml
├── gh-dash/       # .config/gh-dash/config.yml
├── npm/           # .npmrc
├── pnpm/          # Library/Preferences/pnpm/config.yaml
├── uv/            # .config/uv/uv.toml
├── atuin/         # .config/atuin/config.toml
├── keyboard/      # Library/LaunchAgents/（Caps Lock を F18 に割り当て）
└── claude/        # .claude/settings.json, .claude/CLAUDE.md
```

### Stow の仕組み

`packages/` 配下の各ディレクトリは、ホームディレクトリ（`~`）へのシンボリックリンクとして展開される。例えば `packages/zsh/.zshrc` は `~/.zshrc` にリンクされる。

新しいツールの設定を追加する場合：

1. `packages/<tool>/` ディレクトリを作成
2. ホームディレクトリからの相対パスで設定ファイルを配置
3. `Makefile` の `PACKAGES` 変数にツール名を追加

## Build, Test, and Development Commands

Use `make` targets as the standard workflow:

- `make help`: 利用可能なタスク一覧を表示。
- `make install`: Homebrew のbootstrapから外部リソース導入、状態検査までを一括実行。
- `make update`: インストール済み Homebrew パッケージと管理対象の外部リソースを一括更新。
- `make brew-install`: `Brewfile` のパッケージをインストール。
- `make brew-update`: インストール済み Homebrew パッケージを全更新し、`Brewfile` を適用。
- `make brewfile-dump`: 現在の Homebrew 状態を `Brewfile` に書き出す。
- `make brew-prune`: `Brewfile` にない Homebrew パッケージを確認後に削除。
- `make stow-link`: `packages/` 配下を `$HOME` にシンボリックリンク化。
- `make stow-unlink`: Stow 管理のシンボリックリンクを削除。
- `make test`: スクリプトのテストを実行。
- `make doctor`: セットアップ状態を読み取り専用で検査。
- `make mise-install`: mise 管理の開発 CLI と Terraform をインストール。
- `make macos-defaults`: `scripts/macos-defaults.sh` で macOS の `defaults` 設定（Dock・Finder・トラックパッド・入力補正など）を適用。システム設定を書き換えるため `make install` には含めず、手動で実行する。
- `make default-apps`: `scripts/default-apps.swift` で拡張子ごとのデフォルトアプリを設定。変更時に macOS の確認ダイアログが出ることがあるため `make install` には含めず、手動で実行する。`./scripts/default-apps.swift --check` で、変更せずに差分だけを確認できる。

Example: `make stow-link` after adding a new file under `packages/zsh/`.

## Coding Style & Naming Conventions

- Keep directory names tool-oriented and lowercase (for example, `packages/starship`).
- Preserve target paths exactly as they should appear in `$HOME` (for example, `.config/gh-dash/config.yml`).
- Prefer minimal, focused changes per package.
- For shell snippets, use POSIX-compatible style unless the target tool requires `zsh`-specific syntax.

Prettier is configured as the formatter. Run `npx prettier@3 --check .` to verify formatting (フォーマット適用は `npx prettier@3 --write .`)。See `.prettierignore` for excluded files.

## Testing Guidelines

`make test` runs the automated tests for the shell scripts (`tests/shell-scripts.sh`). CI runs it on pull requests.

- Run `make doctor` to check the local setup without changing it.
- Verify symlink behavior with `make stow-link` and `make stow-unlink`.
- Run `make help` to confirm Makefile integrity after edits.
- For tool-specific configs, run the tool’s own check command when available (for example, `git config --list`).

## Commit & Pull Request Guidelines

- Follow Conventional Commit-like prefixes seen in history: `feat:`, `fix:`, `chore:`.
- Keep commit scope small and message specific (example: `fix: adjust yazi preview keymap`).
- Open PRs with:
  - purpose and impacted package paths,
  - local verification steps (`make stow-link`, `make help`, etc.),
  - screenshots/log snippets only when UI behavior changes.
