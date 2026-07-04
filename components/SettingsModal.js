import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

const ROWS = [
  { key: 'workMin', label: '作業', unit: '分', min: 1, max: 90 },
  { key: 'shortMin', label: '小休憩', unit: '分', min: 1, max: 60 },
  { key: 'longMin', label: '長休憩', unit: '分', min: 1, max: 60 },
  { key: 'longEvery', label: '長休憩まで', unit: '回', min: 2, max: 8 },
];

// 作業・休憩の長さと、長休憩を挟む間隔を調整するシート
export default function SettingsModal({ visible, onClose, settings, onChange }) {
  // 1サイクルのリズムをプレビュー表示(例: 25・5・25・5・25・5・25・15)
  const preview = [];
  for (let i = 1; i <= settings.longEvery; i++) {
    preview.push(settings.workMin);
    preview.push(i === settings.longEvery ? settings.longMin : settings.shortMin);
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.title}>設定</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={styles.close}>閉じる</Text>
          </Pressable>
        </View>

        {ROWS.map((row) => {
          const value = settings[row.key];
          return (
            <View key={row.key} style={styles.row}>
              <Text style={styles.label}>{row.label}</Text>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => onChange(row.key, Math.max(row.min, value - 1))}
                  style={styles.stepBtn}
                  hitSlop={8}
                >
                  <Text style={styles.stepText}>−</Text>
                </Pressable>
                <Text style={styles.value}>
                  {value}
                  <Text style={styles.unit}> {row.unit}</Text>
                </Text>
                <Pressable
                  onPress={() => onChange(row.key, Math.min(row.max, value + 1))}
                  style={styles.stepBtn}
                  hitSlop={8}
                >
                  <Text style={styles.stepText}>＋</Text>
                </Pressable>
              </View>
            </View>
          );
        })}

        <Text style={styles.previewLabel}>1サイクル</Text>
        <Text style={styles.preview}>{preview.join(' · ')} 分</Text>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  sheet: {
    backgroundColor: '#111',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 36,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  title: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
  },
  close: {
    color: '#999',
    fontSize: 15,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#2a2a2a',
  },
  label: {
    color: '#eee',
    fontSize: 16,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1e1e1e',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {
    color: '#fff',
    fontSize: 22,
    lineHeight: 24,
  },
  value: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
    minWidth: 56,
    textAlign: 'center',
  },
  unit: {
    color: '#888',
    fontSize: 13,
    fontWeight: '400',
  },
  previewLabel: {
    color: '#666',
    fontSize: 12,
    marginTop: 22,
  },
  preview: {
    color: '#bbb',
    fontSize: 15,
    marginTop: 6,
  },
});
