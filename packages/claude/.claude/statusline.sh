#!/bin/bash
# Claude Code statusLine:
#   [model|effort] branch (worktree) #PR | ctx N% (IN/OUT) | 5h N% (HH:MM) 7d N% (Day HH:MM)
# 値が無い項目は表示しない。使用率は 50% 未満=緑 / 80% 未満=黄 / それ以上=赤。
input=$(cat)

# Übersicht の cockpit ウィジェット用に、最新の rate_limits をキャッシュへ書き出す
RL_CACHE="$HOME/Library/Caches/uebersicht-dashboard/rate-limits.json"
RL=$(printf '%s' "$input" | jq -c --argjson now "$(date +%s)" \
  'if .rate_limits then .rate_limits + {updated_at: $now} else empty end' 2>/dev/null)
if [ -n "$RL" ]; then
  mkdir -p "${RL_CACHE%/*}" &&
    printf '%s\n' "$RL" >"$RL_CACHE.tmp" && mv "$RL_CACHE.tmp" "$RL_CACHE"
fi

# ブランチ: worktree セッションなら入力 JSON の値を使い、無ければ git に問い合わせる
BRANCH=$(printf '%s' "$input" | jq -r '.worktree.branch // empty')
if [ -z "$BRANCH" ]; then
  DIR=$(printf '%s' "$input" | jq -r '.workspace.current_dir // .cwd // empty')
  if [ -n "$DIR" ]; then
    BRANCH=$(git -C "$DIR" branch --show-current 2>/dev/null)
    # detached HEAD のときは短縮 SHA
    [ -z "$BRANCH" ] && BRANCH=$(git -C "$DIR" rev-parse --short HEAD 2>/dev/null)
  fi
fi

printf '%s' "$input" | jq -r --arg branch "$BRANCH" '
  def esc: "\u001b";
  def color($p):
    if $p < 50 then "32" elif $p < 80 then "33" else "31" end;
  def pct($p): "\(esc)[\(color($p))m\($p | floor)%\(esc)[0m";
  def tok:
    if . >= 1000000 then "\(. / 100000 | floor / 10)M"
    elif . >= 1000 then "\(. / 1000 | floor)k"
    else tostring end;
  def link($url; $text): "\(esc)]8;;\($url)\(esc)\\\($text)\(esc)]8;;\(esc)\\";
  def limit($label; $w; $fmt):
    if $w.used_percentage == null then empty
    else "\($label) \(pct($w.used_percentage))"
      + (if $w.resets_at then " (\($w.resets_at | strflocaltime($fmt)))" else "" end)
    end;

  # [model|effort]
  ("[\(.model.display_name // "?")"
    + (if .effort.level then "|\(.effort.level)" else "" end) + "]") as $model

  # branch (worktree) #PR
  | ([ (if $branch != "" then $branch else empty end),
       ((.worktree.name
         // (.workspace.git_worktree | if type == "string" then split("/") | last else empty end))
        | if . then "(wt:\(.))" else empty end),
       (if .pr.number then
          link(.pr.url // ""; "#\(.pr.number)")
          + ({"approved": " ✓", "changes_requested": " ✗", "pending": " …", "draft": " draft"}[.pr.review_state // ""] // "")
        else empty end)
     ] | join(" ")) as $git

  # ctx N% (IN/OUT)
  | .context_window as $c
  | (if $c.used_percentage == null and ($c.total_input_tokens // 0) == 0 then ""
     else "ctx "
       + (if $c.used_percentage == null then "--" else pct($c.used_percentage) end)
       + " (\($c.total_input_tokens // 0 | tok)/\($c.total_output_tokens // 0 | tok))"
     end) as $ctx

  # rate limits
  | ([ limit("5h"; .rate_limits.five_hour // {}; "%H:%M"),
       limit("7d"; .rate_limits.seven_day // {}; "%a %H:%M")
     ] | join(" ")) as $rl

  | [ ([$model, $git] | map(select(. != "")) | join(" ")), $ctx, $rl ]
  | map(select(. != null and . != ""))
  | join(" | ")
'
