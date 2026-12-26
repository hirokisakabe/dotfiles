#!/usr/bin/env bash
# macOS の defaults 設定を再現する。
# 同じ値を書き込むだけなので、何度実行しても結果は変わらない（冪等）。
# 反映のため、最後に Dock / Finder / SystemUIServer を再起動する。
# 一部の設定（トラックパッドなど）はログアウトまたは再起動後に反映される。

set -euo pipefail

# --- 入力補正 -----------------------------------------------------------
# 自動のスペル修正・大文字化・ピリオド入力・スマート引用符・スマートダッシュを無効化
defaults write NSGlobalDomain NSAutomaticSpellingCorrectionEnabled -bool false
defaults write NSGlobalDomain NSAutomaticCapitalizationEnabled -bool false
defaults write NSGlobalDomain NSAutomaticPeriodSubstitutionEnabled -bool false
defaults write NSGlobalDomain NSAutomaticQuoteSubstitutionEnabled -bool false
defaults write NSGlobalDomain NSAutomaticDashSubstitutionEnabled -bool false

# --- 入力ソースの切り替え -------------------------------------------------
# 「前の入力ソースを選択」(60) を F18 (キーコード 79) に割り当てる
# Caps Lock → F18 の変換は packages/keyboard の LaunchAgent が行う
defaults write com.apple.symbolichotkeys AppleSymbolicHotKeys -dict-add 60 \
  '<dict><key>enabled</key><true/><key>value</key><dict><key>type</key><string>standard</string><key>parameters</key><array><integer>65535</integer><integer>79</integer><integer>8388608</integer></array></dict></dict>'

# --- 外観 ---------------------------------------------------------------
# すべてのファイル拡張子を表示
defaults write NSGlobalDomain AppleShowAllExtensions -bool true
# アクセントカラーとハイライトカラーをグラファイトにする
defaults write NSGlobalDomain AppleAccentColor -int -1
defaults write NSGlobalDomain AppleHighlightColor -string "0.847059 0.847059 0.862745 Graphite"
# メニューバーを自動的に隠す
defaults write NSGlobalDomain _HIHideMenuBar -bool true
# フルスクリーン時もメニューバーを自動的に隠す
defaults write NSGlobalDomain AppleMenuBarVisibleInFullscreen -bool false

# --- Finder -------------------------------------------------------------
# 新規ウインドウでデスクトップを開く
defaults write com.apple.finder NewWindowTarget -string "PfDe"
# パスバーを表示
defaults write com.apple.finder ShowPathbar -bool true
# 名前順の表示でフォルダを先頭にする
defaults write com.apple.finder _FXSortFoldersFirst -bool true
# 検索対象のデフォルトを現在のフォルダにする
defaults write com.apple.finder FXDefaultSearchScope -string "SCcf"

# --- Dock / Mission Control ----------------------------------------------
# Dock を画面の下に置く
defaults write com.apple.dock orientation -string "bottom"
# Dock を自動的に隠す
defaults write com.apple.dock autohide -bool true
# 最近使ったアプリを Dock に表示しない
defaults write com.apple.dock show-recents -bool false
# 最新の使用状況に基づいて操作スペースを自動的に並べ替えない
defaults write com.apple.dock mru-spaces -bool false
# ホットコーナー（右下）を無効化（1 = なし）
defaults write com.apple.dock wvous-br-corner -int 1
# Dock アイコンのサイズ
defaults write com.apple.dock tilesize -int 48

# --- トラックパッド -------------------------------------------------------
# 軌跡の速さ
defaults write NSGlobalDomain com.apple.trackpad.scaling -float 3
# タップでクリック（内蔵・Bluetooth トラックパッドとログイン画面向けの設定）
defaults write com.apple.AppleMultitouchTrackpad Clicking -bool true
defaults write com.apple.driver.AppleBluetoothMultitouch.trackpad Clicking -bool true
defaults -currentHost write NSGlobalDomain com.apple.mouse.tapBehavior -int 1

# --- ウインドウマネージャ（デスクトップとステージマネージャ） ----------------
# 壁紙をクリックしてデスクトップを表示する機能を、ステージマネージャ使用時のみに限定
defaults write com.apple.WindowManager EnableStandardClickToShowDesktop -bool false
# タイル表示したウインドウの間にマージンを入れない
defaults write com.apple.WindowManager EnableTiledWindowMargins -bool false
# 画面端へのドラッグによるタイル表示を無効化
defaults write com.apple.WindowManager EnableTilingByEdgeDrag -bool false

# --- コントロールセンター ---------------------------------------------------
# メニューバーにバッテリーを表示しない
defaults write com.apple.controlcenter "NSStatusItem Visible Battery" -bool false

# --- メニューバー ---------------------------------------------------------
# Spotlight と Siri のアイコンを表示しない
defaults -currentHost write com.apple.Spotlight MenuItemHidden -int 1
defaults write com.apple.Siri StatusMenuVisible -bool false
# 時計に曜日を表示し、日付は表示しない（ShowDate の 0 = スペースに余裕があるときだけ表示）
defaults write com.apple.menuextra.clock ShowDayOfWeek -bool true
defaults write com.apple.menuextra.clock ShowDate -int 0

# --- 反映 ---------------------------------------------------------------
# キーボードショートカットの変更を反映
/System/Library/PrivateFrameworks/SystemAdministration.framework/Resources/activateSettings -u || true
for app in Dock Finder SystemUIServer; do
  killall "$app" >/dev/null 2>&1 || true
done

printf '%s\n' 'macOS の defaults 設定を適用しました。一部の設定はログアウトまたは再起動後に反映されます。'
