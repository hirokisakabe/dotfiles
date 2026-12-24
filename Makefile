.DEFAULT_GOAL := help

PACKAGES := zsh vim wezterm git starship yazi bat tig lazygit claude gh-dash mise npm pnpm uv atuin keyboard

# owner/repo:skill-name または owner/repo:path/to/skill で指定する。
AGENT_SKILLS := \
	hirokisakabe/issuekit:acceptance-check \
	hirokisakabe/issuekit:cross-review \
	hirokisakabe/issuekit:issue-create \
	hirokisakabe/issuekit:issue-discover \
	hirokisakabe/issuekit:issue-dispatch \
	hirokisakabe/issuekit:issue-implement \
	hirokisakabe/issuekit:issue-investigate \
	hirokisakabe/issuekit:issue-pick \
	hirokisakabe/issuekit:issue-refine \
	hirokisakabe/issuekit:worktree-start \
	anthropics/skills:frontend-design \
	anthropics/skills:skill-creator \
	jakubkrehel/make-interfaces-feel-better:make-interfaces-feel-better \
	Owl-Listener/designer-skills:visual-critique/skills/critique-affordance \
	Owl-Listener/designer-skills:visual-critique/skills/critique-composition \
	Owl-Listener/designer-skills:visual-critique/skills/critique-information-density \
	Owl-Listener/designer-skills:visual-critique/skills/critique-visual-hierarchy \
	Owl-Listener/designer-skills:designer-toolkit/skills/ux-writing \
	vercel-labs/agent-browser:agent-browser \
	coji/natural-japanese:natural-japanese

# skillの正本は共通ディレクトリ。Claudeはsymlink経由で参照する。
AGENT_SKILLS_DIR ?= $(HOME)/.agents/skills
CLAUDE_SKILLS_DIR ?= $(HOME)/.claude/skills

.PHONY: help test install _install update doctor \
	brew-install brew-update brewfile-dump brew-prune \
	stow-link stow-unlink _clean-legacy-claude-skills-stow ubersicht-link \
	macos-defaults \
	mise-install skills-install skills-update \
	gh-extensions-install gh-extensions-update \
	gitalias-install gitalias-update \
	vim-plugins-install vim-plugins-update bat-cache-build

help: ## 利用可能なタスク一覧を表示
	@awk 'BEGIN {FS = ":.*## "; count = 0} /^[a-zA-Z][a-zA-Z0-9_-]*:.*## / {names[count] = $$1; descriptions[count] = $$2; if (length($$1) > width) width = length($$1); count++} END {for (i = 0; i < count; i++) printf "\033[36m%-*s\033[0m %s\n", width + 2, names[i], descriptions[i]}' $(MAKEFILE_LIST)

test: ## スクリプトのテストを実行
	./tests/shell-scripts.sh

install: ## dotfiles 環境を初回セットアップ
	./install.sh

_install:
	$(MAKE) brew-install
	$(MAKE) stow-link
	$(MAKE) ubersicht-link
	$(MAKE) mise-install
	$(MAKE) skills-install
	$(MAKE) gh-extensions-install
	$(MAKE) gitalias-install
	$(MAKE) vim-plugins-install
	$(MAKE) bat-cache-build
	$(MAKE) doctor

update: ## インストール済み Homebrew パッケージと管理対象の外部リソースを更新
	$(MAKE) brew-update
	$(MAKE) skills-update
	$(MAKE) gh-extensions-update
	$(MAKE) gitalias-update
	$(MAKE) vim-plugins-update
	$(MAKE) bat-cache-build

brew-install: ## Brewfile のパッケージをインストール
	brew bundle install --file=Brewfile

brew-update: ## インストール済み Homebrew パッケージを全更新し Brewfile を適用
	brew update
	brew upgrade --no-ask
	brew bundle install --file=Brewfile

brewfile-dump: ## 現在の Homebrew 状態を Brewfile に書き出し
	brew bundle dump --force --file=Brewfile

