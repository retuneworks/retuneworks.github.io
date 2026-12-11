# Cloudflare Workers Static Assets 移行ガイド

確認日: 2026-12-12

このガイドは、既存のGitHub Pagesを停止せず、Cloudflare Workers Static Assetsへの移行を段階的に進めるための運用基準です。準備段階ではCloudflareへのデプロイ、`workers.dev` Production URL、Version URL、Preview URL、Preview Buildsを有効化しません。

## 1. 構成と公開範囲

GitHub Pagesは従来どおりリポジトリ直下を公開します。Cloudflareは`node scripts/build-cloudflare.mjs`で生成する`public/`だけをアップロードします。`public/`は生成物なのでGitには保存しません。

Cloudflareへ含めるもの:

- `index.html`、`404.html`、`robots.txt`、`sitemap.xml`、Google所有権確認HTML
- `about/`、`ai/`、`buy/`、`contact/`、`instruments/`配下の`index.html`
- `assets/css/`のCSS、`assets/js/`のJavaScript、`assets/images/`の画像
- Cloudflareが配信時に解釈する`_headers`

含めないもの:

- `.git/`、`.github/`、`.gitignore`、`.nojekyll`
- `AGENTS.md`、`README.md`、`docs/`、`scripts/`、`cloudflare/`
- `wrangler.jsonc`、`.env`、認証情報、開発用・運用用ファイル

ビルドは許可リスト方式です。ページ階層内の`index.html`以外、許可していない拡張子、シンボリックリンクを検出すると失敗します。検証は出力と公開元のSHA-256一致、必須ファイル、禁止ファイル、無料枠のファイル数・サイズを確認します。

## 2. Wrangler設定

`wrangler.jsonc`は準備段階で次を固定します。

- Worker名: `retuneworks`
- Static Assets directory: `./public`
- HTML handling: `auto-trailing-slash`
- Not found handling: `404-page`
- Worker-first routing: `false`
- `workers_dev`: `false`
- `preview_urls`: `false`

`auto-trailing-slash`は既存の`/about/`のようなディレクトリURLと`index.html`構成を維持します。`404-page`は最寄りの`404.html`を404ステータスで返します。Workerスクリプトを置かず、静的アセットを直接配信するため、将来APIを追加するまでは`run_worker_first`を有効にしません。

Cloudflare公式仕様では、`workers.dev`を管理画面だけで無効化してもWrangler設定に`workers_dev: false`がなければ次回デプロイで再有効化される可能性があります。またVersion URLは`preview_urls: false`を明示しないと既存値を維持する場合があります。そのため両方をコード側でも明示しています。

## 3. Cloudflare管理画面の設定値

準備・検証中は次の値にします。

| 項目 | 設定値 |
| --- | --- |
| Worker name | `retuneworks` |
| Git repository | `retuneworks/retuneworks.github.io` |
| Production branch | `main` |
| Root directory | `/` |
| Build command | `node scripts/build-cloudflare.mjs` |
| Deploy command | `npx wrangler deploy` |
| Build variables / secrets | なし |
| Preview Builds | 無効 |
| Production `workers.dev` URL | 無効 |
| Version / Preview URLs | 無効 |
| Custom Domains | なし |

Production branchへのpushはBuild command後にDeploy commandを実行します。したがって、この準備PRはDraftのままにし、本番デプロイを承認するまでmergeしません。ブランチ用Preview Buildsも無効のままにします。

## 4. セキュリティ

Cloudflare出力の`_headers`で、CSP、クリックジャッキング防止、MIME sniffing防止、referrer制御、不要なブラウザ機能の無効化を設定します。現行サイトは同一オリジンのCSS・JavaScript・画像だけを実行・表示し、iframe、form、object、embedを使用していないため、このCSPと互換です。唯一のインラインstyle属性に対応するため`style-src`だけ`'unsafe-inline'`を許可しています。

認証情報は不要です。Cloudflareの自動生成Build tokenは管理画面側だけで保持し、リポジトリやBuild variablesへコピーしません。将来API・決済・在庫連携を追加する場合は、秘密値をWrangler設定の`vars`へ書かず、Cloudflare Secretsまたは連携先の安全な秘密管理を使用します。

## 5. SEO移行方針

準備段階ではcanonical、Open Graph URL、sitemap、robots.txtを`https://retuneworks.github.io/`のまま維持します。これにより、非公開のCloudflare URLを検索エンジンへ先行通知しません。

