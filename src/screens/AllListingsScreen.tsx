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
import { getCached, setCache } from '../lib/cache';
import { Listing, College } from '../types/database';
import { useAuth } from '../context/AuthContext';
import { theme } from '../theme';
import { INDIAN_COLLEGES } from '../constants/indianColleges';

const PRICE_FILTERS = [
  { label: 'Any Price', min: 0, max: 999999 },
  { label: 'Free (₹0)', min: 0, max: 0 },
  { label: 'Under ₹500', min: 0, max: 500 },
  { label: '₹500 - ₹1,500', min: 500, max: 1500 },
  { label: '₹1,500+', min: 1500, max: 999999 },
];

export const AllListingsScreen: React.FC<{
  onBack: () => void;
  onSelectListing: (listing: Listing) => void;
  onOpenSellerProfile?: (sellerId: string) => void;
  savedListingIds: string[];
  onToggleSave: (id: string) => void;
}> = ({
  onBack,
  onSelectListing,
  onOpenSellerProfile,
  savedListingIds,
  onToggleSave,
}) => {
  const { profile } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [colleges, setColleges] = useState<College[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [priceFilterIndex, setPriceFilterIndex] = useState(0);
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [filterCollegeId, setFilterCollegeId] = useState<string | null>(null);
  const [filterCollegeName, setFilterCollegeName] = useState<string | null>(null);
  const [filterCollegeSearch, setFilterCollegeSearch] = useState('');

  const PAGE_SIZE = 20;

  useEffect(() => {
    supabase
      .from('colleges')
      .select('*')
      .order('name')
      .then(({ data }) => {
        if (data) setColleges(data as College[]);
      });
  }, []);

  const fetchListings = async (pageToLoad = 0, append = false) => {
    try {
      const from = pageToLoad * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = supabase
        .from('listings')
        .select('*, seller:profiles(full_name, avatar_url, is_verified), college:colleges(name, short_name)')
        .eq('status', 'available')
        .order('created_at', { ascending: false })
        .range(from, to);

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
        const fetched = data as Listing[];
        setHasMore(fetched.length === PAGE_SIZE);
        setPage(pageToLoad);
        setListings((prev) => (append ? [...prev, ...fetched] : fetched));
        if (!append && pageToLoad === 0) {
          const cacheKey = `all_listings_${priceFilterIndex}_${filterCollegeId || 'all'}_${search.trim()}`;
          setCache(cacheKey, fetched);
        }
      }
    } catch (e) {
      console.warn('AllListings fetch error:', e);
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const cacheKey = `all_listings_${priceFilterIndex}_${filterCollegeId || 'all'}_${search.trim()}`;
    const cached = getCached<Listing[]>(cacheKey);
    if (cached && cached.length > 0) {
      setListings(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    fetchListings(0, false);
  }, [priceFilterIndex, filterCollegeId, search]);

  const loadMore = () => {
    if (loading || loadingMore || !hasMore) return;
    setLoadingMore(true);
    fetchListings(page + 1, true);
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchListings(0, false);
  };

  const isFilterActive = priceFilterIndex > 0 || filterCollegeId !== null || filterCollegeName !== null;

  const filteredCollegeOptions = (() => {
    const q = filterCollegeSearch.trim().toLowerCase();
    const dbMap = new Map(colleges.map((c) => [c.name.toLowerCase(), c]));
    if (!q) {
      return colleges.map((c) => ({ id: c.id as string | null, name: c.name, city: c.city }));
    }
    const results: { id: string | null; name: string; city: string }[] = [];
    colleges.forEach((c) => {
      if (
        c.name.toLowerCase().includes(q) ||
        (c.short_name && c.short_name.toLowerCase().includes(q)) ||
        (c.city && c.city.toLowerCase().includes(q))
      ) {
        results.push({ id: c.id, name: c.name, city: c.city });
      }
    });
    INDIAN_COLLEGES.forEach((ic) => {
      if (
        !dbMap.has(ic.name.toLowerCase()) &&
        (ic.name.toLowerCase().includes(q) || ic.city.toLowerCase().includes(q) || ic.state.toLowerCase().includes(q))
      ) {
        results.push({ id: null, name: ic.name, city: ic.city });
      }
    });
    return results.slice(0, 40);
  })();

  const renderListingCard = ({ item: listing }: { item: Listing }) => {
    const isFree = Number(listing.price) === 0;
    const hasImage = listing.images && listing.images.length > 0 && listing.images[0].trim().length > 0;
    const isSaved = savedListingIds.includes(listing.id);
    const isMyCollege = profile?.college_id && listing.college_id === profile.college_id;

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.88}
        onPress={() => onSelectListing(listing)}
      >
        <View style={styles.imageSquare}>
          {hasImage ? (
            <Image source={{ uri: listing.images[0] }} style={styles.cardImage} resizeMode="cover" />
          ) : (
            <View style={styles.placeholderBox}>
              <Text style={styles.placeholderEmoji}>
                {listing.category === 'notes' ? '📝' : listing.category === 'books' ? '📚' : '📦'}
              </Text>
            </View>
          )}
          <TouchableOpacity
            style={[styles.bookmarkBtn, isSaved && styles.bookmarkBtnActive]}
            onPress={(e) => {
              e.stopPropagation();
              onToggleSave(listing.id);
            }}
          >
            <Text style={styles.bookmarkIcon}>{isSaved ? '🔖' : '🏷️'}</Text>
          </TouchableOpacity>
          <View style={[styles.campusTag, isMyCollege ? styles.campusTagMy : styles.campusTagOther]}>
            <Text style={[styles.campusTagText, isMyCollege ? styles.campusTagTextMy : styles.campusTagTextOther]} numberOfLines={1}>
              {isMyCollege ? '🎓 My Campus' : (listing.college?.short_name || 'Nearby')}
            </Text>
          </View>
        </View>

        <View style={styles.cardInfo}>
          <View style={styles.priceRow}>
            <Text style={styles.priceText}>
              {isFree ? 'FREE' : `₹${Number(listing.price).toLocaleString('en-IN')}`}
            </Text>
            {listing.meetup_location ? (
              <Text style={styles.meetPill} numberOfLines={1}>📍 {listing.meetup_location}</Text>
            ) : null}
          </View>
          <Text style={styles.itemTitle} numberOfLines={2}>{listing.title}</Text>
          <TouchableOpacity
            style={styles.sellerRow}
            activeOpacity={0.7}
            onPress={(e) => {
              e.stopPropagation();
              onOpenSellerProfile && onOpenSellerProfile(listing.seller_id);
            }}
          >
            <View style={styles.sellerMiniAvatar}>
              {listing.seller?.avatar_url && listing.seller.avatar_url.startsWith('http') ? (
                <Image source={{ uri: listing.seller.avatar_url }} style={styles.sellerMiniImg} />
              ) : (
                <Text style={styles.sellerMiniInitial}>
                  {listing.seller?.full_name ? listing.seller.full_name.charAt(0).toUpperCase() : '👤'}
                </Text>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={styles.sellerName} numberOfLines={1}>
                  {listing.seller?.full_name || 'Student Peer'}
                </Text>
                {listing.seller?.is_verified && <Text style={styles.verifiedTick}>✓</Text>}
              </View>
              <Text style={styles.collegeNameSub} numberOfLines={1}>
                {listing.college?.short_name || listing.college?.name || 'Campus'}
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>All Campus Items</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchWrap}>
          <Text style={{ fontSize: 14, marginRight: 6 }}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Search all campus listings..."
            placeholderTextColor="#94a3b8"
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <TouchableOpacity
          style={[styles.filterBtn, isFilterActive && styles.filterBtnActive]}
          onPress={() => setFilterModalVisible(true)}
        >
          <Text style={{ fontSize: 16 }}>⚙️</Text>
          {isFilterActive && <View style={styles.filterDot} />}
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0f172a" />
        </View>
      ) : listings.length === 0 ? (
        <View style={styles.center}>
          <Text style={{ fontSize: 36, marginBottom: 8 }}>📦</Text>
          <Text style={{ fontFamily: theme.fonts.heading, fontSize: 16, color: '#0f172a' }}>No items found</Text>
          <Text style={{ fontFamily: theme.fonts.body, fontSize: 13, color: '#64748b', marginTop: 4 }}>
            Try adjusting your search or filters.
          </Text>
        </View>
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item) => item.id}
          numColumns={2}
          contentContainerStyle={styles.listContent}
          columnWrapperStyle={styles.columnGap}
          renderItem={renderListingCard}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? <ActivityIndicator size="small" color="#1e3a8a" style={{ marginVertical: 14 }} /> : undefined
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#1e3a8a" />}
        />
      )}

      {/* Filter Modal: Price + College Search Only */}
      <Modal
        visible={filterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filter All Items</Text>
              <TouchableOpacity onPress={() => setFilterModalVisible(false)}>
                <Text style={{ fontSize: 18, color: '#64748b', fontWeight: '700' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.filterSectionTitle}>Filter by Price</Text>
            <View style={styles.priceChipsGrid}>
              {PRICE_FILTERS.map((pf, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[styles.priceChip, priceFilterIndex === idx && styles.priceChipActive]}
                  onPress={() => setPriceFilterIndex(idx)}
                >
                  <Text style={[styles.priceChipText, priceFilterIndex === idx && styles.priceChipTextActive]}>
                    {pf.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.filterSectionTitle}>Filter by College</Text>
            <TextInput
              style={styles.collegeSearchInput}
              placeholder="🔍 Search any Indian college..."
              placeholderTextColor="#94a3b8"
              value={filterCollegeSearch}
              onChangeText={setFilterCollegeSearch}
            />
            <ScrollView style={{ maxHeight: 200, marginBottom: 14 }}>
              <TouchableOpacity
                style={[styles.collegeItem, !filterCollegeId && !filterCollegeName && styles.collegeItemActive]}
                onPress={() => {
                  setFilterCollegeId(null);
                  setFilterCollegeName(null);
                }}
              >
                <Text style={[styles.collegeItemText, !filterCollegeId && !filterCollegeName && styles.collegeItemTextActive]}>
                  🌐 Any College / All Campuses
                </Text>
              </TouchableOpacity>
              {filteredCollegeOptions.map((col, idx) => {
                const isSelected = filterCollegeId ? filterCollegeId === col.id : filterCollegeName === col.name;
                return (
                  <TouchableOpacity
                    key={`${col.name}_${idx}`}
                    style={[styles.collegeItem, isSelected && styles.collegeItemActive]}
                    onPress={() => {
                      setFilterCollegeId(col.id);
                      setFilterCollegeName(col.name);
                    }}
                  >
                    <Text style={[styles.collegeItemText, isSelected && styles.collegeItemTextActive]}>
                      🏫 {col.name} ({col.city})
                    </Text>
                  </TouchableOpacity>
                );
              })}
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
  container: { flex: 1, backgroundColor: '#f8fafc' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 54 : 16,
    paddingBottom: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backArrow: { fontSize: 18, color: '#0f172a', fontWeight: '700' },
  headerTitle: { fontFamily: theme.fonts.heading, fontSize: 17, color: '#0f172a' },
  searchRow: { flexDirection: 'row', paddingHorizontal: 14, paddingVertical: 10, gap: 8, backgroundColor: '#fff' },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: { flex: 1, fontFamily: theme.fonts.body, fontSize: 13, color: '#0f172a' },
  filterBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtnActive: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#3b82f6' },
  filterDot: { position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: '#ef4444' },
  listContent: { padding: 12, paddingBottom: 32 },
  columnGap: { justifyContent: 'space-between', marginBottom: 12 },
  card: {
    width: '48.5%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  imageSquare: { width: '100%', aspectRatio: 1, backgroundColor: '#f1f5f9', position: 'relative' },
  cardImage: { width: '100%', height: '100%' },
  placeholderBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  placeholderEmoji: { fontSize: 38 },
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
  bookmarkBtnActive: { backgroundColor: '#fef3c7' },
  bookmarkIcon: { fontSize: 13 },
  campusTag: { position: 'absolute', top: 8, right: 8, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8, maxWidth: 95 },
  campusTagMy: { backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0' },
  campusTagOther: { backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0' },
  campusTagText: { fontFamily: theme.fonts.bodyBold, fontSize: 9 },
  campusTagTextMy: { color: '#059669' },
  campusTagTextOther: { color: '#475569' },
  cardInfo: { padding: 10 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  priceText: {
    fontFamily: theme.fonts.heading,
    fontSize: 14,
    color: '#ffffff',
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden',
  },
  meetPill: { fontFamily: theme.fonts.bodyMedium, fontSize: 9, color: '#059669', backgroundColor: '#f0fdf4', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, maxWidth: 75 },
  itemTitle: { fontFamily: theme.fonts.bodyBold, fontSize: 13, color: '#1e293b', lineHeight: 17, marginBottom: 8 },
  sellerRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 6, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  sellerMiniAvatar: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center', marginRight: 6, overflow: 'hidden' },
  sellerMiniImg: { width: 24, height: 24 },
  sellerMiniInitial: { fontSize: 11, fontWeight: '700', color: '#475569' },
  sellerName: { fontFamily: theme.fonts.bodyBold, fontSize: 11, color: '#334155', flexShrink: 1 },
  verifiedTick: { fontSize: 10, color: '#059669', marginLeft: 3, fontWeight: '800' },
  collegeNameSub: { fontFamily: theme.fonts.body, fontSize: 10, color: '#64748b' },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  modalTitle: { fontFamily: theme.fonts.heading, fontSize: 18, color: '#0f172a' },
  filterSectionTitle: { fontFamily: theme.fonts.bodyBold, fontSize: 13, color: '#334155', marginBottom: 8, marginTop: 6 },
  priceChipsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  priceChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0' },
  priceChipActive: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  priceChipText: { fontFamily: theme.fonts.bodyMedium, fontSize: 12, color: '#475569' },
  priceChipTextActive: { color: '#ffffff' },
  collegeSearchInput: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    fontFamily: theme.fonts.body,
    color: '#0f172a',
    marginBottom: 8,
    backgroundColor: '#f8fafc',
  },
  collegeItem: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, marginBottom: 4, backgroundColor: '#f8fafc' },
  collegeItemActive: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#3b82f6' },
  collegeItemText: { fontFamily: theme.fonts.body, fontSize: 13, color: '#334155' },
  collegeItemTextActive: { fontFamily: theme.fonts.bodyBold, color: '#1e3a8a' },
  applyBtn: { backgroundColor: '#0f172a', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  applyBtnText: { fontFamily: theme.fonts.heading, fontSize: 15, color: '#ffffff' },
});
