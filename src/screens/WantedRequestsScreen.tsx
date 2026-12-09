import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
  ScrollView,
  Platform,
  Image,
  Linking,
} from 'react-native';
import { supabase } from '../lib/supabase';
import { ProductRequest } from '../types/database';
import { useAuth } from '../context/AuthContext';
import { theme } from '../theme';
import { INDIAN_COLLEGES } from '../constants/indianColleges';

interface WantedRequestsScreenProps {
  onBack: () => void;
  onRespondToRequest: (req: ProductRequest) => void;
}

const REQ_CATEGORIES = [
  { label: 'All', value: 'all' },
  { label: 'Notes & PYQs 📝', value: 'notes' },
  { label: 'Textbooks & Novels 📚', value: 'books' },
  { label: 'Electronics & Gadgets 💻', value: 'electronics' },
  { label: 'Stationery & Lab Gear ✏️', value: 'stationery' },
  { label: 'Hostel & Room Gear 🛏️', value: 'hostel_gear' },
  { label: 'Cycles & Sports 🚲', value: 'cycles' },
  { label: 'Fashion & Accessories 👕', value: 'fashion' },
  { label: 'Instruments & Art 🎸', value: 'instruments' },
  { label: 'Mobile & Electronics 📱', value: 'mobile_electronics' },
  { label: 'Furniture & Appliances 🪑', value: 'furniture_appliances' },
  { label: 'Clothing & Footwear 👟', value: 'clothing_footwear' },
  { label: 'Daily Essentials 🧴', value: 'daily_essentials' },
  { label: 'Other 📦', value: 'other' },
];