公開承認時は、Cloudflare URLを恒久的な正規URLにするかを先に決定します。`workers.dev`を正式URLにする場合は、別PRで全ページのcanonical・Open Graph URL・sitemapを`https://retuneworks.retuneworks.workers.dev/`へ一括変更し、リンク検証とサイトマップ検証を通します。GitHub Pagesは停止せず、移行期間中は同じ内容の予備公開先として残せますが、canonicalはCloudflare側へ統一して重複評価を避けます。独自ドメイン取得後は、再度canonical・sitemapを独自ドメインへ移す計画が必要です。

## 6. 開発プレビューとCloudflare Access

通常の開発確認はローカルの`node scripts/preview.mjs`またはCodex Cloudの認証付きHTTP Previewを使います。これならCloudflareの公開Preview URLは不要です。

Cloudflare Previewが必要になった場合は、次の順序を厳守します。

1. Cloudflare Zero Trustを無料プランで設定します。無料プランは50ユーザーまでです。
2. Workerの **Access** タブで **Protect this Worker behind Access** を選び、対象を **Previews only** にします。
3. 許可対象をオーナーのメールアドレスなど最小範囲にしたAccess policyを作成し、未認証アクセスが拒否されることを確認します。
4. Access保護の確認後に限り、Preview BuildsとPreview URLを明示的に有効化する別PR・設定変更を行います。
5. 検証終了後はPreview BuildsとPreview URLを再び無効化します。

CloudflareのAPI上では単一WorkerのPreviewのみを守るdestination typeは`preview_worker`、全WorkerのPreviewは`all_preview_workers`です。Preview URLを先に有効化すると、Access設定完了まで公開される時間が生じるため順序を逆にしません。

## 7. 無料枠と商用利用上の注意

Static Assetsへのリクエストは無料・無制限で、アセット保存の追加料金もありません。無料枠では1 Worker versionあたり20,000ファイル、1ファイル25 MiBまでです。このサイトはビルド検証で両方を確認します。

Workerスクリプトを追加した場合は無料枠の100,000 requests/day、10 ms CPU/requestなどの制限が適用されます。現在はWorkerスクリプトを使わないため、通常のページ配信はStatic Assetsとして扱われます。将来の在庫API・自社EC・決済連携では、リクエスト数、CPU、外部サービスの規約・費用、個人情報・決済情報の取扱いを別途設計します。

Cloudflareは無料プランを小規模組織にも提供しており、公式料金・制限には商用サイトを一律に禁止する記載はありません。ただし利用はCloudflareの最新のSelf-Serve Subscription Agreement、Service-Specific Terms、Acceptable Use Policy等に従います。これは法的助言ではなく、重要な販売・決済機能の公開前には最新規約を再確認します。

## 8. 検証コマンド

```sh
node scripts/validate-site.mjs --require-python
node scripts/check-preview.mjs
node scripts/build-cloudflare.mjs
node scripts/check-cloudflare-build.mjs
```

Wrangler自体の設定検証は、認証不要・デプロイなしの`npx wrangler deploy --dry-run`で行います。通常の`npx wrangler deploy`は承認前に実行しません。

## 9. 承認後の本番公開手順

1. Draft PRの差分、GitHub Actions、ローカル検証結果を確認します。
2. Cloudflare管理画面のPreview Builds、Version/Preview URLs、Custom Domainsが無効であることを再確認します。
3. 正規URLを決め、必要ならcanonical・Open Graph URL・sitemap変更を別PRで検証します。
4. `workers_dev`を`true`へ変更する公開専用PRを作り、`preview_urls`は`false`のまま維持します。
5. オーナーが公開内容と設定を承認した後だけPRをmergeします。`main`へのpushでProduction build/deployが実行されます。
6. `https://retuneworks.retuneworks.workers.dev/`で主要ページ、CSS、JavaScript、画像、404、robots.txt、sitemap、レスポンスヘッダーを確認します。
7. GitHub Pagesが引き続き正常であることを確認します。
8. 問題があれば`workers_dev: false`へ戻す修正PRを作成し、直接`main`を書き換えません。

## 10. 公式資料

- [Static Assets configuration](https://developers.cloudflare.com/workers/wrangler/configuration/#assets)
- [Static site generation and custom 404 pages](https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/)
- [Static Assets headers](https://developers.cloudflare.com/workers/static-assets/headers/)
- [Static Assets billing and limitations](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- [Workers platform limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Workers Builds branch controls](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/)
- [Disable workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/#disabling-workersdev)
- [Version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)
- [Cloudflare Access for Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)
- [Cloudflare Zero Trust pricing](https://www.cloudflare.com/plans/zero-trust-services/)
