# Cloudflare Workers Static Assets 移行ガイド

SEO移行PR作成日: 2026-12-13

Cloudflare Workers Static Assetsで公式HPを公開し、GitHub Pagesの既存URLを並行運用します。SEO移行の本番反映は、オーナーが承認したPRをマージして行います。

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

`wrangler.jsonc`の公開設定は次のとおりです。

- Worker名: `retuneworks`
- Static Assets directory: `./public`
- HTML handling: `auto-trailing-slash`
- Not found handling: `404-page`
- Worker-first routing: `false`
- `workers_dev`: `true`（停止時は `false`）
- `preview_urls`: `false`

`auto-trailing-slash`は既存の`/about/`のようなディレクトリURLと`index.html`構成を維持します。`404-page`は最寄りの`404.html`を404ステータスで返します。Workerスクリプトを置かず、静的アセットを直接配信するため、将来APIを追加するまでは`run_worker_first`を有効にしません。

公開経路は `workers_dev`、Version / Preview URLは `preview_urls` で個別に制御します。公開チェックでは前者を明示的な真偽値に限定し、後者は常に `false` を要求します。管理画面だけで公開経路を無効化すると、次回デプロイで再有効化されるため、停止時は設定ファイルも更新します。

## 3. Cloudflare管理画面の設定値

現在の公開構成では次の値を使います。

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
| Production `workers.dev` URL | 有効 |
| Version / Preview URLs | 無効 |
| Custom Domains | なし |

Production branchへのpushはBuild command後にDeploy commandを実行します。SEO移行PRはオーナーが本番反映を承認するまでDraftのままにします。Preview Buildsは無効を維持します。

## 4. セキュリティ

Cloudflare出力の`_headers`で、CSP、クリックジャッキング防止、MIME sniffing防止、referrer制御、不要なブラウザ機能の無効化を設定します。現行サイトは同一オリジンのCSS・JavaScript・画像だけを実行・表示し、iframe、form、object、embedを使用していないため、このCSPと互換です。唯一のインラインstyle属性に対応するため`style-src`だけ`'unsafe-inline'`を許可しています。

認証情報は不要です。Cloudflareの自動生成Build tokenは管理画面側だけで保持し、リポジトリやBuild variablesへコピーしません。将来API・決済・在庫連携を追加する場合は、秘密値をWrangler設定の`vars`へ書かず、Cloudflare Secretsまたは連携先の安全な秘密管理を使用します。

## 5. SEO移行方針

正規URLは `https://retuneworks.retuneworks.workers.dev/` です。[旧URLと新URLの対応表](seo-url-map.md) に今回の51ページを記載しています。Cloudflareでは自己参照canonical、GitHub Pagesでは対応するCloudflareページへのクロスドメインcanonicalを返します。共用HTMLの `og:url` と既存の `og:image` もCloudflareに向けます。サイト内の通常の遷移は相対URLを用い、BOSSへのリンクはGitHub Pagesの絶対URLを維持します。

GitHub Pagesは静的ホスティングで、現在のリポジトリ直下からの公開構成には、個別パスに対する任意のHTTP 301/308を設定する手段がありません。旧ページは200で配信を継続し、JavaScript転送やホスト全体の転送、Search Consoleのアドレス変更は使いません。canonicalは検索エンジンへのシグナルで、恒久リダイレクトと同じ移行効果や切替時期は保証されません。旧ページを一律に `noindex` またはrobots.txtで遮断しません。[GitHub Pagesの概要](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Googleのサイト移行ガイド](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)

| ホスト | 配信元 | `/sitemap.xml` |
| --- | --- | --- |
| GitHub Pages | リポジトリ直下の `robots.txt` と `sitemap.xml` | BOSSデコーダーの既存4 URL |
| Cloudflare | `cloudflare/` の両ファイルを `public/` 直下にコピー | 正規化された公式HP 51 URL |

両ホストのrobots.txtはクロールを許可し、自ホストのサイトマップを参照します。旧公式HPのURLは正規URLを列挙する方針に従って旧サイトマップから外し、監視には対応表と旧Search Consoleプロパティを使用します。CloudflareのサイトマップからはBOSS、404、所有権確認ファイル、noindexページ、運用ファイルを除外します。両サイトマップは同じPythonスクリプトで生成し、Cloudflareに配信するファイルは内容を検証済みのソースとSHA-256で照合します。

### 商品・記事の追加

公開許可リストのカテゴリ配下に `index.html` を作り、そのディレクトリURLをCloudflare上のcanonicalと `og:url` に指定します。新カテゴリを追加する場合はビルド、プレビュー、サイトマップ生成の許可範囲を合わせてレビューします。商品詳細・販売済みアーカイブ・記事の追加や重要な内容更新では `python scripts/generate_sitemap.py` を実行し、両サイトマップの差分を確認します。インデックス対象外のページは `noindex` を指定します。`lastmod` はHTMLの変更履歴を参照し、今回のホスト名・`og:url` の変更と問い合わせリンクの相対化を除外します。画像だけを重要更新した場合は、該当ページの更新として内容も見直します。

### 承認後のSearch Console操作