export const WantedRequestsScreen: React.FC<WantedRequestsScreenProps> = ({
  onBack,
  onRespondToRequest,
}) => {
  const { user } = useAuth();
  const [requests, setRequests] = useState<ProductRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedCollege, setSelectedCollege] = useState('');
  const [collegeSearch, setCollegeSearch] = useState('');
  const [maxBudget, setMaxBudget] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | 'urgent' | 'non_urgent'>('all');
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [activeRequest, setActiveRequest] = useState<ProductRequest | null>(null);

  useEffect(() => {
    fetchRequests();
  }, []);

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('product_requests')
        .select(`
          *,
          requester:profiles(id, full_name, avatar_url, is_verified, allow_whatsapp, phone, college:colleges(id, name)),
          college:colleges(id, name)
        `)
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(100);

      if (!error && data) {
        setRequests(data as any);
      }
    } finally {
      setLoading(false);
    }
  };

  const filteredCollegeSuggestions = useMemo(() => {
    const q = collegeSearch.trim().toLowerCase();
    if (!q) return INDIAN_COLLEGES.slice(0, 8);
    return INDIAN_COLLEGES.filter(
      (c) => c.name.toLowerCase().includes(q) || c.city.toLowerCase().includes(q)
    ).slice(0, 10);
  }, [collegeSearch]);

  const filteredRequests = useMemo(() => {
    return requests
      .filter((req) => {
        if (selectedCategory !== 'all' && req.category !== selectedCategory) return false;
        if (urgencyFilter === 'urgent' && req.urgency !== 'urgent') return false;
        if (urgencyFilter === 'non_urgent' && req.urgency === 'urgent') return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const titleMatch = req.title.toLowerCase().includes(q);
          const descMatch = (req.description || '').toLowerCase().includes(q);
          if (!titleMatch && !descMatch) return false;
        }
        if (selectedCollege.trim()) {
          const cName = (req.college?.name || req.requester?.college?.name || '').toLowerCase();
          if (!cName.includes(selectedCollege.toLowerCase())) return false;
        }
        if (maxBudget.trim()) {
          const cap = Number(maxBudget);
          if (!isNaN(cap) && cap > 0 && req.max_budget && req.max_budget > cap) return false;
        }
        return true;
      })
      .sort((a, b) => (a.urgency === 'urgent' ? -1 : b.urgency === 'urgent' ? 1 : 0));
  }, [requests, selectedCategory, urgencyFilter, searchQuery, selectedCollege, maxBudget]);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Wanted on & Nearby Campus</Text>
          <Text style={styles.headerSub}>{filteredRequests.length} open student requests</Text>
        </View>
        <TouchableOpacity
          style={styles.filterBtn}
          onPress={() => setFilterModalVisible(true)}
        >
          <Text style={styles.filterBtnText}>⚙️ Filter</Text>
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchWrap}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search requested items (e.g. Casio, DSA Book, Kettle)..."
          placeholderTextColor="#94a3b8"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {/* Category Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      >
        {REQ_CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat.value}
            style={[styles.chip, selectedCategory === cat.value && styles.chipActive]}
            onPress={() => setSelectedCategory(cat.value)}
          >
            <Text style={[styles.chipText, selectedCategory === cat.value && styles.chipTextActive]}>
              {cat.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator size="large" color="#1e3a8a" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filteredRequests}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={{ fontSize: 36 }}>🙋</Text>
              <Text style={styles.emptyTitle}>No matching requests</Text>
              <Text style={styles.emptySub}>Try clearing filters or searching another keyword.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const isUrgent = item.urgency === 'urgent';
            return (
              <TouchableOpacity
                style={[
                  styles.card,
                  isUrgent && { backgroundColor: '#fef2f2', borderColor: '#fecaca' },
                ]}
                activeOpacity={0.85}
                onPress={() => setActiveRequest(item)}
              >
                <View style={styles.cardTop}>
                  <View style={[styles.badge, isUrgent && { backgroundColor: '#fee2e2' }]}>
                    <Text style={[styles.badgeText, isUrgent && { color: '#dc2626' }]}>
                      {isUrgent ? '🔥 URGENT' : 'WANTED'}
                    </Text>
                  </View>
                <Text style={styles.budgetText}>
                  {item.max_budget ? `Up to ₹${item.max_budget}` : 'Flexible'}
                </Text>
              </View>
              <Text style={styles.cardTitle}>{item.title}</Text>
              {!!item.description && (
                <Text style={styles.cardDesc} numberOfLines={2}>
                  {item.description}
                </Text>
              )}
              <View style={styles.cardFooter}>
                <Text style={styles.metaText} numberOfLines={1}>
                  👤 {item.requester?.full_name || 'Student'} • 🏫{' '}
                  {item.college?.name || item.requester?.college?.name || 'Campus'}
                </Text>
              </View>
            </TouchableOpacity>
            );
          }}
        />
      )}

      {/* Request Detail Modal */}
      <Modal
        visible={!!activeRequest}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveRequest(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>REQUEST DETAILS</Text>
              </View>
              <TouchableOpacity onPress={() => setActiveRequest(null)}>
                <Text style={{ fontSize: 20, color: '#64748b' }}>✕</Text>
              </TouchableOpacity>
            </View>
            {activeRequest && (
              <>
                <Text style={styles.detailTitle}>{activeRequest.title}</Text>
                <Text style={styles.detailBudget}>
                  Budget: {activeRequest.max_budget ? `₹${activeRequest.max_budget}` : 'Flexible'} •{' '}
                  {activeRequest.category.toUpperCase()}
                </Text>
                <View style={styles.detailBox}>
                  <Text style={styles.detailLabel}>Requested By</Text>
                  <Text style={styles.detailValue}>
                    {activeRequest.requester?.full_name || 'Campus Student'}
                  </Text>
                  <Text style={styles.detailLabel}>College / Campus</Text>
                  <Text style={styles.detailValue}>
                    {activeRequest.college?.name ||
                      activeRequest.requester?.college?.name ||
                      'Nearby Campus'}
                  </Text>
                  {!!activeRequest.description && (
                    <>
                      <Text style={styles.detailLabel}>Description</Text>
                      <Text style={styles.detailValue}>{activeRequest.description}</Text>
                    </>
                  )}
                </View>

                {activeRequest.user_id !== user?.id && (
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    <TouchableOpacity
                      style={[styles.haveThisBtn, { flex: 1 }]}
                      onPress={() => {
                        const req = activeRequest;
                        setActiveRequest(null);
                        onRespondToRequest(req);
                      }}
                    >
                      <Text style={styles.haveThisBtnText}>I Have This 💬</Text>
                    </TouchableOpacity>
                    {activeRequest.requester?.allow_whatsapp && activeRequest.requester?.phone && (
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => {
                          const digits = activeRequest.requester!.phone!.replace(/\D/g, '');
                          const phone = digits.length === 10 ? `91${digits}` : digits;
                          const msg = `Hi! I saw your request for "${activeRequest.title}" on PeerCart. I have this item — do you still need it?`;
                          Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`).catch(() => {});
                        }}
                        style={{
                          backgroundColor: '#25D366',
                          borderRadius: 12,
                          width: 48,
                          height: 48,
                          justifyContent: 'center',
                          alignItems: 'center',
                        }}
                      >
                        <Image
                          source={require('../../assets/whatsapp-icon.png')}
                          style={{ width: 26, height: 26 }}
                          resizeMode="contain"
                        />
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Filter Modal */}
      <Modal
        visible={filterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.detailTitle}>Filter Requests</Text>
              <TouchableOpacity onPress={() => setFilterModalVisible(false)}>
                <Text style={{ fontSize: 20, color: '#64748b' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.detailLabel}>Search College / Campus</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Type college name (e.g. AKGEC, IIT, Amity)..."
              placeholderTextColor="#94a3b8"
              value={collegeSearch}
              onChangeText={(t) => {
                setCollegeSearch(t);
                setSelectedCollege(t);
              }}
            />
            <ScrollView style={{ maxHeight: 140, marginBottom: 12 }}>
              {filteredCollegeSuggestions.map((c) => (
                <TouchableOpacity
                  key={c.name}
                  style={styles.collegeOption}
                  onPress={() => {
                    setSelectedCollege(c.name);
                    setCollegeSearch(c.name);
                  }}
                >
                  <Text style={styles.collegeOptionText}>{c.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.detailLabel}>Urgency</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
              {[
                { label: 'All', value: 'all' as const },
                { label: '🔥 Urgent Only', value: 'urgent' as const },
                { label: 'Non-Urgent', value: 'non_urgent' as const },
              ].map((u) => (
                <TouchableOpacity
                  key={u.value}
                  onPress={() => setUrgencyFilter(u.value)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 10,
                    backgroundColor: urgencyFilter === u.value ? '#0f172a' : '#f1f5f9',
                    borderWidth: 1,
                    borderColor: urgencyFilter === u.value ? '#0f172a' : '#e2e8f0',
                  }}
                >
                  <Text
                    style={{
                      fontFamily: theme.fonts.bodyMedium,
                      fontSize: 12,
                      color: urgencyFilter === u.value ? '#ffffff' : '#475569',
                    }}
                  >
                    {u.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.detailLabel}>Max Budget (₹)</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. 1500"
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              value={maxBudget}
              onChangeText={setMaxBudget}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <TouchableOpacity
                style={[styles.haveThisBtn, { flex: 1, backgroundColor: '#e2e8f0' }]}
                onPress={() => {
                  setSelectedCollege('');
                  setCollegeSearch('');
                  setMaxBudget('');
                  setSelectedCategory('all');
                  setFilterModalVisible(false);
                }}
              >
                <Text style={[styles.haveThisBtnText, { color: '#0f172a' }]}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.haveThisBtn, { flex: 1 }]}
                onPress={() => setFilterModalVisible(false)}
              >
                <Text style={styles.haveThisBtnText}>Apply</Text>
              </TouchableOpacity>
            </View>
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
    paddingTop: Platform.OS === 'ios' ? 54 : 38,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#0f172a',
    gap: 10,
  },
  backBtn: { padding: 6 },
  backText: { fontSize: 22, color: '#ffffff', fontWeight: '700' },
  headerTitle: { fontSize: 16, fontFamily: theme.fonts.heading, color: '#ffffff' },
  headerSub: { fontSize: 12, fontFamily: theme.fonts.body, color: '#94a3b8' },
  filterBtn: {
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  filterBtnText: { color: '#ffffff', fontSize: 12, fontFamily: theme.fonts.bodyBold },
  searchWrap: { paddingHorizontal: 16, paddingTop: 12 },
  searchInput: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    fontFamily: theme.fonts.body,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    color: '#0f172a',
  },
  chipsScroll: { maxHeight: 46, marginTop: 10 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chipActive: { backgroundColor: '#1e3a8a', borderColor: '#1e3a8a' },
  chipText: { fontSize: 12, fontFamily: theme.fonts.bodyMedium, color: '#475569' },
  chipTextActive: { color: '#ffffff', fontFamily: theme.fonts.bodyBold },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  badge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: { fontSize: 10, fontFamily: theme.fonts.bodyBold, color: '#b45309' },
  budgetText: { fontSize: 13, fontFamily: theme.fonts.bodyBold, color: '#1e3a8a' },
  cardTitle: { fontSize: 15, fontFamily: theme.fonts.headingMedium, color: '#0f172a', marginBottom: 4 },
  cardDesc: { fontSize: 13, fontFamily: theme.fonts.body, color: '#475569', marginBottom: 8 },
  cardFooter: { borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 8 },
  metaText: { fontSize: 12, fontFamily: theme.fonts.body, color: '#64748b' },
  emptyBox: { alignItems: 'center', marginTop: 60 },
  emptyTitle: { fontSize: 16, fontFamily: theme.fonts.headingMedium, color: '#0f172a', marginTop: 8 },
  emptySub: { fontSize: 13, fontFamily: theme.fonts.body, color: '#64748b', marginTop: 4 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    maxHeight: '85%',
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  detailTitle: { fontSize: 18, fontFamily: theme.fonts.heading, color: '#0f172a', marginBottom: 4 },
  detailBudget: { fontSize: 13, fontFamily: theme.fonts.bodyBold, color: '#1e3a8a', marginBottom: 14 },
  detailBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  detailLabel: { fontSize: 11, fontFamily: theme.fonts.bodyBold, color: '#64748b', marginTop: 6 },
  detailValue: { fontSize: 14, fontFamily: theme.fonts.bodyMedium, color: '#0f172a', marginTop: 2 },
  haveThisBtn: {
    backgroundColor: '#1e3a8a',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  haveThisBtnText: { color: '#ffffff', fontSize: 15, fontFamily: theme.fonts.bodyBold },
  modalInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginTop: 6,
    marginBottom: 10,
    color: '#0f172a',
  },
  collegeOption: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  collegeOptionText: { fontSize: 13, fontFamily: theme.fonts.body, color: '#0f172a' },
});
