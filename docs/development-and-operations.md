# RETUNE WORKS 開発・更新・運用ガイド

このサイトは静的なHTML / CSS / Vanilla JavaScriptをGitHub Pagesで公開します。ビルドや外部サービスは不要です。GitHubリポジトリを唯一の共有元とし、WindowsローカルとCodex Cloudの変更は必ず開発ブランチとPull Requestを経由させます。

## 1. 共通の安全な更新フロー

1. GitHubの`main`が公開中の本番です。`main`へ直接commit/pushしません。
2. 作業開始前に`git status --short --branch`を確認し、既存の未コミット変更を保全します。
3. `git fetch origin`後、最新の`origin/main`から`codex/<task-name>`ブランチを作ります。
4. HTML、CSS、画像、記事を編集します。URLを変えず、既存の構成を維持します。
5. 公開ページを追加・削除・移動した場合は`python scripts/generate_sitemap.py`を実行します。
6. `node scripts/validate-site.mjs --require-python`と`node scripts/check-preview.mjs`を実行します。
7. 手動プレビューをデスクトップ幅とスマートフォン幅で確認します。
8. 開発ブランチをpushし、Draft Pull Requestを作成します。
9. Actionsの`Validate website`が成功し、差分とプレビューを確認してから、オーナーが承認・mergeします。

認証情報、トークン、秘密鍵、`.env`はリポジトリへ保存しません。

## 2. Windowsローカル環境

### 初回セットアップ

- Git、Node.js 22以降、Python 3.11以降をインストールします。
- `git clone https://github.com/retuneworks/retuneworks.github.io.git`で取得します。
- `node --version`、`python --version`、`git status`で確認します。

PythonがMicrosoft Storeのエイリアスを指して起動しない場合は、Windowsの「アプリ実行エイリアス」で`python.exe`/`python3.exe`を無効化し、Python公式版をPATH付きで入れるか、`py -3`を使用します。

### プレビュー

PowerShellでリポジトリ直下から実行します。

```powershell
node scripts/preview.mjs
```

ブラウザで<http://localhost:8000/>を開きます。ポートを変える場合は次のようにします。

```powershell
$env:PORT = "3000"
node scripts/preview.mjs
```

終了は`Ctrl+C`です。`file://`でHTMLを直接開くと、ルート相対パスを正しく検証できません。

## 3. Codex Cloud環境

### 再利用可能な環境の作成

Codexの **Settings → Codex Cloud → Environments** で環境を作成または編集します。

- Repository: `retuneworks/retuneworks.github.io`
- GitHub connection: `retuneworks`アカウントの接続を選択し、対象リポジトリへのread/writeを許可
- Runtime: Git、Node.js 22以降、Python 3.11以降
- Secrets: 不要。GitHubトークンを環境変数やファイルへ保存しない
- HTTP Previews はオーナー向けの認証付きポート `3000` を設定します。Windowsローカルの既定は `8000` です。
- Setup command を使う場合は `node --version && python3 --version` で実行環境を確認します。サイト検証は対象ブランチの取得後に実行します。

設定を保存・Publishすると、新しいCloudチャットでも再利用できます。既存チャットへ設定変更を反映する場合は **Apply to this chat**、今後の環境へ反映する場合は **Promote/Publish** を選びます。

### Cloudでの作業とプレビュー

Cloudチャットで対象リポジトリと開発ブランチを指定し、検証するコミットを `git rev-parse HEAD` で確認します。リポジトリ直下で検証を実行し、その後で認証付きプレビューを起動します。

```sh
node scripts/validate-site.mjs --require-python
node scripts/check-preview.mjs
HOST=0.0.0.0 PORT=3000 node scripts/preview.mjs
```

Codex CloudのHTTP Previewに表示された認証付きURLを開きます。`localhost`はCloud内部だけを指すため、スマートフォンへ`http://localhost:8000/`を送っても開けません。

### スマートフォンからの操作

1. CodexのWeb/モバイルクライアントで、公開済みのCloud Environmentを選びます。
2. 「最新の`main`を確認し、`codex/...`ブランチで作業する」「既存差分を保全する」「Draft PRまで。mergeしない」と依頼します。
3. Codexが返したHTTP Preview URLで表示を確認します。
4. GitHubのPull RequestでFiles changedとActions結果を確認します。
5. 修正が必要なら同じCloudチャットへ追加指示します。
6. 内容を承認した場合のみ、GitHub上でmergeします。GitHub Pagesは`main`更新後に公開されます。

## 4. 記事・画像・URLの更新ルール

- 記事は既存記事を雛形にし、`<category>/journal/<slug>/index.html`として追加します。
- `<title>`、description、canonical、OG情報、見出し、本文、内部リンク、画像altを更新します。
- 内部リンクは原則`/`から始まる公開URL、画像は`/assets/images/...`を使います。
- 画像はWebPを優先し、表示に必要な品質を保ちながら容量を抑えます。
- 公開URLを変える変更やページ削除は、リンク切れと検索評価へ影響するため事前承認が必要です。
- ページ追加後はsitemap生成、一覧ページからのリンク追加、モバイル表示確認を行います。

## 5. 検証内容

`node scripts/validate-site.mjs --require-python`は次を確認します。

- HTMLのdoctype、言語、title、description、canonical、モバイルviewport
- 重複ID、画像alt、内部リンク、アンカー、画像・CSS・JavaScriptのパス
- CSS内のローカル画像パス
- JavaScript構文
- 公開ページと`sitemap.xml`の整合性
- 既存の`generate_sitemap.py --check`

`node scripts/check-preview.mjs` は主要ページと素材のHTTP 200、存在しないページの404、非公開ファイル・不正なパス・配信範囲外を指すリンクの拒否を検証します。Pull RequestではGitHub Actionsが同じ検証を実行します。

許可リストには所定のルートファイル、既存カテゴリ配下の `index.html`、`assets/css/`・`assets/js/`・`assets/images/` 内の対応形式を記載しています。公開カテゴリや素材形式を追加する場合は、`scripts/preview.mjs` とテストを確認してください。

目視確認では、メニュー開閉、主要導線、外部リンク、画像、横スクロール、文字切れをデスクトップ幅とスマートフォン幅で確認します。

## 6. 公開と復旧

- PR merge前: Draft解除、Actions成功、差分レビュー、プレビュー確認、オーナー承認。
- PR merge後: GitHub Actions/Pagesの完了を待ち、<https://retuneworks.github.io/>を確認。
- 不具合時: 問題のcommitを直接書き換えず、revertまたは修正PRを作成して同じ検証を通します。
- Cloud環境でpushが403になる場合: SettingsのGitHub接続で、このリポジトリが選択されているか確認します。秘密のPersonal Access Tokenで回避しません。
