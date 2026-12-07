# みんなの本棚 Native v0.1（SwiftUI試作）

## 目的
**Web版をラップしない**SwiftUI製の独立したアプリの最小試作。
「本を探す（固定模擬データ5冊）→ 本棚に登録 → アプリを開き直しても残る」を
iPad版Swift Playground（旧称Swift Playgrounds）のApp Playgroundで検証する。

## 開き方（Apple製品）
iPadの「ファイル」アプリに `MinnaNoHondana.swiftpm` フォルダを置いて、
Swift PlaygroundアプリでAppプロジェクトとして開き、「実行」をタップ。
GitHubからフォルダをダウンロードする場合は、展開後に
`native-ios/MinnaNoHondana.swiftpm` フォルダを使用する。
Swift Playgroundの対応OS・バージョン差によりインポートができない場合は
iPad上で新規Appを作成し、Swiftファイルを追加する方法へ切り替える。

## 仕様と安全性
- 5冊は通信しない**デモ用の固定書誌**。API検索ではない。
- 端末内の `UserDefaults` にJSONで保存。登録、重複防止、削除を実装。
- Firebase、ログイン、共有、公開本棚、広告、課金、WebView、リモートAPIなし。
- Web版の旧HTML・JavaScript・localStorage・Firebase環境を読み書きしない。
- 正式iPhone版では書籍APIの実応答と日本語検索の信頼性を別途検証する。
- 再起動後の保持は**iPad実機で未確認**。まずその確認を行う。

## 次の段階で設計するもの
再利用するのはWeb版の書籍メタデータの概念（タイトル/著者/ISBN）、
同一ISBNの重複防止、公開/非公開の許可リスト設計、Firebaseのユーザー単位
アクセス制御思想。JavaScriptのDOM画面、localStorage、検索アルゴリズム、
Firebase Web SDKはそのままSwiftUIへ移植しない。ネイティブ画面と
iOS向けAPIクライアント、Firebase Apple SDKの導入・セキュリティテストは別工程。
公開本棚の読み取りは最初はテスト用の別モックを使い、誤って本番公開をしない。

## ビルド・配布
Macなしの経路は iPad Swift Playground → iPad実行 → Apple Developer Program加入後に
App Store Connectへアップロード → TestFlightでiPhoneへ配布・実機確認。
Apple Developer Program未加入ではTestFlight配信は行えない。
このリポジトリのSwiftUIコードはGitHub上に作成したが、Apple SDKでの
ビルドとiPad/iPhone実機動作は**まだ確認していない**。
