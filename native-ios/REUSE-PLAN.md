# Web版からネイティブ版へ：再利用境界

| 領域 | Web版（現行） | iPhone版の方針 |
|---|---|---|
| 画面 | `index-v131.html` HTML/CSS/DOM | **SwiftUIで新規作成**。初期は検索・登録・本棚に限定 |
| 書誌データ | title, author, ISBN、検索結果・重複判定 | 型・ISBN版照合の考え方を再利用。JSコードの直接使用はしない |
| 検索 | NDL SRU/ OpenSearch、Open Library、ISBN指定openBD、検索補正 | 今回は固定5冊。以後、iOS URLSessionベースのクライアントを新規実装し実API確認。日本語検索の限界を別途評価 |
| ローカル保存 | localStorageとJSONバックアップ | `UserDefaults`で独立した簡易試作。正式版はSwiftData等を比較検討 |
| Firebase認証 | Firebase JS SDK + Email/Password、メール確認 | Firebase Apple SDKを別途導入。今は未導入 |
| 本人クラウド | `cloud/v12-*.mjs` と `users/{uid}/...` | Rulesとアクセス制御要件を**参考**にApple SDK向けに新設計。本番コレクションには触れない |
| 公開本棚 | `cloud/v13-public-*.mjs`、`publicShelves/{uid}` | 明示公開・許可リスト・非公開情報除外の思想を再利用。Swift側に閲覧・公開機能を別実装 |
| 表紙 | 外部書影のURLとクレジット | 検索確認後に合法的な取得・帰属をネイティブUIで再構築 |
| Webデータ | ブラウザのversioned keyとFirebase本番 | **一切移行しない**。Webの本番設定・公開URL・Rulesを維持 |

## フェーズ
1. SwiftUI最小版：5冊の模擬検索 → 登録 → UserDefaults保持（このPR）
2. iPad Swift Playgroundで実際にビルド/実行し、閉じて再起動後の保存を確認
3. 書籍検索APIの実接続、エラー時の代替、端末実機テスト
4. Firebase Apple SDK、本人ログイン、公開本棚の安全な閲覧・共通書籍の比較を**テスト用プロジェクト**で実装
5. 必要な場合にApple Developer Programに加入、Swift PlaygroundからApp Store Connectへアップロード、TestFlightでiPhoneへ配布して検証
6. 課金機能と審査申請は後日

## 制約
- 今回のPoCはWebViewラッパーではない。
- Webの実データ・Firestore Rules・認証設定は未変更。
- SwiftUI部分のApple SDKビルド・実機動作はiPadで未確認。
- SwiftのFoundationモデルをLinuxでチェックできても、iOSバイナリのビルド成功とは異なる。
- Swift Playgroundで開けない、あるいは必要なFirebase SDK/配布機能に制約が生じる場合は、将来の**リモートMac + Xcode環境**を代替として検討。現在の試作に課金は不要。
