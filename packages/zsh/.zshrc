eval "$(/opt/homebrew/bin/brew shellenv)"
export HOMEBREW_NO_ANALYTICS=1
export HOMEBREW_NO_INSECURE_REDIRECT=1
export PATH="$HOME/.local/bin:$PATH"

fpath+=("/opt/homebrew/share/zsh/site-functions")

function set_win_title() {
    echo -ne "\033]0; $(basename "$PWD") \007"
}
precmd_functions+=(set_win_title)

# OSC 7: ディレクトリ変更時にターミナルへ通知（WezTermの新しいタブ/ペインでcwdを引き継ぐため）
function notify_cwd() {
    printf '\e]7;file://%s%s\e\\' "${HOST}" "${PWD}"
}
chpwd_functions+=(notify_cwd)

autoload -U compinit
compinit

HISTSIZE=10000
SAVEHIST=10000
HISTFILE=~/.zsh_history

setopt share_history
setopt hist_ignore_all_dups
setopt auto_cd

# 再起動で ssh-agent から消える SSH 鍵を、キーチェーンから読み込み直す（コミット署名に使うため）
# 初回だけ `ssh-add --apple-use-keychain ~/.ssh/id_ed25519` でパスフレーズを保存しておく
/usr/bin/ssh-add -q --apple-load-keychain 2>/dev/null

source /opt/homebrew/share/zsh-autosuggestions/zsh-autosuggestions.zsh
source /opt/homebrew/opt/zsh-fast-syntax-highlighting/share/zsh-fast-syntax-highlighting/fast-syntax-highlighting.plugin.zsh

# alias
alias cd..="cd .."
alias cdr="cd \$(git rev-parse --show-toplevel 2>/dev/null || echo .)"
alias c='clear'
alias h='history'
alias cl='claude'
alias ports='lsof -i -P -n | grep LISTEN'
alias gwr='cd $(git worktree list | head -1 | awk "{print \$1}")'

# starship
eval "$(starship init zsh)"

# Iceberg Light palette
# eza
export EZA_COLORS="di=1;38;2;45;83;158:ln=38;2;63;131;166:ex=38;2;102;142;61:fi=38;2;51;55;76:*.md=38;2;119;89;180:*.json=38;2;197;115;57:*.lock=38;2;131;137;163:*.toml=38;2;197;115;57:*.yml=38;2;197;115;57:*.yaml=38;2;197;115;57"

# fzf
export FZF_DEFAULT_OPTS="
  --border=rounded --preview-border=rounded --margin=1 --padding=1,2
  --color=fg:#33374c,bg:#e8e9ec,hl:#cc517a
  --color=fg+:#33374c,bg+:#c9cdd7,hl+:#cc517a
  --color=info:#7759b4,prompt:#7759b4,pointer:#cc3768
  --color=marker:#22478e,spinner:#cc3768,header:#cc517a
  --color=border:#8389a3"
source <(fzf --zsh)

# zoxide
eval "$(zoxide init zsh)"

# Terraform
autoload -U +X bashcompinit && bashcompinit
complete -o nospace -C terraform terraform

# mise
eval "$(/opt/homebrew/bin/mise activate zsh)"

# git-wt (git worktree helper)
eval "$(git wt --init zsh)"

# atuin
eval "$(atuin init zsh)"

# Unity CLI
. "$HOME/.unity/env"
