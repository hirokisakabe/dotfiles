local wezterm = require 'wezterm'

local config = {}

if wezterm.config_builder then
  config = wezterm.config_builder()
end

-- Iceberg Light palette
local background = '#e8e9ec' -- base
local surface = '#dcdfe7'    -- タブバー
local hover_bg = '#c9cdd7'
local foreground = '#33374c'
local muted = '#6b7089'
local border = '#cad0de'
local session_fg = '#8389a3' -- muted よりさらに薄く

-- 内蔵の iceberg-light は選択範囲が黒く反転するので、公式の Iceberg と同じ淡い色にする
local iceberg = wezterm.color.get_builtin_schemes()['iceberg-light']
iceberg.selection_bg = '#c9cdd7'
iceberg.selection_fg = '#33374c'
config.color_schemes = { ['Iceberg Light'] = iceberg }
config.color_scheme = 'Iceberg Light'

local font_family = "HackGen35 Console NF" -- 英字と日本語の幅が 3:5
config.font = wezterm.font_with_fallback { font_family, "Hiragino Sans" }

config.window_frame = {
  font = wezterm.font(font_family),
  font_size = 16.0, -- タブバーの高さもこの値に連動する
  active_titlebar_bg = surface,
  inactive_titlebar_bg = surface,
  active_titlebar_border_bottom = border,
  inactive_titlebar_border_bottom = border,
}

config.use_fancy_tab_bar = true
config.show_new_tab_button_in_tab_bar = false
config.tab_max_width = 60
config.window_decorations = 'INTEGRATED_BUTTONS|RESIZE'
config.window_padding = {
  left = 16,
  right = 16,
  top = 12,
  bottom = 14,
}

config.colors = {
  tab_bar = {
    active_tab = {
      bg_color = background,
      fg_color = foreground,
      intensity = 'Bold',
    },
    inactive_tab = {
      bg_color = surface,
      fg_color = muted,
    },
    inactive_tab_hover = {
      bg_color = hover_bg,
      fg_color = foreground,
    },
    new_tab = {
      bg_color = surface,
      fg_color = muted,
    },
    new_tab_hover = {
      bg_color = hover_bg,
      fg_color = foreground,
    },
  },
}
config.inactive_pane_hsb = {
  saturation = 0.9,
  brightness = 0.94,
}

config.front_end = 'WebGpu'
config.freetype_load_flags = 'NO_HINTING'

config.font_size = 14.0
config.line_height = 1.08
config.scrollback_lines = 10000
config.keys = {
  {
    key = '|',
    mods = 'CMD',
    action = wezterm.action.SplitHorizontal { domain = 'CurrentPaneDomain' },
  },
  { 
    key="Enter",
    mods="SHIFT",
    action=wezterm.action{SendString="\x1b\r"}
  },
  {
    key = '\\',
    mods = 'CMD',
    action = wezterm.action.SplitVertical { domain = 'CurrentPaneDomain' },
  },
  {
    key = 'w',
    mods = 'CMD',
    action = wezterm.action.CloseCurrentPane { confirm = true },
  },
  {
    key = 'q',
    mods = 'CMD',
    action = wezterm.action.CloseCurrentTab { confirm = true },
  },
}
config.window_close_confirmation = 'NeverPrompt'

-- 画像の絶対パスをリンク化し、Cmd+クリックで Chrome で開く
config.hyperlink_rules = wezterm.default_hyperlink_rules()
table.insert(config.hyperlink_rules, {
  regex = [[/(?:Users|private|tmp|var|Volumes)/[\w.@~+%/-]+\.(?i:png|jpe?g|gif|webp|svg)\b]],
  format = 'file://$0',
})

config.mouse_bindings = {
  {
    event = { Up = { streak = 1, button = 'Left' } },
    mods = 'CMD',
    action = wezterm.action.OpenLinkAtMouseCursor,
  },
  {
    event = { Down = { streak = 1, button = 'Left' } },
    mods = 'CMD',
    action = wezterm.action.Nop,
  },
}

wezterm.on('open-uri', function(window, pane, uri)
  local path = uri:match('^file://(.+)$')
  local ext = path and path:lower():match('%.(%a+)$')
  local images = { png = true, jpg = true, jpeg = true, gif = true, webp = true, svg = true }
  if ext and images[ext] then
    wezterm.background_child_process { 'open', '-a', 'Google Chrome', path }
    return false
  end
end)

-- Claude Code は「状態を示す記号 + 半角スペース + セッション名」をタイトルに設定する。
-- 記号は状態で変わる（◐ ◑ ✳ など）ため、U+2000〜U+2FFF の 1 文字かどうかで判定する
local function is_claude_title(title)
  return title:match('^\xe2[\x80-\xbf][\x80-\xbf] .') ~= nil
end

wezterm.on('format-tab-title', function(tab, tabs, panes, tab_config, hover, max_width)
  local pane = tab.active_pane
  local title = pane.title
  local session = ''
  local cwd = pane.current_working_dir
  if cwd then
    local path = cwd.file_path or tostring(cwd)
    local dir = path:match('([^/]+)/?$')
    if dir and is_claude_title(title) then
      session = '  ' .. title
    end
    title = dir or title
  end

  -- ディレクトリ名を濃く、セッション名を薄くして見分けやすくする
  local width = max_width - 6
  title = wezterm.truncate_right(title, width)
  session = wezterm.truncate_right(session, math.max(width - wezterm.column_width(title), 0))
  return {
    { Foreground = { Color = (tab.is_active or hover) and foreground or muted } },
    { Text = '   ' .. title },
    { Foreground = { Color = session_fg } },
    { Text = session .. '   ' },
  }
end)

config.window_background_opacity = 1.0
config.macos_window_background_blur = 0
config.native_macos_fullscreen_mode = true
config.initial_cols = 120
config.initial_rows = 40

return config
