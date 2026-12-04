# タバタタイマー

5秒の準備から始まるインターバルトレーニング用のPWAです。運動時間、通常休憩時間、ラウンド数、セット数、セット間休憩を設定できます。有効な入力値とミュートはブラウザに自動保存されます。実行中に再読み込みすると設定画面から始まります。

## ローカルで起動

Node.js 24 を使い、このリポジトリのルートで実行します。依存パッケージのインストールやビルドは不要です。

```powershell
node tools/chatgpt-serve.mjs
```

[http://127.0.0.1:8000/](http://127.0.0.1:8000/) をブラウザで開きます。`Ctrl+C` でサーバーを停止します。Service Worker の確認にはローカル HTTP または公開先の HTTPS を使用します。

GitHub Pages のプロジェクトサイトと同じサブパス構成をローカルで試す場合は、次のコマンドを使います。[http://127.0.0.1:8001/taata_timer/](http://127.0.0.1:8001/taata_timer/)

```powershell
node tools/chatgpt-serve.mjs 8001 taata_timer
```

## テスト

```powershell
node --test
```

Node.js 24 で21件通過しました。区間生成、合計時間、入力範囲、遅延時の区間遷移、一時停止・再開・スキップ、効果音の重複防止と予約解除、設定の保存・復元、Wake Lock の取得・解放・再取得を対象にしています。時間、音声出力、Wake Lock の API 呼び出しはテスト用の実装で検証します。

Windows のPCブラウザで、以下の操作を確認しました。

| 確認項目 | 操作と期待結果 |
| --- | --- |
| 入力と合計時間 | 初期表示は `3:55`。3ラウンド・2セットにすると `3:45`。運動時間を `0` にすると START が無効になり、合計は `—`。セット数1ではセット間休憩の入力が無効。 |
| 一時停止とスキップ | 運動中に一時停止すると残り時間を保持。停止中のスキップで休憩の開始時点に進み、停止を維持。最終運動をスキップすると COMPLETE。 |
| 途中終了と再開 | 確認をキャンセルすると確認前の実行・停止状態に復帰。承認すると設定画面に戻り、再度 START で準備5秒から開始。 |
| ミュートと保存 | 設定画面のミュートはタイマー画面に反映。タイマー画面で変更した値と設定値は再読み込み後も復元。 |
| 縦横の切り替え | 運動中に `320×568` から `568×320` に切り替え、カウントを維持。円形表示から横長ゲージに変わり、操作ボタンは画面内に表示。 |
| オフライン起動 | サブパスでオンライン起動し、キャッシュ完了後にサーバーを停止。開き直した画面で START を押すと COMPLETE まで進む。 |

オフラインを再検証するには、ブラウザの開発者ツールで Service Worker が有効になるのを確認してからサーバーを停止し、通常の再読み込みを行います。

## GitHub Pages で公開

1. GitHub で公開先のリポジトリを用意します。Pages の公開範囲は GitHub のプランや組織設定に従います。 [GitHub Pages の発行ソース](https://docs.github.com/ja/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
2. `index.html` がリポジトリのルートにある状態でコミットし、GitHub にプッシュします。新規リポジトリの場合の例です。`OWNER` と `REPO` は公開先に置き換えます。

   ```powershell
   git init -b main
   git add -- index.html style.css app.js timer.js audio.js storage.js wake-lock.js manifest.json sw.js icons tests tools README.md SPEC.md
   git commit -m "Add Tabata timer PWA"
   git remote add origin https://github.com/OWNER/REPO.git
   git push -u origin main
   ```

3. リポジトリの **Settings → Pages** で **Deploy from a branch** を選び、ブランチを `main`、フォルダーを `/(root)` にして保存します。 [ブランチから公開する手順](https://docs.github.com/ja/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#ブランチからの公開)
4. デプロイ完了後、Pages に表示された HTTPS URL を開きます。通常のプロジェクトサイトでは `https://OWNER.github.io/REPO/` です。 [HTTPS を使用する手順](https://docs.github.com/ja/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https)

配信するファイルを変更したときは `sw.js` のキャッシュ名のバージョン（例 `v1` → `v2`）を更新します。新しい Service Worker は、既存のページが閉じられるまで待機します。トレーニング中のページを強制再読み込みする処理はありません。

## iPhone のホーム画面に追加

1. Safari で公開先の HTTPS URL を開きます。
2. 共有メニューから **ホーム画面に追加** を選びます。**Webアプリとして開く** が表示される場合はオンにし、**追加** を押します。 [Apple のホーム画面追加手順](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/27/ios/27)
3. ホーム画面のアイコンからオンラインで一度開きます。オフライン起動の確認はキャッシュ完了後に行います。

## 実機での確認と制約

GitHub Pages への公開と iPhone 実機テストは未実施です。PC では効果音の生成・予約解除と Wake Lock の取得・解放を自動テストしました。実際の聞こえ方と画面の点灯は、iPhone の Safari とホーム画面から起動した PWA の両方で確認します。

- 準備・運動・通常休憩・セット間休憩の残り3・2・1秒、区間切り替え、完了の音を確認します。音楽アプリで再生しながら試し、音楽の中断や音量の変化を記録します。対応ブラウザでは Audio Session の `ambient` を使います。音の併用可否はOSとブラウザに依存します。 [W3C Audio Session](https://www.w3.org/TR/audio-session/)
- 対応端末では、実行中と一時停止中に画面が点灯し続け、途中終了と完了で消灯防止が解除されるか確認します。画面を別のアプリから戻したときの再取得も確認します。消灯防止の可否は、ブラウザや端末の電源状態に依存します。 [W3C Screen Wake Lock](https://www.w3.org/TR/screen-wake-lock/)
- 機内モードで再起動し、設定画面からトレーニングを完了できるか確認します。トレーニング中は画面を表示したまま使用します。画面ロックや OS のサスペンド中はタイマーの実行や効果音が制限される場合があります。
