import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'pomodoro-library-v1';

export const defaultSettings = {
  workMin: 25, // 作業(分)
  shortMin: 5, // 小休憩(分)
  longMin: 15, // 長休憩(分)
  longEvery: 4, // 何回の作業ごとに長休憩を挟むか
};

export const emptyData = { genres: [], selection: null, settings: { ...defaultSettings } };

export const newId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export async function loadData() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return { genres: [], selection: null, settings: { ...defaultSettings } };
    const parsed = JSON.parse(raw);
    return {
      genres: parsed.genres ?? [],
      selection: parsed.selection ?? null,
      // 古い保存データに settings が無くてもデフォルトで補完する
      settings: { ...defaultSettings, ...(parsed.settings ?? {}) },
    };
  } catch {
    return { genres: [], selection: null, settings: { ...defaultSettings } };
  }
}

export async function saveData(data) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(data));
  } catch {}
}

export const sumSubject = (s) => s.materials.reduce((a, m) => a + m.totalMs, 0);
export const sumGenre = (g) => g.subjects.reduce((a, s) => a + sumSubject(s), 0);

// selection {genreId, subjectId, materialId} を実体に解決する。消えていたら null
export function resolveSelection(data, sel) {
  if (!sel) return null;
  const genre = data.genres.find((g) => g.id === sel.genreId);
  const subject = genre?.subjects.find((s) => s.id === sel.subjectId);
  const material = subject?.materials.find((m) => m.id === sel.materialId);
  return material ? { genre, subject, material } : null;
}

export function fmtTotal(ms) {
  const min = Math.floor(ms / 60000);
  const h = Math.floor(min / 60);
  return h > 0 ? `${h}時間${min % 60}分` : `${min}分`;
}
