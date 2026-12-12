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

# Catppuccin Latte palette
# eza
export EZA_COLORS="di=1;38;2;30;102;245:ln=38;2;23;146;153:ex=38;2;64;160;43:fi=38;2;76;79;105:*.md=38;2;136;57;239:*.json=38;2;223;142;29:*.lock=38;2;156;160;176:*.toml=38;2;223;142;29:*.yml=38;2;223;142;29:*.yaml=38;2;223;142;29"

# fzf
export FZF_DEFAULT_OPTS="
  --border=rounded --preview-border=rounded --margin=1 --padding=1,2
  --color=fg:#4c4f69,bg:#eff1f5,hl:#d20f39
  --color=fg+:#4c4f69,bg+:#ccd0da,hl+:#d20f39
  --color=info:#8839ef,prompt:#8839ef,pointer:#dc8a78
  --color=marker:#7287fd,spinner:#dc8a78,header:#d20f39
  --color=border:#9ca0b0"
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
