import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  RefreshControl,
  Image,
  Modal,
  ScrollView,
  Platform,
} from 'react-native';
import { supabase } from '../lib/supabase';
import { Listing, ListingCategory, College } from '../types/database';
import { useAuth } from '../context/AuthContext';
import { theme } from '../theme';

const CATEGORY_TITLES: Record<ListingCategory, string> = {
  notes: 'Notes & Study Material 📝',
  books: 'Textbooks & Novels 📚',
  electronics: 'Electronics & Gadgets 💻',
  stationery: 'Stationery & Kits ✏️',
  hostel_gear: 'Hostel & Dorm Gear 🛏️',
  cycles: 'Cycles & Sports 🚲',
  fashion: 'Fashion & Accessories 👕',
  instruments: 'Instruments & Art 🎸',
  mobile_electronics: 'Mobile & Electronics 📱',
  furniture_appliances: 'Furniture & Appliances 🪑',
  clothing_footwear: 'Clothing & Footwear 👟',
  daily_essentials: 'Daily Essentials 🧴',
  other: 'Other Campus Items 📦',
};

const PRICE_FILTERS = [
  { label: 'Any Price', min: 0, max: 999999 },
  { label: 'Free (₹0)', min: 0, max: 0 },
  { label: 'Under ₹500', min: 0, max: 500 },
  { label: '₹500 - ₹1,500', min: 500, max: 1500 },
  { label: '₹1,500+', min: 1500, max: 999999 },
];

