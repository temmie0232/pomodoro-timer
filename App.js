import { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  Animated,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  Vibration,
  View,
} from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import LibraryModal from './components/LibraryModal';
import SettingsModal from './components/SettingsModal';
import { cancelScheduled, scheduleTimerEnd, setupNotifications } from './lib/notifications';
import { defaultSettings, emptyData, fmtTotal, loadData, newId, resolveSelection, saveData } from './lib/store';

// 黒地でも白地でも見える中間グレー(テーマ反転中もそのまま使える)
const ICON_COLOR = '#8a8a8a';

const MODE_LABEL = { work: 'FOCUS', short: 'BREAK', long: 'LONG BREAK' };
// 集中=黒基調、休憩=白基調。モード切替時はこの2つの間をふわっとクロスフェードする
const THEME = {
  work: { accent: '#ff5c5c', bar: 'light' },
  short: { accent: '#0d9488', bar: 'dark' },
  long: { accent: '#2563eb', bar: 'dark' },
};

const fmtClock = (ms) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
};

export default function App() {
  const [mode, setMode] = useState('work');
  const [running, setRunning] = useState(false);
  const [remaining, setRemaining] = useState(defaultSettings.workMin * 60000);
  const [doneCount, setDoneCount] = useState(0);
  const [data, setData] = useState(emptyData);
  const [loaded, setLoaded] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(false); // 横向き時のコントロール表示
  const endsAtRef = useRef(null);
  const notifIdRef = useRef(null);
  const workStartRemainingRef = useRef(null); // 作業セグメント開始時の残り時間(蓄積計算用)
  const hideControlsRef = useRef(null);
  const themeAnim = useRef(new Animated.Value(0)).current; // 0=集中(黒) 1=休憩(白)

  useEffect(() => () => clearTimeout(hideControlsRef.current), []);

  // 設定値(分)から各モードの長さ(ミリ秒)と長休憩の間隔を導出する
  const durations = {
    work: data.settings.workMin * 60000,
    short: data.settings.shortMin * 60000,
    long: data.settings.longMin * 60000,
  };
  const longEvery = data.settings.longEvery;

  // 待機中(未計測)に設定やモードが変わったら残り時間を新しい長さに合わせる。
  // 一時停止中(endsAtRef が残っている)はカウントを保持したいので触らない
  useEffect(() => {
    if (!running && endsAtRef.current === null) {
      setRemaining(durations[mode]);
    }
  }, [data.settings.workMin, data.settings.shortMin, data.settings.longMin, mode, running, loaded]);

  // モードが変わったら黒⇔白をゆっくり反転させる
  useEffect(() => {
    Animated.timing(themeAnim, {
      toValue: mode === 'work' ? 0 : 1,
      duration: 1000,
      useNativeDriver: false, // 色のアニメーションはネイティブドライバ非対応
    }).start();
  }, [mode]);

  useEffect(() => {
    loadData().then((d) => {
      setData(d);
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (loaded) saveData(data);
  }, [data, loaded]);

  useEffect(() => {
    setupNotifications().catch(() => {});
  }, []);

  useEffect(() => {
    if (running) activateKeepAwakeAsync();
    else deactivateKeepAwake();
  }, [running]);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const left = endsAtRef.current - Date.now();
      if (left <= 0) finish();
      else setRemaining(left);
    };
    const id = setInterval(tick, 250);
    // バックグラウンド復帰時に表示を即追いつかせる
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') tick();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [running, mode, doneCount]);

  const update = (fn) => {
    setData((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      fn(next);
      return next;
    });
  };

  // 選択中の教材に作業時間を積む
  const addTime = (ms) => {
    setData((prev) => {
      const r = resolveSelection(prev, prev.selection);
      if (!r) return prev;
      const next = JSON.parse(JSON.stringify(prev));
      resolveSelection(next, next.selection).material.totalMs += ms;
      return next;
    });
  };

  // 作業セグメントの経過分を記録(休憩中は何もしない)
  const recordElapsed = (leftMs) => {
    if (mode !== 'work' || workStartRemainingRef.current == null) return;
    const elapsed = workStartRemainingRef.current - Math.max(0, leftMs);
    workStartRemainingRef.current = null;
    if (elapsed >= 1000) addTime(elapsed);
  };

  const cancelNotification = () => {
    cancelScheduled(notifIdRef.current);
    notifIdRef.current = null;
  };

  const switchMode = (next) => {
    setMode(next);
    setRemaining(durations[next]);
    endsAtRef.current = null;
  };

  const finish = () => {
    Vibration.vibrate([0, 400, 250, 400]);
    recordElapsed(0);
    setRunning(false);
    if (mode === 'work') {
      const n = doneCount + 1;
      setDoneCount(n);
      switchMode(n % longEvery === 0 ? 'long' : 'short');
    } else {
      switchMode('work');
    }
  };

  const start = async () => {
    endsAtRef.current = Date.now() + remaining;
    if (mode === 'work') workStartRemainingRef.current = remaining;
    setRunning(true);
    try {
      notifIdRef.current = await scheduleTimerEnd(
        mode === 'work' ? '作業おつかれさま!' : '休憩おわり!',
        mode === 'work' ? '休憩しましょう ☕' : '次のポモドーロへ 🍅',
        Math.round(remaining / 1000),
      );
    } catch {
      // 通知が使えなくてもタイマー自体は動かす
    }
  };

  const currentLeft = () =>
    running && endsAtRef.current ? Math.max(0, endsAtRef.current - Date.now()) : remaining;

  const pause = () => {
    const left = currentLeft();
    recordElapsed(left);
    setRemaining(left);
    setRunning(false);
    cancelNotification();
  };

  const reset = () => {
    recordElapsed(currentLeft());
    setRunning(false);
    setRemaining(durations[mode]);
    endsAtRef.current = null;
    cancelNotification();
  };

  const skip = () => {
    recordElapsed(currentLeft());
    setRunning(false);
    cancelNotification();
    if (mode === 'work') {
      switchMode(doneCount % longEvery === longEvery - 1 ? 'long' : 'short');
    } else {
      switchMode('work');
    }
  };

  // タイマー動作中に教材を切り替えたら、そこまでの分は前の教材に記録する
  const selectMaterial = (sel) => {
    if (running && mode === 'work') {
      const left = currentLeft();
      recordElapsed(left);
      workStartRemainingRef.current = left;
    }
    update((d) => {
      d.selection = sel;
    });
  };

  const onAdd = (path, name) => {
    update((d) => {
      if (path.length === 0) {
        d.genres.push({ id: newId(), name, subjects: [] });
      } else if (path.length === 1) {
        d.genres.find((g) => g.id === path[0])?.subjects.push({ id: newId(), name, materials: [] });
      } else {
        d.genres
          .find((g) => g.id === path[0])
          ?.subjects.find((s) => s.id === path[1])
          ?.materials.push({ id: newId(), name, totalMs: 0 });
      }
    });
  };

  const onDelete = (path, id) => {
    update((d) => {
      if (path.length === 0) {
        d.genres = d.genres.filter((g) => g.id !== id);
      } else if (path.length === 1) {
        const g = d.genres.find((g) => g.id === path[0]);
        if (g) g.subjects = g.subjects.filter((s) => s.id !== id);
      } else {
        const s = d.genres.find((g) => g.id === path[0])?.subjects.find((s) => s.id === path[1]);
        if (s) s.materials = s.materials.filter((m) => m.id !== id);
      }
      // 選択中のものが消えたら選択解除
      if (!resolveSelection(d, d.selection)) d.selection = null;
    });
  };

  const setSetting = (key, value) => {
    update((d) => {
      d.settings[key] = value;
    });
  };

  const { width, height } = useWindowDimensions();
  const landscape = width > height;

  if (!loaded) return <View style={styles.loading} />;

  const sel = resolveSelection(data, data.selection);
  const accent = THEME[mode].accent;

  // 黒⇔白のクロスフェード。文字色は中間点付近で素早く入れ替えて、灰色地に灰色文字で
  // 見えなくなる時間を最小にする
  const animBg = themeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['#000000', '#ffffff'],
  });
  const animFg = themeAnim.interpolate({
    inputRange: [0, 0.45, 0.55, 1],
    outputRange: ['#ffffff', '#ffffff', '#000000', '#000000'],
  });
  const animDim = themeAnim.interpolate({
    inputRange: [0, 0.45, 0.55, 1],
    outputRange: ['#666666', '#666666', '#999999', '#999999'],
  });
  const animBorder = themeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['#222222', '#dddddd'],
  });

  // タップでコントロールを一時表示し、数秒後に自動で消す
  const showControls = () => {
    setControlsVisible(true);
    clearTimeout(hideControlsRef.current);
    hideControlsRef.current = setTimeout(() => setControlsVisible(false), 4000);
  };

  const toggleControls = () => {
    if (controlsVisible) {
      clearTimeout(hideControlsRef.current);
      setControlsVisible(false);
    } else {
      showControls();
    }
  };

  // 縦↔横を手動で切り替える(自動回転オフでも強制的に向きを固定できる)
  const toggleOrientation = async () => {
    try {
      await ScreenOrientation.lockAsync(
        landscape
          ? ScreenOrientation.OrientationLock.PORTRAIT_UP
          : ScreenOrientation.OrientationLock.LANDSCAPE,
      );
    } catch {
      // 切り替えに失敗してもアプリは継続
    }
  };

  // 横向きのときはタイマーだけを全画面表示
  if (landscape) {
    return (
      <Animated.View style={[styles.landscapeContainer, { backgroundColor: animBg }]}>
        <StatusBar style={THEME[mode].bar} hidden />
        <Pressable style={styles.landscapeInner} onPress={toggleControls}>
          {controlsVisible && (
            <Text style={[styles.landscapeMode, { color: accent }]}>{MODE_LABEL[mode]}</Text>
          )}
          <Animated.Text
            style={[styles.landscapeTime, { color: animFg, fontSize: Math.round(height * 0.45) }]}
          >
            {fmtClock(remaining)}
          </Animated.Text>
          {controlsVisible && (
            <Pressable
              onPress={() => { toggleOrientation(); }}
              hitSlop={12}
              style={({ pressed }) => [styles.iconBtn, styles.landscapeRotate, pressed && styles.iconBtnPressed]}
            >
              <MaterialIcons name="screen-rotation" size={20} color={ICON_COLOR} />
            </Pressable>
          )}
          {controlsVisible && (
            <View style={styles.landscapeControls}>
              <Pressable onPress={() => { reset(); showControls(); }} hitSlop={12}>
                <Animated.Text style={[styles.landscapeButton, { color: animDim }]}>
                  リセット
                </Animated.Text>
              </Pressable>
              <Pressable onPress={() => { (running ? pause : start)(); showControls(); }} hitSlop={12}>
                <Animated.Text
                  style={[styles.landscapePrimary, { backgroundColor: animFg, color: animBg }]}
                >
                  {running ? '一時停止' : 'スタート'}
                </Animated.Text>
              </Pressable>
              <Pressable onPress={() => { skip(); showControls(); }} hitSlop={12}>
                <Animated.Text style={[styles.landscapeButton, { color: animDim }]}>
                  スキップ
                </Animated.Text>
              </Pressable>
            </View>
          )}
        </Pressable>
      </Animated.View>
    );
  }

  const cycleDone =
    mode !== 'work' && doneCount > 0 && doneCount % longEvery === 0
      ? longEvery
      : doneCount % longEvery;

  return (
    <Animated.View style={[styles.container, { backgroundColor: animBg }]}>
      <StatusBar style={THEME[mode].bar} />

      <View style={styles.topBar}>
        <View style={styles.topSideLeft}>
          <Pressable
            onPress={toggleOrientation}
            hitSlop={12}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
          >
            <MaterialIcons name="screen-rotation" size={20} color={ICON_COLOR} />
          </Pressable>
        </View>

        <Pressable onPress={() => setLibraryOpen(true)} hitSlop={8} style={styles.chipWrap}>
          <Animated.View style={[styles.chip, { borderColor: animBorder }]}>
            {sel ? (
              <>
                <Animated.Text style={[styles.chipPath, { color: animDim }]}>
                  {sel.genre.name} / {sel.subject.name}
                </Animated.Text>
                <Animated.Text style={[styles.chipMaterial, { color: animFg }]}>
                  {sel.material.name}
                </Animated.Text>
                <Animated.Text style={[styles.chipTotal, { color: animDim }]}>
                  合計 {fmtTotal(sel.material.totalMs)}
                </Animated.Text>
              </>
            ) : (
              <Animated.Text style={[styles.chipEmpty, { color: animDim }]}>
                ＋ 教材を選ぶ
              </Animated.Text>
            )}
          </Animated.View>
        </Pressable>

        <View style={styles.topSide}>
          <Pressable
            onPress={() => setSettingsOpen(true)}
            hitSlop={12}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
          >
            <Ionicons name="settings-outline" size={20} color={ICON_COLOR} />
          </Pressable>
        </View>
      </View>

      <View style={styles.center}>
        <Text style={[styles.modeLabel, { color: accent }]}>{MODE_LABEL[mode]}</Text>
        <View style={styles.dots}>
          {Array.from({ length: longEvery }, (_, i) => (
            <Animated.View
              key={i}
              style={[
                styles.dot,
                { borderColor: animBorder },
                i < cycleDone && { backgroundColor: accent, borderColor: accent },
              ]}
            />
          ))}
        </View>
        <Animated.Text style={[styles.time, { color: animFg }]}>
          {fmtClock(remaining)}
        </Animated.Text>
      </View>

      <View style={styles.controls}>
        <Pressable onPress={reset} hitSlop={12} style={styles.sideButton}>
          <Animated.Text style={[styles.sideButtonText, { color: animDim }]}>
            リセット
          </Animated.Text>
        </Pressable>

        <Pressable onPress={running ? pause : start}>
          {({ pressed }) => (
            <Animated.View
              style={[styles.mainButton, { backgroundColor: animFg }, pressed && { opacity: 0.8 }]}
            >
              <Animated.Text style={[styles.mainButtonText, { color: animBg }]}>
                {running ? '一時停止' : 'スタート'}
              </Animated.Text>
            </Animated.View>
          )}
        </Pressable>

        <Pressable onPress={skip} hitSlop={12} style={styles.sideButton}>
          <Animated.Text style={[styles.sideButtonText, { color: animDim }]}>
            スキップ
          </Animated.Text>
        </Pressable>
      </View>

      <LibraryModal
        visible={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        data={data}
        selection={data.selection}
        onSelectMaterial={selectMaterial}
        onAdd={onAdd}
        onDelete={onDelete}
      />

      <SettingsModal
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={data.settings}
        onChange={setSetting}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: '#000',
  },
  container: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 84,
    paddingBottom: 64,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 16,
  },
  topSide: {
    width: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  topSideLeft: {
    width: 44,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(128,128,128,0.16)',
  },
  iconBtnPressed: {
    backgroundColor: 'rgba(128,128,128,0.32)',
  },
  chipWrap: {
    flex: 1,
    alignItems: 'center',
  },
  chip: {
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
    minWidth: 220,
  },
  chipPath: {
    fontSize: 12,
  },
  chipMaterial: {
    fontSize: 17,
    fontWeight: '600',
    marginTop: 2,
  },
  chipTotal: {
    fontSize: 13,
    marginTop: 4,
  },
  chipEmpty: {
    fontSize: 15,
    paddingVertical: 10,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeLabel: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 6,
  },
  dots: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
  },
  time: {
    fontSize: 92,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
    marginTop: 6,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 28,
  },
  mainButton: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainButtonText: {
    fontSize: 19,
    fontWeight: '700',
  },
  sideButton: {
    width: 72,
    alignItems: 'center',
  },
  sideButtonText: {
    fontSize: 14,
  },
  landscapeContainer: {
    flex: 1,
  },
  landscapeInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  landscapeMode: {
    position: 'absolute',
    top: '9%',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 8,
  },
  landscapeTime: {
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
  },
  landscapeRotate: {
    position: 'absolute',
    top: '9%',
    left: '6%',
  },
  landscapeControls: {
    position: 'absolute',
    bottom: '8%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 44,
  },
  landscapeButton: {
    fontSize: 16,
    paddingVertical: 8,
  },
  landscapePrimary: {
    fontSize: 16,
    fontWeight: '700',
    borderRadius: 24,
    paddingVertical: 10,
    paddingHorizontal: 28,
    overflow: 'hidden',
  },
});
