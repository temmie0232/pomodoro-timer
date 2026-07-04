import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Expo Go (Android, SDK 53+) では expo-notifications が読み込み時点でエラーを投げるため、
// Expo Go 上ではモジュール自体をロードせず通知なしで動かす。APKビルドでは全機能が有効。
const isExpoGo = Constants.executionEnvironment === 'storeClient';
const Notifications = isExpoGo ? null : require('expo-notifications');

export async function setupNotifications() {
  if (!Notifications) return;
  // フォアグラウンド中はアプリ内のバイブで知らせるので、通知バナーは出さない
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    // 音なし・バイブのみのチャンネル(Androidは一度作ったチャンネル設定を変更できないためidで区別)
    await Notifications.setNotificationChannelAsync('timer-silent', {
      name: 'タイマー',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 400, 250, 400],
      sound: null,
      enableVibrate: true,
    });
  }
  await Notifications.requestPermissionsAsync();
}

// タイマー終了時刻に通知を予約し、キャンセル用IDを返す(Expo Go では null)
export async function scheduleTimerEnd(title, body, seconds) {
  if (!Notifications) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body, sound: false },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      channelId: 'timer-silent',
      seconds: Math.max(1, seconds),
    },
  });
}

export function cancelScheduled(id) {
  if (!Notifications || !id) return;
  Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}