export const CategoryProductsScreen: React.FC<{
  category: ListingCategory;
  onBack: () => void;
  onSelectListing: (listing: Listing) => void;
  savedListingIds: string[];
  onToggleSave: (id: string) => void;
}> = ({ category, onBack, onSelectListing, savedListingIds, onToggleSave }) => {
  const { profile } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [colleges, setColleges] = useState<College[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [priceFilterIndex, setPriceFilterIndex] = useState(0);
  const [filterCollegeId, setFilterCollegeId] = useState<string | null>(null);
  const [filterModalVisible, setFilterModalVisible] = useState(false);

  useEffect(() => {
    supabase
      .from('colleges')
      .select('*')
      .order('name')
      .then(({ data }) => {
        if (data) setColleges(data as College[]);
      });
  }, []);

  const fetchCategoryListings = async () => {
    try {
      let query = supabase
        .from('listings')
        .select('*, seller:profiles(full_name, avatar_url, is_verified), college:colleges(name, short_name)')
        .eq('status', 'available')
        .eq('category', category)
        .order('created_at', { ascending: false });

      if (filterCollegeId) {
        query = query.eq('college_id', filterCollegeId);
      }

      const pFilter = PRICE_FILTERS[priceFilterIndex];
      if (pFilter.max === 0) {
        query = query.eq('price', 0);
      } else {
        query = query.gte('price', pFilter.min).lte('price', pFilter.max);
      }

      if (search.trim()) {
        query = query.ilike('title', `%${search.trim()}%`);
      }

      const { data, error } = await query;
      if (!error && data) {
        setListings(data as Listing[]);
      }
    } catch (e) {
      console.warn('Error fetching category listings:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchCategoryListings();
  }, [category, priceFilterIndex, filterCollegeId, search]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchCategoryListings();
  };

  const isFilterActive = priceFilterIndex > 0 || filterCollegeId !== null;

  const renderCard = ({ item }: { item: Listing }) => {
    const isFree = Number(item.price) === 0;
    const hasImage = item.images && item.images.length > 0 && item.images[0].trim().length > 0;
    const isSaved = savedListingIds.includes(item.id);
    const isMyCollege = profile?.college_id && item.college_id === profile.college_id;

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.88}
        onPress={() => onSelectListing(item)}
      >
        <View style={styles.imageSquare}>
          {hasImage ? (
            <Image source={{ uri: item.images[0] }} style={styles.cardImage} resizeMode="cover" />
          ) : (
            <Text style={{ fontSize: 34 }}>📦</Text>
          )}
          <TouchableOpacity
            style={[styles.bookmarkBtn, isSaved && styles.bookmarkBtnActive]}
            onPress={(e) => {
              e.stopPropagation();
              onToggleSave(item.id);
            }}
          >
            <Text style={{ fontSize: 14 }}>{isSaved ? '🔖' : '🏷️'}</Text>
          </TouchableOpacity>
          <View style={[styles.campusTag, isMyCollege ? styles.campusTagMy : styles.campusTagOther]}>
            <Text style={[styles.campusTagText, isMyCollege ? styles.campusTagTextMy : styles.campusTagTextOther]} numberOfLines={1}>
              {isMyCollege ? '🎓 My Campus' : (item.college?.short_name || 'Nearby')}
            </Text>
          </View>
        </View>

        <View style={styles.cardInfo}>
          <Text style={styles.priceText}>
            {isFree ? 'FREE' : `₹${Number(item.price).toLocaleString('en-IN')}`}
          </Text>
          <Text style={styles.itemTitle} numberOfLines={2}>{item.title}</Text>
          <Text style={styles.sellerSub} numberOfLines={1}>
            {item.seller?.full_name || 'Student'} • {item.college?.short_name || 'Campus'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {CATEGORY_TITLES[category] || category}
        </Text>
        <TouchableOpacity
          style={[styles.filterBtn, isFilterActive && styles.filterBtnActive]}
          onPress={() => setFilterModalVisible(true)}
        >
          <Text style={{ fontSize: 16 }}>⚙️</Text>
          {isFilterActive && <View style={styles.filterDot} />}
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchRow}>
        <View style={styles.searchWrap}>
          <Text style={{ fontSize: 14, marginRight: 8 }}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder={`Search in ${category.replace('_', ' ')}...`}
            placeholderTextColor="#94a3b8"
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

      {/* Product List */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0f172a" />
        </View>
      ) : listings.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={{ fontSize: 44, marginBottom: 12 }}>🔍</Text>
          <Text style={styles.emptyTitle}>No items found</Text>
          <Text style={styles.emptySub}>
            No {category.replace('_', ' ')} match your current search or filters.
          </Text>
          {isFilterActive && (
            <TouchableOpacity
              style={styles.resetBtn}
              onPress={() => {
                setPriceFilterIndex(0);
                setFilterCollegeId(null);
                setSearch('');
              }}
            >
              <Text style={styles.resetBtnText}>Reset Filters</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item) => item.id}
          numColumns={2}
          contentContainerStyle={styles.listContent}
          columnWrapperStyle={styles.columnGap}
          renderItem={renderCard}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#0f172a" />
          }
        />
      )}

      {/* Filter Modal */}
      <Modal
        visible={filterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filter {category.replace('_', ' ')}</Text>
              <TouchableOpacity onPress={() => setFilterModalVisible(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionLabel}>Price Range</Text>
            <View style={styles.chipsWrap}>
              {PRICE_FILTERS.map((pf, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[styles.chip, priceFilterIndex === idx && styles.chipActive]}
                  onPress={() => setPriceFilterIndex(idx)}
                >
                  <Text style={[styles.chipText, priceFilterIndex === idx && styles.chipTextActive]}>
                    {pf.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.sectionLabel}>College / Campus</Text>
            <ScrollView style={{ maxHeight: 180, marginBottom: 16 }}>
              <TouchableOpacity
                style={[styles.collegeRow, filterCollegeId === null && styles.collegeRowActive]}
                onPress={() => setFilterCollegeId(null)}
              >
                <Text style={[styles.collegeText, filterCollegeId === null && styles.collegeTextActive]}>
                  🌐 All Campuses
                </Text>
              </TouchableOpacity>
              {colleges.map((col) => (
                <TouchableOpacity
                  key={col.id}
                  style={[styles.collegeRow, filterCollegeId === col.id && styles.collegeRowActive]}
                  onPress={() => setFilterCollegeId(col.id)}
                >
                  <Text style={[styles.collegeText, filterCollegeId === col.id && styles.collegeTextActive]}>
                    🏫 {col.name} ({col.city})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity style={styles.applyBtn} onPress={() => setFilterModalVisible(false)}>
              <Text style={styles.applyBtnText}>Apply Filters</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 54 : 38,
    paddingBottom: 12,
    paddingHorizontal: 16,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: { padding: 4 },
  backArrow: { fontSize: 22, color: '#0f172a', fontWeight: 'bold' },
  headerTitle: {
    flex: 1,
    fontFamily: theme.fonts.heading,
    fontSize: 17,
    color: '#0f172a',
    textAlign: 'center',
    marginHorizontal: 8,
  },
  filterBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterBtnActive: { backgroundColor: '#eff6ff', borderColor: '#3b82f6' },
  filterDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#3b82f6',
  },
  searchRow: { paddingHorizontal: 16, paddingVertical: 12 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: theme.fonts.body,
    fontSize: 14,
    color: '#0f172a',
    paddingVertical: 10,
  },
  listContent: { paddingHorizontal: 14, paddingBottom: 30 },
  columnGap: { justifyContent: 'space-between' },
  card: {
    width: '48.5%',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    marginBottom: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  imageSquare: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  cardImage: { width: '100%', height: '100%' },
  bookmarkBtn: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookmarkBtnActive: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#3b82f6' },
  campusTag: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    maxWidth: 90,
  },
  campusTagMy: { backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0' },
  campusTagOther: { backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0' },
  campusTagText: { fontFamily: theme.fonts.bodyBold, fontSize: 9 },
  campusTagTextMy: { color: '#059669' },
  campusTagTextOther: { color: '#475569' },
  cardInfo: { padding: 10 },
  priceText: {
    fontFamily: theme.fonts.heading,
    fontSize: 14,
    color: '#ffffff',
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden',
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  itemTitle: { fontFamily: theme.fonts.bodyBold, fontSize: 13, color: '#1e293b', marginBottom: 4 },
  sellerSub: { fontFamily: theme.fonts.body, fontSize: 11, color: '#64748b' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyBox: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 },
  emptyTitle: { fontFamily: theme.fonts.heading, fontSize: 18, color: '#0f172a', marginBottom: 6 },
  emptySub: { fontFamily: theme.fonts.body, fontSize: 13, color: '#64748b', textAlign: 'center' },
  resetBtn: { marginTop: 16, backgroundColor: '#0f172a', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12 },
  resetBtnText: { fontFamily: theme.fonts.bodyBold, color: '#ffffff', fontSize: 13 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#ffffff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '80%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  modalTitle: { fontFamily: theme.fonts.heading, fontSize: 18, color: '#0f172a' },
  modalClose: { fontSize: 18, color: '#64748b', fontWeight: 'bold' },
  sectionLabel: { fontFamily: theme.fonts.headingMedium, fontSize: 14, color: '#334155', marginTop: 10, marginBottom: 8 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0' },
  chipActive: { backgroundColor: '#eff6ff', borderColor: '#1e3a8a' },
  chipText: { fontFamily: theme.fonts.bodyMedium, fontSize: 12, color: '#475569' },
  chipTextActive: { color: '#1e3a8a', fontFamily: theme.fonts.bodyBold },
  collegeRow: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  collegeRowActive: { backgroundColor: '#eff6ff' },
  collegeText: { fontFamily: theme.fonts.body, fontSize: 13, color: '#334155' },
  collegeTextActive: { color: '#1e3a8a', fontFamily: theme.fonts.bodyBold },
  applyBtn: { backgroundColor: '#0f172a', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  applyBtnText: { fontFamily: theme.fonts.bodyBold, color: '#ffffff', fontSize: 15 },
});