1. URLプレフィックスに `https://retuneworks.retuneworks.workers.dev/` を追加します。旧GitHub Pagesプロパティは保持します。
2. 既存のGoogle確認HTMLは両ホストで配信を維持します。新プロパティの確認画面で別ファイルが指定された場合は、オーナーがそのHTMLを取得し、ファイル名・内容を維持したまま専用PRでビルドとプレビューの許可リストへ追加します。HTMLタグ方式なら指定タグをトップの `<head>` に追加するPRで対応できます。
3. マージ後のHTTP確認を終えてから、新プロパティで `sitemap.xml` を送信します。旧プロパティでは同じ旧サイトマップURLを継続利用し、BOSSの登録を維持します。
4. URL検査で新旧のホーム、代表記事、楽器ページを確認します。新URLのライブテストで取得可否とユーザー指定canonicalを確認し、代表ページは必要に応じてインデックス登録をリクエストします。Google選択canonicalは再クロール・インデックス処理後の結果で確認します。
5. 両プロパティのページ登録、クリック、表示回数を比較し、BOSSのパスは別集計にします。ホスト単位のアドレス変更は実行しません。[所有権確認](https://support.google.com/webmasters/answer/9008080) · [URL検査](https://support.google.com/webmasters/answer/9012289) · [サイトマップレポート](https://support.google.com/webmasters/answer/7451001)

### マージ後の確認とロールバック

GitHub PagesとCloudflareの自動デプロイを同じマージSHAで確認します。両ホストで代表ページの200とcanonical・OG、各robots.txtとサイトマップ、BOSSの4 URL、Google確認ファイル、Cloudflareの404とヘッダーを確認します。SEO設定に問題があれば、SEO移行PRをrevertするPRで共用HTML、旧サイトマップ、Cloudflareビルド設定をセットで戻します。両自動デプロイと旧canonicalの復旧を確認し、既に送信した新サイトマップはSearch Consoleで状態を見直します。公開経路そのものの緊急停止は第9節の手順を使います。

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
node scripts/check-preview.mjs --cloudflare-output
```

Wrangler自体の設定検証は、認証不要・デプロイなしの`npx wrangler deploy --dry-run`で行います。通常の`npx wrangler deploy`は承認前に実行しません。

## 9. 承認後の本番公開手順

1. Draft PRの差分、GitHub Actions、ローカル検証を確認します。Cloudflareで本番ビルドの対象が `main` であること、Preview BuildsとVersion / Preview URLsが無効で、追加ルートがないことを再確認します。
2. オーナーの一般公開承認後に公開PRをReadyにしてマージします。Git連携による `main` のProduction build/deployを待ち、マージSHAとCloudflareのBuild ID・Version ID、GitHub Pagesのジョブ結果を照合します。
3. 公開後の検証をすぐに実施し、以下の確認項目と結果を記録します。

### 公開後の確認

- `https://retuneworks.retuneworks.workers.dev/` と主要ページ・記事が200、`/about` が `/about/` へ転送、存在しないページは専用本文付き404であることを確認します。
- ブラウザのデスクトップ・モバイル表示で画像、CSS、モバイルメニューと主要導線を確認します。CSS・JS・画像を直接GETし、200と想定するContent-Typeを確認します。
- `curl -sS -D - -o /dev/null https://retuneworks.retuneworks.workers.dev/` で、CSP、Permissions-Policy、Referrer-Policy、`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY` の値を `cloudflare/_headers` と比較します。Windowsでは `curl.exe` と `NUL` を使用します。代表ページ・JSでも確認します。
- `/docs/cloudflare-workers-migration.md`、`/scripts/build-cloudflare.mjs`、`/wrangler.jsonc`、`/.env`、`/_headers` は配信されず404になること、取得したVersion IDに対応するVersion URLでサイトが配信されないことを確認します。
- robots.txtとsitemap.xmlが200で、自ホストのサイトマップを参照すること、両ホストの楽器関連ページがCloudflareの対応URLをcanonicalに指定することを確認します。楽器ページのBOSSリンクが従来どおりGitHub Pages上のデコーダーを開き、GitHub Pagesの主要ページとBOSSの4 URLが応答することを確認します。

### 緊急時の公開停止

1. Cloudflareの `retuneworks` → **Settings → Domains & Routes** でProductionの `workers.dev` を **Disable** にし、未認証の外部アクセスでサイト本文を配信しなくなったことを確認します。Preview / Version URLsも無効であることを確認します。
2. `workers_dev: true` のままの再デプロイは公開を復活させます。停止設定を反映するまで、Productionの **Disable builds** をONとして後続ビルドを一時停止し、進行中のビルドがあれば停止可否と結果を確認します。実行中のデプロイ後にもURLを再確認します。
3. `workers_dev: false` に戻す修正PRを作り、`preview_urls: false` を維持して検証・承認後にマージします。停止設定が最新mainに入ったことを確認してからProduction buildsを再開します。次のデプロイが停止設定のSHAを対象とすること、Production URLが非公開でGitHub Pagesは200であることを確認します。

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

## 旧AIページの移行

旧AIのトップ・一覧・43記事の計45件は、GitHub Pagesで従来の本文とURLを維持し、対応する新URLへのcanonicalと移転案内を付けます。Cloudflareでは各ページのディレクトリURL、末尾スラッシュなし、index.htmlの3形式に個別301を設定します。クエリは移行先へ引き継ぎます。リダイレクト設定はビルドで生成され、内部用の検証表は公開成果物に含めません。新旧ホストとも対象URLをrobots.txtで遮断しません。canonicalの採用はGoogleが判断します。

移行開始前に、別途承認のうえSearch Consoleの公開URLテストで新サイトのトップ・一覧・代表記事のクロール可否、送信済みサイトマップの取得状況を確認します。公開後は自動デプロイされたmain SHA、Cloudflareの301と移行先の200、GitHub Pagesの200とcanonical、BOSSの4 URLを確認します。Search Consoleで新旧URLのGoogle選択canonicalとインデックス推移を追跡します。ホスト全体のアドレス変更は使いません。

問題時は公開した移行PRをrevertするPRを作成し、承認後にGit連携で反映します。WorkersとGitHub Pagesの復旧をそれぞれ確認し、301がキャッシュされた利用者のため移行先の200も維持します。