brew-prune: ## Brewfile にない Homebrew パッケージを確認後に削除
	@output=$$(brew bundle cleanup --file=Brewfile 2>&1); cleanup_status=$$?; \
	printf '%s\n' "$$output"; \
	if [ "$$cleanup_status" -eq 0 ]; then \
		exit 0; \
	fi; \
	if ! printf '%s\n' "$$output" | grep -Fq 'Run `brew bundle cleanup --force`'; then \
		exit "$$cleanup_status"; \
	fi; \
	printf '\nBrewfile にないパッケージを削除しますか? [y/N] '; \
	read -r answer; \
	case "$$answer" in \
		y|Y) brew bundle cleanup --force --file=Brewfile ;; \
		*) printf '%s\n' "削除を中止しました。" ;; \
	esac

stow-link: ## packages 配下をホームディレクトリへリンク
	$(MAKE) _clean-legacy-claude-skills-stow
	cd packages && stow -v --no-folding -t "$$HOME" $(PACKAGES)

stow-unlink: ## Stow 管理のシンボリックリンクを削除
	$(MAKE) _clean-legacy-claude-skills-stow
	cd packages && stow -v --no-folding -D -t "$$HOME" $(PACKAGES)

_clean-legacy-claude-skills-stow:
	@if [ -L "$$HOME/.claude/skills" ]; then \
		target=$$(readlink "$$HOME/.claude/skills"); \
		case "$$target" in *packages/claude-skills/.claude/skills*) rm -f "$$HOME/.claude/skills" ;; esac; \
	fi
	@if [ -d "$$HOME/.claude/skills" ]; then \
		find "$$HOME/.claude/skills" -type l -print 2>/dev/null | while IFS= read -r link; do \
			target=$$(readlink "$$link"); \
			case "$$target" in *packages/claude-skills/.claude/skills/*) rm -f "$$link" ;; esac; \
		done; \
	fi

ubersicht-link: ## Übersicht の widgets フォルダを ubersicht/widgets へリンク
	./scripts/ubersicht-link.sh "$(CURDIR)/ubersicht/widgets"

macos-defaults: ## macOS の defaults 設定を適用（システム設定を書き換えるため手動で実行）
	./scripts/macos-defaults.sh

mise-install: ## mise 管理の開発ツールをインストール
	mise install

skills-install: ## 管理対象の agent skill をインストール
	@AGENT_SKILLS_DIR="$(AGENT_SKILLS_DIR)" \
	CLAUDE_SKILLS_DIR="$(CLAUDE_SKILLS_DIR)" \
		./scripts/skills-install.sh $(AGENT_SKILLS)

skills-update: ## インストール済みの agent skill を更新
	gh skill update --all --dir "$(AGENT_SKILLS_DIR)"

gh-extensions-install: ## 管理対象の GitHub CLI 拡張をインストール
	gh extension install dlvhdr/gh-dash --force
	gh extension install babarot/gh-infra --force

gh-extensions-update: ## インストール済みの GitHub CLI 拡張を更新
	gh extension upgrade --all

gitalias-install: ## GitAlias をインストール
	mkdir -p "$$HOME/.git-extensions"
	@tmp_file=$$(mktemp "$$HOME/.git-extensions/gitalias.txt.XXXXXX"); \
	trap 'rm -f "$$tmp_file"' EXIT HUP INT TERM; \
	curl -fsSL https://raw.githubusercontent.com/GitAlias/gitalias/main/gitalias.txt -o "$$tmp_file"; \
	mv "$$tmp_file" "$$HOME/.git-extensions/gitalias.txt"

gitalias-update: gitalias-install ## GitAlias を更新

vim-plugins-install: ## 管理対象の Vim プラグインをインストール
	@if [ ! -d "$$HOME/.vim/pack/themes/start/catppuccin" ]; then \
		mkdir -p "$$HOME/.vim/pack/themes/start"; \
		git clone --depth 1 https://github.com/catppuccin/vim.git "$$HOME/.vim/pack/themes/start/catppuccin"; \
	fi

vim-plugins-update: vim-plugins-install ## 管理対象の Vim プラグインを更新
	git -C "$$HOME/.vim/pack/themes/start/catppuccin" pull --ff-only

bat-cache-build: ## bat のテーマキャッシュを再構築
	bat cache --build

doctor: ## dotfiles のセットアップ状態を読み取り専用で検査
	@./scripts/doctor.sh $(PACKAGES)
