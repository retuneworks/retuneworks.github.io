# RETUNE WORKS Website

RETUNE WORKS公式サイトの正規URLは <https://retuneworks.retuneworks.workers.dev/> です。HTML / CSS / Vanilla JavaScriptを共用し、Cloudflare Workersを主公開先、GitHub Pagesを既存URLの配信先として運用します。

## Pages

- / — ブランドの玄関
- /instruments/ — 海外向け楽器・機材事業（英語）
- /buy/ — 中古品・ヴィンテージ品の買取案内
- /instruments/journal/ — 楽器記事カテゴリー
- /ai/ — 国内・地域向け生成AI活動（日本語）
- /ai/journal/ — AI記事カテゴリー
- /about/ — ブランド思想
- /#contact — メール・SNS・電話の問い合わせ窓口
- /contact/ — 既存URL向けの問い合わせ窓口案内

## Development and preview

Windowsローカルでは、リポジトリ直下から次を実行します。

```sh
node scripts/preview.mjs
```

Windowsローカルでは <http://localhost:8000/> を開きます。Codex Cloudでは認証付きHTTP Previewのポート3000を設定し、`HOST=0.0.0.0 PORT=3000 node scripts/preview.mjs` を実行します。どちらの環境でも、プレビューは許可リストに含まれる公開ページと素材だけを配信します。

公開ページを追加・更新・削除したときは、commit前に`python scripts/generate_sitemap.py`を実行し、両サイトマップの差分を確認してください。ルートの`sitemap.xml`はBOSSデコーダー用、`cloudflare/sitemap.xml`は公式HP用です。

```sh
node scripts/validate-site.mjs --require-python
node scripts/check-preview.mjs
node scripts/build-cloudflare.mjs
node scripts/check-cloudflare-build.mjs
node scripts/check-preview.mjs --cloudflare-output
```

詳しい初回設定、Windows/Codex Cloudの区別、スマートフォンからの操作、Pull Request運用は [開発・更新・運用ガイド](docs/development-and-operations.md) を参照してください。自動エージェントは [AGENTS.md](AGENTS.md) のルールに従います。

Cloudflare Workers Static Assetsへの移行準備、公開範囲、管理画面の設定値、安全な公開手順は [Cloudflare Workers移行ガイド](docs/cloudflare-workers-migration.md) を参照してください。`public/`はCloudflare用の生成物であり、Gitには保存しません。既存のGitHub Pagesは引き続きリポジトリ直下から公開します。

## Publish with GitHub Pages

1. 最新の`main`から専用の`codex/`開発ブランチを作ります。
2. 検証後に開発ブランチをpushし、Draft Pull Requestを作成します。
3. Pull Requestの差分、プレビュー、`Validate website`の成功を確認します。
4. オーナー承認後のみPull Requestをmergeします。GitHub Pagesは`main`の`/(root)`から公開します。
5. 公開後はCloudflareの正規URL、GitHub Pagesの既存URL、BOSSデコーダーを確認します。

## Before launch

- 実機でモバイル表示と各外部リンクを最終確認する
- 必要に応じて記事を追加する

## Image assets

assets/images/instruments-hero.png と assets/images/ai-hero.png は、本MVP用にOpenAIの組み込み画像生成で作成した背景画像です。
