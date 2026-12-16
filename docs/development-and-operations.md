# RETUNE WORKS 開発・更新・運用ガイド

このサイトは静的なHTML / CSS / Vanilla JavaScriptをCloudflare Workersで主公開し、GitHub Pagesでも既存URLの配信を継続します。両方のHTMLはCloudflareの対応URLをcanonicalに指定します。GitHubリポジトリを唯一の共有元とし、変更は開発ブランチとPull Requestを経由させます。

## 1. 共通の安全な更新フロー

1. GitHubの`main`が公開中の本番です。`main`へ直接commit/pushしません。
2. 作業開始前に`git status --short --branch`を確認し、既存の未コミット変更を保全します。
3. 新規作業は、GitHub上の最新の`main`を確認し、そこから`codex/<task-name>`ブランチを作ります。Windowsでは`git fetch origin`、外部ネットワークをOFFにしたCodex Cloudでは後述のGitHub連携を使います。既存PRの続きはPRの開発ブランチを使います。
4. HTML、CSS、画像、記事を編集します。URLを変えず、既存の構成を維持します。
5. 公開ページを追加・更新・削除・移動した場合は`python scripts/generate_sitemap.py`を実行し、両サイトマップの差分を確認します。
6. `node scripts/validate-site.mjs --require-python`と`node scripts/check-preview.mjs`を実行します。
7. Cloudflare向けの変更を含む場合は、`node scripts/build-cloudflare.mjs`と`node scripts/check-cloudflare-build.mjs`も実行します。
8. 手動プレビューをデスクトップ幅とスマートフォン幅で確認します。
9. 検証した変更を開発ブランチに反映します。既存のDraft Pull Requestがあれば同じブランチを更新し、新規作業の場合はDraft Pull Requestを作成します。
10. Actionsの`Validate website`が成功し、差分とプレビューを確認してから、オーナーが承認・mergeします。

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

新規Cloudチャットでは、起動時に対象リポジトリと参照を指定します。新規作業の起点には最新の `main`、既存PRの続きにはそのPRの開発ブランチを選びます。リポジトリ直下で `git remote get-url origin`、`git branch --show-current`、`git rev-parse HEAD`、`git status --short --branch` を確認し、GitHub連携で取得した対象ブランチの先端SHAと照合します。Cloudのローカルブランチ名が `work` になっている場合も、実際の検証対象はSHAで確認します。SHAが食い違う場合は既存の差分を保全し、対象を取得できるチャットで作業するか、検証用に取得したファイルと実際のチェックアウトを区別して報告します。

保存済みの起動用スキルは任意です。見つからない場合は [AGENTS.md](../AGENTS.md)、[README.md](../README.md)、このガイドを読み、リポジトリ・ブランチ・SHAと作業ツリーを確認してから、次のコマンドを通常のシェルで実行します。

```sh
node scripts/validate-site.mjs --require-python
node scripts/check-preview.mjs
HOST=0.0.0.0 PORT=3000 node scripts/preview.mjs
```

Cloud側でポート `3000` のHTTP Previewが設定されていることを確認し、サーバーを起動したまま、HTTP Previewに表示される認証付きURLを開きます。スマートフォンでは環境オーナーのChatGPTアカウントでログインします。`localhost` はCloud内部を指します。

2026年12月の再利用テストでは、スマートフォン実機で認証付きURLを開き、ログイン画面が表示され、ChatGPTアカウントでログイン後にホームページを正常に表示できました。新しいCloudチャットでは、その環境に表示されるURLで確認します。

### 外部ネットワークをOFFにしたCloudでのGitHub連携

この環境ではパブリックインターネットアクセスをOFFにして運用します。シェルからのGit over HTTPSでは、`git ls-remote` が `CONNECT tunnel failed, response 403` で失敗しました。この403はGitHubのリポジトリ権限が評価される前のCloudプロキシによる接続拒否です。同じ環境でも、CodexのGitHub連携ではブランチやPRを参照でき、設定済みの認証で `gh api` による読み取りも確認できました。APIで参照できても、シェルの `git fetch` や `git push` が利用できるとは限りません。

- Cloudでは起動時チェックアウトと既存の `retuneworks` 接続を使います。GitHub上の先端SHAを確認し、検証済みの変更はCodexのGitHub連携で対象の `codex/` ブランチに通常のコミットとして反映します。
- 反映直前に開発ブランチの先端を再確認します。先端が移動していたら、差分を取り直して検証し、履歴の上書きは行いません。
- 既存PRは同じ開発ブランチへのコミットで更新します。PRの先端SHA、差分、`Validate website` の結果を確認します。新規作業でPRが存在しない場合は `main` 向けのDraft PRを作成します。マージはオーナー承認後に行います。
- Windowsでは通常のGit操作とポート `8000` のローカルプレビューを使い、Cloudでは認証付きポート `3000` を使います。作業を切り替える際はGitHub上の開発ブランチとPRを共有元にし、先端SHAをそろえてから編集します。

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
- CloudからGitHubへの操作が403になる場合は、エラーを確認します。`CONNECT tunnel failed` はプロキシ接続の拒否です。GitHubがリポジトリ権限を拒否した場合は、SettingsのGitHub接続と対象リポジトリの許可を確認します。ネットワーク制限の解除や個人アクセストークンの発行・保存を前提にしません。

Cloudflare Workersの公開・SEO運用は [Cloudflare Workers移行ガイド](cloudflare-workers-migration.md) に従います。Productionの `workers.dev` は有効とし、Version URL、Preview URL、Preview Buildsは無効を維持します。

## 商品カタログ

公開事実だけを catalog-data/ に個体ごとに1 JSONで登録します。保留商品と出所、突合根拠、取引情報はリポジトリ外で管理します。商品名・仕様・整備・動作・付属品は確認できた事実のみを記入します。写真未提供なら photos を空配列にします。販売状態は AVAILABLE、SOLD、UNKNOWN のいずれかです。落札・出品終了だけでSOLDにせず、販売完了を確認します。販売状態は公開承認前に再確認してください。

slug と unitId は個体に固定します。既存データで同一メーカーとシリアル、型番、木目、傷、重量、写真、整備記録を照合し、同一なら既存個体を更新します。判定不能なものは保留します。生成処理は unitId の重複と、入力されたメーカー・シリアルの重複を拒否します。シリアルのない個体は根拠付きの目視照合を行ってから新しいIDを割り当てます。

利用権を確認した自社写真だけを assets/images/catalog/<slug>/ 配下に置き、photos の image、thumbnail、alt にルート相対パスと代替文を指定します。原本はリポジトリ外に保管し、公開用はEXIF等を除去します。サムネイルはWebPを優先し、傷や汚れの状態は維持します。詳細写真は1点ずつ追加できます。画像サイズとファイル数はCloudflareのビルド検証で確認します。

更新後は node scripts/generate-catalog.mjs と python scripts/generate_sitemap.py を実行し、生成HTMLとCloudflare用サイトマップをコミットします。CIは生成HTMLとの一致を確認します。公開用の一覧は48個体単位で分割します。販売済みでも詳細URLは維持し、商品カード右上にSOLDを表示します。空のステータス一覧も案内ページとして残ります。構造化データには表示済みの情報を使用し、価格、評価、販売条件は追加しません。

GitHub Pages許可リスト化のPR #7を統合した後は、カタログHTML、CSS、新規写真の個別パスを同PRの公開許可リストにも追加してPagesのCIを確認します。
