import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Image,
  Platform,
  Modal,
  TextInput,
} from 'react-native';
import { supabase } from '../lib/supabase';
import { Listing, Profile } from '../types/database';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { theme } from '../theme';

export const PublicProfileScreen: React.FC<{
  userId: string;
  onBack: () => void;
  onSelectListing: (listing: Listing) => void;
}> = ({ userId, onBack, onSelectListing }) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [seller, setSeller] = useState<Profile | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [menuVisible, setMenuVisible] = useState(false);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [reportReason, setReportReason] = useState('Suspicious / Scam');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const handleSubmitReport = async () => {
    if (!user) return;
    setSubmittingReport(true);
    try {
      const { error } = await supabase.from('user_reports').insert({
        reporter_id: user.id,
        reported_user_id: userId,
        reason: reportReason,
        details: reportDetails.trim() || null,
      });
      if (error) throw error;
      showToast('Report submitted. Admin will review it shortly. 🛡️', 'success');
      setReportModalVisible(false);
      setReportDetails('');
    } catch (err: any) {
      showToast(err.message || 'Could not submit report', 'error');
    } finally {
      setSubmittingReport(false);
    }
  };

  useEffect(() => {
    const loadPublicProfile = async () => {
      try {
        // Select safe public profile fields including email, course, year, and optional location
        const { data: profileData } = await supabase
          .from('profiles')
          .select('id, full_name, email, phone, avatar_url, is_verified, course, graduation_year, current_location, show_email, show_phone, show_location, created_at, college:colleges(id, name, short_name, city, state)')
          .eq('id', userId)
          .single();

        if (profileData) {
          setSeller(profileData as unknown as Profile);
        }

        // Only fetch active (not sold/archived) listings by this user
        const { data: itemsData } = await supabase
          .from('listings')
          .select('*, seller:profiles(full_name, avatar_url, is_verified), college:colleges(name, short_name)')
          .eq('seller_id', userId)
          .eq('status', 'available')
          .order('created_at', { ascending: false });

        if (itemsData) {
          setListings(itemsData as Listing[]);
        }
      } catch (e) {
        console.warn('PublicProfile load error:', e);
      } finally {
        setLoading(false);
      }
    };

    loadPublicProfile();
  }, [userId]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#0f172a" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Student Profile</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Read-Only User Identity Card */}
        <View style={styles.userCard}>
          {user?.id !== userId && (
            <TouchableOpacity
              onPress={() => setMenuVisible(true)}
              style={{ position: 'absolute', top: 12, right: 12, zIndex: 10, padding: 6 }}
            >
              <Text style={{ fontSize: 20, color: '#64748b', fontWeight: '700' }}>⋮</Text>
            </TouchableOpacity>
          )}
          <View style={styles.avatarRow}>
            <View style={styles.avatarBox}>
              {seller?.avatar_url && seller.avatar_url.startsWith('http') ? (
                <Image source={{ uri: seller.avatar_url }} style={styles.avatarImg} />
              ) : (
                <Text style={styles.avatarInitial}>
                  {seller?.full_name ? seller.full_name.charAt(0).toUpperCase() : '👤'}
                </Text>
              )}
              {seller?.is_verified && (
                <View style={styles.verifiedDot}>
                  <Text style={styles.verifiedDotText}>✓</Text>
                </View>
              )}
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.fullName}>{seller?.full_name || 'Campus Student'}</Text>
              <View style={[styles.badgePill, seller?.is_verified ? styles.badgeVerified : styles.badgePending]}>
                <Text style={[styles.badgeText, seller?.is_verified ? styles.badgeTextVerified : styles.badgeTextPending]}>
                  {seller?.is_verified ? '🛡️ Verified Campus Student' : '🎓 Campus Member'}
                </Text>
              </View>
            </View>
          </View>

          {/* Academic & Location Details */}
          <View style={styles.detailsList}>
            <View style={styles.detailRow}>
              <Text style={styles.detailIcon}>🏫</Text>
              <Text style={styles.detailText}>
                {seller?.college?.name || 'Verified Campus'}
                {seller?.college?.city ? `, ${seller.college.city}` : ''}
              </Text>
            </View>

            {seller?.show_email && seller?.email && (
              <View style={styles.detailRow}>
                <Text style={styles.detailIcon}>✉️</Text>
                <Text style={styles.detailText}>{seller.email}</Text>
              </View>
            )}

            <View style={styles.detailRow}>
              <Text style={styles.detailIcon}>🎓</Text>
              <Text style={styles.detailText}>
                {seller?.course || seller?.graduation_year
                  ? [seller?.course, seller?.graduation_year].filter(Boolean).join(' • Batch ')
                  : 'Course & Batch not added yet'}
              </Text>
            </View>

            {seller?.show_location && seller?.current_location && (
              <View style={styles.detailRow}>
                <Text style={styles.detailIcon}>📍</Text>
                <Text style={styles.detailText}>Currently around: {seller.current_location}</Text>
              </View>
            )}

            <View style={styles.detailRow}>
              <Text style={styles.detailIcon}>📅</Text>
              <Text style={styles.detailText}>
                Member since {seller?.created_at ? new Date(seller.created_at).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : '2026'}
              </Text>
            </View>
          </View>
        </View>

        {/* Active Listings by This Student */}
        <View style={styles.listingsSection}>
          <Text style={styles.sectionTitle}>
            Active Listings by {seller?.full_name?.split(' ')[0] || 'Seller'} ({listings.length})
          </Text>

          {listings.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={{ fontSize: 30, marginBottom: 8 }}>📦</Text>
              <Text style={styles.emptyText}>No other active items listed right now.</Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {listings.map((item) => {
                const isFree = Number(item.price) === 0;
                const hasImg = item.images && item.images.length > 0;
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.card}
                    activeOpacity={0.88}
                    onPress={() => onSelectListing(item)}
                  >
                    <View style={styles.imageSquare}>
                      {hasImg ? (
                        <Image source={{ uri: item.images[0] }} style={styles.cardImg} resizeMode="cover" />
                      ) : (
                        <Text style={{ fontSize: 30 }}>📦</Text>
                      )}
                    </View>
                    <View style={styles.cardInfo}>
                      <Text style={styles.priceText}>
                        {isFree ? 'FREE' : `₹${Number(item.price).toLocaleString('en-IN')}`}
                      </Text>
                      <Text style={styles.itemTitle} numberOfLines={2}>
                        {item.title}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* 3-Dot Action Menu Modal */}
      <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={() => setMenuVisible(false)}>
        <TouchableOpacity
          style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' }}
          activeOpacity={1}
          onPress={() => setMenuVisible(false)}
        >
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 10 }}>
            <TouchableOpacity
              style={{ paddingVertical: 14, paddingHorizontal: 12, backgroundColor: '#fef2f2', borderRadius: 12 }}
              onPress={() => {
                setMenuVisible(false);
                setReportModalVisible(true);
              }}
            >
              <Text style={{ fontSize: 15, fontFamily: theme.fonts.bodyBold, color: '#dc2626' }}>
                🚩 Report User
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ paddingVertical: 14, paddingHorizontal: 12, backgroundColor: '#f1f5f9', borderRadius: 12 }}
              onPress={() => {
                setMenuVisible(false);
                showToast('Always meet in public campus spots & inspect items before paying.', 'info');
              }}
            >
              <Text style={{ fontSize: 15, fontFamily: theme.fonts.bodyMedium, color: '#0f172a' }}>
                🛡️ Campus Safety Tips
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Report User Modal */}
      <Modal visible={reportModalVisible} transparent animationType="slide" onRequestClose={() => setReportModalVisible(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ fontSize: 17, fontFamily: theme.fonts.heading, color: '#0f172a' }}>Report User 🚩</Text>
              <TouchableOpacity onPress={() => setReportModalVisible(false)}>
                <Text style={{ fontSize: 20, color: '#64748b' }}>✕</Text>
              </TouchableOpacity>
            </View>
            {['Suspicious / Scam', 'Fake Student Profile', 'Harassment / Abuse', 'Prohibited Item'].map((r) => (
              <TouchableOpacity
                key={r}
                onPress={() => setReportReason(r)}
                style={{
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                  borderRadius: 10,
                  marginBottom: 6,
                  backgroundColor: reportReason === r ? '#eff6ff' : '#f8fafc',
                  borderWidth: 1,
                  borderColor: reportReason === r ? '#1e3a8a' : '#e2e8f0',
                }}
              >
                <Text style={{ fontFamily: theme.fonts.bodyMedium, color: reportReason === r ? '#1e3a8a' : '#0f172a' }}>
                  {reportReason === r ? '● ' : '○ '}{r}
                </Text>
              </TouchableOpacity>
            ))}
            <TextInput
              style={{
                backgroundColor: '#f8fafc',
                borderWidth: 1,
                borderColor: '#cbd5e1',
                borderRadius: 10,
                padding: 12,
                marginTop: 6,
                marginBottom: 14,
                height: 70,
                textAlignVertical: 'top',
                color: '#0f172a',
              }}
              placeholder="Additional details (optional)..."
              placeholderTextColor="#94a3b8"
              multiline
              value={reportDetails}
              onChangeText={setReportDetails}
            />
            <TouchableOpacity
              style={{ backgroundColor: '#dc2626', paddingVertical: 14, borderRadius: 12, alignItems: 'center' }}
              onPress={handleSubmitReport}
              disabled={submittingReport}
            >
              <Text style={{ color: '#fff', fontFamily: theme.fonts.bodyBold, fontSize: 15 }}>
                {submittingReport ? 'Submitting...' : 'Submit Report'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f1f5f9' },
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
  headerTitle: { fontFamily: theme.fonts.heading, fontSize: 17, color: '#0f172a' },
  scrollContent: { padding: 16, paddingBottom: 40 },
  userCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 20,
  },
  avatarRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  avatarBox: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
    borderWidth: 2,
    borderColor: '#0f172a',
    position: 'relative',
  },
  avatarImg: { width: '100%', height: '100%', borderRadius: 34 },
  avatarInitial: { fontFamily: theme.fonts.heading, fontSize: 26, color: '#0f172a' },
  verifiedDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#10b981',
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedDotText: { color: '#ffffff', fontSize: 10, fontWeight: 'bold' },
  fullName: { fontFamily: theme.fonts.heading, fontSize: 20, color: '#0f172a' },
  badgePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 4,
  },
  badgeVerified: { backgroundColor: '#dcfce7' },
  badgePending: { backgroundColor: '#eff6ff' },
  badgeText: { fontFamily: theme.fonts.bodyBold, fontSize: 11 },
  badgeTextVerified: { color: '#15803d' },
  badgeTextPending: { color: '#1e3a8a' },
  detailsList: {
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 12,
    gap: 8,
  },
  detailRow: { flexDirection: 'row', alignItems: 'center' },
  detailIcon: { fontSize: 15, marginRight: 8, width: 22, textAlign: 'center' },
  detailText: { fontFamily: theme.fonts.bodyMedium, fontSize: 13, color: '#334155', flex: 1 },
  listingsSection: {},
  sectionTitle: { fontFamily: theme.fonts.heading, fontSize: 17, color: '#0f172a', marginBottom: 12 },
  emptyBox: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyText: { fontFamily: theme.fonts.body, fontSize: 13, color: '#64748b' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  card: {
    width: '48.5%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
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
    overflow: 'hidden',
  },
  cardImg: { width: '100%', height: '100%' },
  cardInfo: { padding: 10 },
  priceText: { fontFamily: theme.fonts.heading, fontSize: 15, color: '#0f172a', marginBottom: 2 },
  itemTitle: { fontFamily: theme.fonts.bodyBold, fontSize: 12, color: '#334155' },
});
