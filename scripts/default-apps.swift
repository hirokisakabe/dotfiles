#!/usr/bin/env swift
// 拡張子ごとのデフォルトアプリを設定する。
// すでに正しい割り当ては変更しないので、何度実行してもよい。
// 変更時は macOS が確認ダイアログを出すことがある。
// --check を付けると、変更せずに差分だけを表示する（差分があれば終了コード 1）。

import AppKit
import UniformTypeIdentifiers

// --- 設定 ---------------------------------------------------------------
// アプリの bundle ID と、そのアプリで開く拡張子
let defaultApps: [(bundleID: String, extensions: [String])] = [
    ("com.microsoft.VSCode", ["txt", "md", "json", "yaml", "py", "sh", "lua"])
]

// --- 処理 ---------------------------------------------------------------
let arguments = Array(CommandLine.arguments.dropFirst())
guard arguments.isEmpty || arguments == ["--check"] else {
    fputs("使い方: default-apps.swift [--check]\n", stderr)
    exit(2)
}
let checkOnly = arguments == ["--check"]
let workspace = NSWorkspace.shared
var hasProblem = false

func currentBundleID(for type: UTType) -> String? {
    workspace.urlForApplication(toOpen: type).flatMap { Bundle(url: $0)?.bundleIdentifier }
}

// 完了ハンドラ版を明示的に使い、確認ダイアログへの応答を待ってから結果を返す
func setDefaultApp(at appURL: URL, for type: UTType) async throws {
    try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
        workspace.setDefaultApplication(at: appURL, toOpen: type) { error in
            if let error {
                continuation.resume(throwing: error)
            } else {
                continuation.resume()
            }
        }
    }
}

for (bundleID, extensions) in defaultApps {
    guard let appURL = workspace.urlForApplication(withBundleIdentifier: bundleID) else {
        fputs("アプリが見つかりません: \(bundleID)\n", stderr)
        hasProblem = true
        continue
    }

    for ext in extensions {
        guard let type = UTType(filenameExtension: ext) else {
            fputs(".\(ext): ファイル形式を判定できません\n", stderr)
            hasProblem = true
            continue
        }

        let current = currentBundleID(for: type)
        if current?.lowercased() == bundleID.lowercased() {
            print(".\(ext): 設定済み (\(bundleID))")
            continue
        }

        print(".\(ext): \(current ?? "未設定") -> \(bundleID)")
        if checkOnly {
            hasProblem = true
            continue
        }

        do {
            try await setDefaultApp(at: appURL, for: type)
            if currentBundleID(for: type)?.lowercased() == bundleID.lowercased() {
                print(".\(ext): 変更しました")
            } else {
                fputs(".\(ext): 変更が反映されていません\n", stderr)
                hasProblem = true
            }
        } catch {
            fputs(".\(ext): 変更できませんでした: \(error.localizedDescription)\n", stderr)
            hasProblem = true
        }
    }
}

exit(hasProblem ? 1 : 0)
