import { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { fmtTotal, sumGenre, sumSubject } from '../lib/store';

const LEVEL_NAME = ['分野', '勉強内容', '教材'];

// 3階層(分野 > 勉強内容 > 教材)をドリルダウンで選択・追加・削除するシート
export default function LibraryModal({ visible, onClose, data, selection, onSelectMaterial, onAdd, onDelete }) {
  const [path, setPath] = useState([]); // [] | [genreId] | [genreId, subjectId]
  const [input, setInput] = useState('');

  useEffect(() => {
    if (visible) {
      // 選択中の教材があればその階層から開く
      setPath(selection ? [selection.genreId, selection.subjectId] : []);
      setInput('');
    }
  }, [visible]);

  const genre = data.genres.find((g) => g.id === path[0]);
  const subject = genre?.subjects.find((s) => s.id === path[1]);
  const level = path.length;
  const items = level === 0 ? data.genres : level === 1 ? (genre?.subjects ?? []) : (subject?.materials ?? []);
  const title = level === 0 ? '分野' : level === 1 ? genre?.name : subject?.name;

  const timeOf = (item) =>
    level === 0 ? sumGenre(item) : level === 1 ? sumSubject(item) : item.totalMs;

  const handlePress = (item) => {
    if (level < 2) {
      setPath([...path, item.id]);
      setInput('');
    } else {
      onSelectMaterial({ genreId: path[0], subjectId: path[1], materialId: item.id });
      onClose();
    }
  };

  const handleLongPress = (item) => {
    Alert.alert('削除', `「${item.name}」を削除しますか?\n蓄積した時間も消えます。`, [
      { text: 'キャンセル', style: 'cancel' },
      { text: '削除', style: 'destructive', onPress: () => onDelete(path, item.id) },
    ]);
  };

  const handleAdd = () => {
    const name = input.trim();
    if (!name) return;
    onAdd(path, name);
    setInput('');
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.header}>
          {level > 0 ? (
            <Pressable onPress={() => setPath(path.slice(0, -1))} hitSlop={12}>
              <Text style={styles.back}>‹ 戻る</Text>
            </Pressable>
          ) : (
            <View style={{ width: 60 }} />
          )}
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={styles.close}>閉じる</Text>
          </Pressable>
        </View>

        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <Text style={styles.empty}>まだありません。下から追加してください。</Text>
          }
          renderItem={({ item }) => {
            const selected = level === 2 && selection?.materialId === item.id;
            return (
              <Pressable
                onPress={() => handlePress(item)}
                onLongPress={() => handleLongPress(item)}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              >
                <Text style={[styles.rowName, selected && styles.rowSelected]} numberOfLines={1}>
                  {selected ? '● ' : ''}{item.name}
                </Text>
                <Text style={styles.rowTime}>{fmtTotal(timeOf(item))}</Text>
                {level < 2 && <Text style={styles.chevron}>›</Text>}
              </Pressable>
            );
          }}
        />

        <View style={styles.addRow}>
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder={`新しい${LEVEL_NAME[level]}`}
            placeholderTextColor="#555"
            onSubmitEditing={handleAdd}
            returnKeyType="done"
          />
          <Pressable onPress={handleAdd} style={styles.addButton} hitSlop={8}>
            <Text style={styles.addButtonText}>追加</Text>
          </Pressable>
        </View>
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
    height: '72%',
    backgroundColor: '#111',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  back: {
    color: '#999',
    fontSize: 16,
    width: 60,
  },
  title: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
  close: {
    color: '#999',
    fontSize: 15,
    width: 60,
    textAlign: 'right',
  },
  empty: {
    color: '#555',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 40,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#2a2a2a',
  },
  rowPressed: {
    opacity: 0.6,
  },
  rowName: {
    color: '#eee',
    fontSize: 16,
    flex: 1,
  },
  rowSelected: {
    color: '#4ecdc4',
  },
  rowTime: {
    color: '#666',
    fontSize: 13,
    marginRight: 8,
  },
  chevron: {
    color: '#555',
    fontSize: 20,
  },
  addRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  input: {
    flex: 1,
    backgroundColor: '#1c1c1c',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#fff',
    fontSize: 15,
  },
  addButton: {
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  addButtonText: {
    color: '#000',
    fontSize: 15,
    fontWeight: '600',
  },
});
