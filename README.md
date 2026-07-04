# ポモドーロタイマー

勉強時間を教材ごとに記録できる、自分用のポモドーロタイマーアプリ(Expo / React Native)。

## 特徴

- **ポモドーロタイマー**: 作業 → 小休憩を繰り返し、設定した回数ごとに長休憩。集中は黒画面、休憩は白画面にふわっと反転。
- **教材ごとの時間記録**: 分野 → 勉強内容 → 教材(例: IT → 応用情報 → 参考書)を登録し、選んでタイマーを回すと作業時間が教材に蓄積。上位階層は配下の合計を表示。
- **設定**: 作業・小休憩・長休憩の長さ、長休憩を挟む間隔を変更可能。
- **横画面モード**: 横向きにするとタイマーだけの全画面表示。画面タップでコントロール表示。
- **通知**: 終了時にバイブで通知(音なし)。データは端末内に保存。

## 開発

```bash
npm install
npx expo start        # Expo Go でQRを読んで実機確認(必要なら --tunnel)
```

## APK ビルド

```bash
npm install -g eas-cli
eas login
eas build -p android --profile preview   # クラウドビルド、完了後にAPKリンク
```

## 技術

Expo SDK 57 / React Native / AsyncStorage(ローカル保存)/ expo-notifications / expo-screen-orientation
