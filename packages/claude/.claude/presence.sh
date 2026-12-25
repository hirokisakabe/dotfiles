#!/usr/bin/env bash
# Mac の前に人がいるかを、画面ロックと最後の入力からの時間で判定する。
#
#   presence.sh       present / away を表示する
#   presence.sh hook  PreToolUse (AskUserQuestion) 用。離席中なら質問を止め、進め方を Claude に伝える
#
# 状態を読み取れないときは在席とみなし、質問をそのまま表示する。
set -uo pipefail

away_after=${CLAUDE_AWAY_AFTER:-300} # この秒数だけ入力がなければ離席とみなす

idle=$(ioreg -c IOHIDSystem -d 4 -r -k HIDIdleTime 2>/dev/null |
  awk '/"HIDIdleTime"/ && !seen { printf "%d", $NF / 1000000000; seen = 1 }')
idle=${idle:-0}
locked=$(ioreg -n Root -d1 2>/dev/null | awk '/"IOConsoleLocked" = Yes/ { print "yes"; }')

if [ -n "$locked" ]; then
  state=away
  why='画面がロックされています'
elif [ "$idle" -ge "$away_after" ]; then
  state=away
  why="最後の入力から $((idle / 60)) 分たっています"
else
  state=present
  why="最後の入力から ${idle} 秒です"
fi

if [ "${1:-}" != hook ]; then
  printf '%s（%s）\n' "$state" "$why"
  exit 0
fi

[ "$state" = away ] || exit 0

reason="ユーザーは離席中です（${why}）。今は質問に答えられません。"
reason+="あとから簡単に戻せる選択なら、推奨案を選んで作業を続けてください。"
reason+="削除・push・外部への送信・課金など戻しにくい操作や、ユーザーの承認が必要な操作は、離席を理由に進めないでください。"
reason+="その部分は保留し、ほかに進められる作業を続けてください。"
reason+="最後の返答に、自分で決めたことと、保留した質問を分けて書いてください。"
printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"%s"}}\n' "$reason"
