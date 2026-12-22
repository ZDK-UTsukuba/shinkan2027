# 筑波大学 新歓Web 2027

[2026年版](https://shinkan-web.zdk.tsukuba.ac.jp/) の Astro コンポーネントとスタイルを引き継いだ静的サイトです。[受付・審査と公開の手順](../platform/SHINKAN2027.md) は platform 側にあります。

## 架空の4団体で画面を確認する

```sh
npm ci
npm test
npm run demo
npm run preview
```

`http://127.0.0.1:4321` を開きます。実演用の入力は `sample.json`、出力は `demo-dist/` です。実演用データと注意書きは通常の公開候補に含まれません。

## 実験用 Platform の承認結果をデモに反映する

Node.js 24 で、実験専用の SQLite ファイルと、この PC の LAN アドレス（`LAN_IP`）を指定します。通常のプレビューと同じ 4321 番を使うので、どちらか一方を起動してください。

```sh
node preview.mjs --live-demo /path/to/experiment/platform.db "$LAN_IP"
node --test live-demo.test.mjs
```

IP アドレスを省略するとこの PC だけで表示します。指定時は同じ LAN からも認証なしで閲覧できるため、実運用の DB は使わないでください。

- 架空の4団体に、2027 年度の「資格あり」「確認中」で、提出済みかつ承認済み原稿がある団体を加えます。辞退・取り下げ・資格なし・協議中の団体は除きます。
- 原稿・写真・活動予定は承認済みの最新版を表示します。審査待ちや差し戻し中は前の承認版を維持し、中止が承認された予定は取り除きます。
- 2 秒ごとに DB の変更を読み取り専用で確認します。ビルドが成功したらプレビューを切り替え、開いているページも自動更新します。通常の公開操作や配信先には影響しません。

## 公開候補から生成する

platform が原稿の承認後に作成する候補フォルダーを指定します。`candidate.json` と参照する `images/<SHA-256>.jpg` が必要です。`SITE_URL` には公開サイトの URL を指定します。既定値はローカル確認用です。

```sh
node build.mjs /path/to/release-1
node preview.mjs /path/to/demo
```

- ビルド単独では配信先を切り替えません。出力する `dist/` は新規作成します。既存の候補は上書きしません。プレビューに渡すのは `current-2027` があるディレクトリです。
- `build.mjs` が一時ディレクトリに Astro のページ階層を組み立て、終了時に片付けます。編集対象はこのフォルダー直下の `.astro`、`.css`、`.js`、`.mjs` です。
- `contract.mjs` で公開項目、公開 ID、転送先、出演枠などを照合します。`organizations.json` は `year`、`organizations`、`redirects` の3項目を持ちます。画像はハッシュ順の参照、タグは文字列配列です。年度番号や招待 ID、ユーザー識別子は含みません。
- `timetable.json` は2027年度の確定前なので空です。出演枠は `{"time":"10:00","title":"演奏","orgPageId":"g2027a"}` の形で登録し、リンクが不要な場合は `orgPageId` を `null` にします。未掲載の団体を指す場合はビルドを中止します。
- 一覧には検索用の文字列を含め、半日ごとの並べ替え、絞り込み、同一オリジンの `favoriteGroups` 移行をブラウザで行います。`_redirects` の転送ルールを処理できる配信先を想定します。未掲載の旧 URL にはその理由を表示しません。
- 紹介文は Markdown を HTML に変換して許可項目に絞ります。外部埋め込みは無効です。運営画面にはエスケープした原文と差分を表示します。告知は `activities.json` から独立して読み込み、取得に失敗したときも紹介文を表示します。
- 2026年度の Header、Heart、Search、Card、Layout、詳細、案内ページと CSS を2027年用に調整しました。既存の色、書体、縦書き、モバイル表示を維持し、フォントはビルドに含めます。前年の計測タグや旧年度の告知は含めません。
- ソースのライセンスは [LICENCE](LICENCE) を参照してください。ロゴ等は別管理です。既定では `../shinkan2026/public` を参照し、単独で取得した場合は同じ素材のある `public/` を使います。`BRAND_DIR` に `logo.svg`、`logo_horizontal.svg`、`favicon.svg` のあるディレクトリを指定できます。本公開前に制作主体の表記と素材の利用許諾を確認してください（U17）。
