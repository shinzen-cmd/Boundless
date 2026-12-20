import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { ArrowLeft, Check, Plus, Trash2 } from 'lucide-react-native';
import * as SecureStore from '../utils/storage';
import {
  apiGetMe,
  apiGetBucketList,
  apiAddBucketItem,
  apiToggleBucketItem,
  apiDeleteBucketItem,
} from '../lib/supabase/api';
import { formatAppError } from '../lib/errors';
import { useDemoStore } from '../stores/useDemoStore';
import { THEME } from '../constants/theme';
import { showToast } from '../components/ui/Toast';

const FILTER_CATEGORIES = [
  'All',
  'When we reunite',
  'Places to visit',
  'Watch together',
  'Everyday',
] as const;

const ITEM_CATEGORIES = FILTER_CATEGORIES.slice(1);

export default function BucketListScreen() {
  const insets = useSafeAreaInsets();
  const [user, setUser] = useState<any>(null);
  const [filter, setFilter] = useState<string>('All');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<string>(ITEM_CATEGORIES[0]);
  const [adding, setAdding] = useState(false);

  const demoItems = useDemoStore((state) => state.bucketList);
  const addDemoBucketItem = useDemoStore((state) => state.addBucketItem);
  const toggleDemoBucketItem = useDemoStore((state) => state.toggleBucketItem);
  const deleteDemoBucketItem = useDemoStore((state) => state.deleteBucketItem);

  const loadUser = useCallback(() => {
    SecureStore.getItemAsync('couple_app_user').then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        setUser(parsed);
        if (parsed.id && parsed.id !== 'demo-user-1') {
          apiGetMe(parsed.id).then(setUser).catch(() => {});
        }
      } catch {
        // ignore
      }
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadUser();
    }, [loadUser])
  );

  const isDemo = user?.id === 'demo-user-1';

  const { data: serverItems = [], refetch } = useQuery({
    queryKey: ['bucketList', user?.id, user?.partner_id],
    queryFn: () =>
      user?.id ? apiGetBucketList(user.id, user.partner_id) : [],
    enabled: !!user?.id && !isDemo,
  });

  const allItems = isDemo ? demoItems : serverItems;

  const filteredItems = useMemo(() => {
    const base =
      filter === 'All'
        ? allItems
        : allItems.filter((item: any) => item.category === filter);
    return [...base].sort((a: any, b: any) => Number(a.completed) - Number(b.completed));
  }, [allItems, filter]);

  const completedCount = useMemo(
    () => allItems.filter((item: any) => item.completed).length,
    [allItems]
  );

  const handleAdd = async () => {
    const trimmed = newTitle.trim();
    if (!trimmed || adding) return;

    if (isDemo || !user?.id) {
      addDemoBucketItem({
        id: `demo-bucket-${Date.now()}`,
        title: trimmed,
        category: newCategory,
        completed: false,
        completed_at: null,
        created_at: new Date().toISOString(),
      });
      setNewTitle('');
      showToast('Added to bucket list', 'success');
      return;
    }

    setAdding(true);
    try {
      await apiAddBucketItem(user.id, user.partner_id, trimmed, newCategory);
      setNewTitle('');
      refetch();
      showToast('Added to bucket list', 'success');
    } catch (e: any) {
      showToast(formatAppError(e), 'error', 4000);
    } finally {
      setAdding(false);
    }
  };

  const handleToggle = async (item: any) => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    if (isDemo || String(item.id).startsWith('demo-')) {
      toggleDemoBucketItem(item.id);
      return;
    }
    try {
      await apiToggleBucketItem(item.id, !item.completed);
      refetch();
    } catch (e: any) {
      showToast(formatAppError(e), 'error', 4000);
    }
  };

  const handleDelete = async (id: string) => {
    if (isDemo || String(id).startsWith('demo-')) {
      deleteDemoBucketItem(id);
      showToast('Item removed', 'info');
      return;
    }
    try {
      await apiDeleteBucketItem(id);
      refetch();
      showToast('Item removed', 'info');
    } catch (e: any) {
      showToast(formatAppError(e), 'error', 4000);
    }
  };

  const progressPct =
    allItems.length > 0
      ? Math.round((completedCount / allItems.length) * 100)
      : 0;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.75}
        >
          <ArrowLeft size={20} color={THEME.colors.ink} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Bucket List</Text>
          <Text style={styles.subtitle}>
            {completedCount} of {allItems.length} completed
          </Text>
        </View>
      </View>

      <View style={styles.progressTrackWrap}>
        <View style={styles.progressTrack}>
          <View
            style={[styles.progressFill, { width: `${progressPct}%` as any }]}
          />
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScrollWrap}
        contentContainerStyle={styles.filterScroll}
      >
        {FILTER_CATEGORIES.map((cat) => {
          const active = filter === cat;
          return (
            <TouchableOpacity
              key={cat}
              onPress={() => setFilter(cat)}
              style={[styles.filterChip, active && styles.filterChipActive]}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.filterChipText,
                  active && styles.filterChipTextActive,
                ]}
              >
                {cat}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.listBody}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Add New Card */}
        <View style={styles.composerCard}>
          <View style={styles.composerRow}>
            <TextInput
              style={styles.composerInput}
              placeholder="Add a date, place, or promise..."
              placeholderTextColor={THEME.colors.inkMuted}
              value={newTitle}
              onChangeText={setNewTitle}
            />
            <TouchableOpacity
              style={[
                styles.addBtn,
                (!newTitle.trim() || adding) && { opacity: 0.45 },
              ]}
              onPress={handleAdd}
              disabled={!newTitle.trim() || adding}
              activeOpacity={0.85}
            >
              {adding ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Plus size={16} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catPickRow}
          >
            {ITEM_CATEGORIES.map((cat) => {
              const selected = newCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setNewCategory(cat)}
                  style={[styles.catChip, selected && styles.catChipActive]}
                >
                  <Text
                    style={[
                      styles.catChipText,
                      selected && styles.catChipTextActive,
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {filteredItems.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Nothing in this chapter yet</Text>
            <Text style={styles.emptySub}>
              Add an idea above to build plans for your next reunion.
            </Text>
          </View>
        ) : (
          filteredItems.map((item: any) => (
            <View key={item.id} style={styles.itemCard}>
              <TouchableOpacity
                onPress={() => handleToggle(item)}
                style={[
                  styles.checkCircle,
                  item.completed && styles.checkCircleDone,
                ]}
                activeOpacity={0.75}
              >
                {item.completed ? (
                  <Check size={13} color="#FFFFFF" strokeWidth={2.5} />
                ) : null}
              </TouchableOpacity>

              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.itemTitle,
                    item.completed && styles.itemTitleDone,
                  ]}
                >
                  {item.title}
                </Text>
                <View style={styles.itemMetaRow}>
                  <View style={styles.itemCatPill}>
                    <Text style={styles.itemCatText}>{item.category}</Text>
                  </View>
                  {item.completed && item.completed_at ? (
                    <Text style={styles.itemDoneDate}>
                      Completed{' '}
                      {format(new Date(item.completed_at), 'MMM d')}
                    </Text>
                  ) : null}
                </View>
              </View>

              <TouchableOpacity
                onPress={() => handleDelete(item.id)}
                style={styles.deleteBtn}
                hitSlop={10}
              >
                <Trash2 size={15} color={THEME.colors.inkMuted} />
              </TouchableOpacity>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: THEME.colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: THEME.fonts.serif,
    fontSize: 24,
    fontWeight: '600',
    color: THEME.colors.ink,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12.5,
    color: THEME.colors.inkSecondary,
    marginTop: 1,
  },
  progressTrackWrap: {
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: THEME.colors.surfaceMuted,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: THEME.colors.brand,
    borderRadius: 3,
  },
  filterScrollWrap: {
    flexGrow: 0,
    marginBottom: 10,
  },
  filterScroll: {
    paddingHorizontal: 18,
    gap: 8,
  },
  filterChip: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: THEME.radii.pill,
  },
  filterChipActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: THEME.colors.inkSecondary,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  listBody: {
    paddingHorizontal: 18,
    paddingBottom: 44,
  },
  composerCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 14,
    marginBottom: 14,
    ...THEME.shadow.card,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  composerInput: {
    flex: 1,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: THEME.colors.ink,
  },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: THEME.colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catPickRow: {
    gap: 7,
    paddingTop: 10,
  },
  catChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.surfaceMuted,
  },
  catChipActive: {
    backgroundColor: THEME.colors.accentSoft,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
  },
  catChipText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: THEME.colors.inkSecondary,
  },
  catChipTextActive: {
    color: THEME.colors.brand,
    fontWeight: '600',
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 15,
    marginBottom: 10,
    ...THEME.shadow.card,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: THEME.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleDone: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  itemTitle: {
    fontSize: 14.5,
    fontWeight: '500',
    color: THEME.colors.ink,
    lineHeight: 20,
  },
  itemTitleDone: {
    textDecorationLine: 'line-through',
    color: THEME.colors.inkMuted,
  },
  itemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  itemCatPill: {
    backgroundColor: THEME.colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: THEME.radii.pill,
  },
  itemCatText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
  },
  itemDoneDate: {
    fontSize: 11,
    color: THEME.colors.inkMuted,
  },
  deleteBtn: {
    padding: 6,
  },
  emptyCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 26,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 17,
    fontWeight: '500',
    color: THEME.colors.ink,
  },
  emptySub: {
    fontSize: 13,
    color: THEME.colors.inkSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
});
