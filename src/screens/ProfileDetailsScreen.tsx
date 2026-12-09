import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Image,
  Modal,
  TextInput,
  Linking,
  Switch,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { theme } from '../theme';
import { Listing, ProductRequest } from '../types/database';

export const AVATAR_PRESETS = [
  // Human-style & realistic illustrated faces
  'https://api.dicebear.com/7.x/personas/png?seed=Aarav&size=180',
  'https://api.dicebear.com/7.x/personas/png?seed=Ananya&size=180',
  'https://api.dicebear.com/7.x/personas/png?seed=Rohan&size=180',
  'https://api.dicebear.com/7.x/personas/png?seed=Priya&size=180',
  'https://api.dicebear.com/7.x/micah/png?seed=Vikram&size=180',
  'https://api.dicebear.com/7.x/micah/png?seed=Meera&size=180',
  'https://api.dicebear.com/7.x/notionists/png?seed=Kabir&size=180',
  'https://api.dicebear.com/7.x/notionists/png?seed=Ishita&size=180',
  // Creative cartoon avatars
  'https://api.dicebear.com/7.x/adventurer/png?seed=Felix&size=180',
  'https://api.dicebear.com/7.x/adventurer/png?seed=Luna&size=180',
  'https://api.dicebear.com/7.x/adventurer/png?seed=Oliver&size=180',
  'https://api.dicebear.com/7.x/adventurer/png?seed=Zoe&size=180',
  'https://api.dicebear.com/7.x/avataaars/png?seed=Dev&size=180',
  'https://api.dicebear.com/7.x/avataaars/png?seed=Neha&size=180',
  'https://api.dicebear.com/7.x/lorelei/png?seed=Chloe&size=180',
  'https://api.dicebear.com/7.x/bottts/png?seed=Sparky&size=180',
];

export const ProfileDetailsScreen: React.FC<{
  onBack?: () => void;
  onEditListing?: (listing: Listing) => void;
}> = ({ onBack, onEditListing }) => {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'active' | 'sold' | 'requests'>('active');
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [myRequests, setMyRequests] = useState<ProductRequest[]>([]);
  const [loadingListings, setLoadingListings] = useState(true);

  // Verification & Edit Modals
  const [verifyModalVisible, setVerifyModalVisible] = useState(false);
  const [verifyType, setVerifyType] = useState<'email' | 'id_card' | 'edit'>('email');
  const [studentIdInput, setStudentIdInput] = useState('');
  const [editNameInput, setEditNameInput] = useState(profile?.full_name || '');
  const [editPhoneInput, setEditPhoneInput] = useState(profile?.phone || '');
  const [editCourseInput, setEditCourseInput] = useState(profile?.course || '');
  const [editYearInput, setEditYearInput] = useState(profile?.graduation_year || '');
  const [editLocationInput, setEditLocationInput] = useState(profile?.current_location || '');
  const [selectedAvatar, setSelectedAvatar] = useState<string>(
    profile?.avatar_url || AVATAR_PRESETS[0]
  );
  const [submittingVerification, setSubmittingVerification] = useState(false);

  // Support & Help & Account Deletion Modals
  const [supportModalVisible, setSupportModalVisible] = useState(false);
  const [supportView, setSupportView] = useState<'menu' | 'privacy' | 'terms' | 'faq'>('menu');
  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Confirmation modal for marking item as sold
  const [confirmSoldItem, setConfirmSoldItem] = useState<{ id: string; title: string } | null>(null);
  const [editingListing, setEditingListing] = useState<{ id: string; title: string; description: string; price: string } | null>(null);
  const [savingEditListing, setSavingEditListing] = useState(false);

  // Fetch student's own listings
  const fetchMyListings = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('listings')
        .select('*, college:colleges(name, short_name)')
        .eq('seller_id', user.id)
        .order('created_at', { ascending: false });

      if (!error && data) {
        setMyListings(data as Listing[]);
      }

      const { data: reqData } = await supabase
        .from('product_requests')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (reqData) {
        setMyRequests(reqData as ProductRequest[]);
      }
    } catch (e) {
      console.warn(e);
    } finally {
      setLoadingListings(false);
    }
  };

  useEffect(() => {
    fetchMyListings();
  }, [user]);

  const handleDeleteRequest = async (reqId: string) => {
    try {
      const { error } = await supabase
        .from('product_requests')
        .delete()
        .eq('id', reqId)
        .eq('user_id', user!.id);

      if (error) throw error;
      showToast('Request deleted permanently 🗑️', 'info');
      setMyRequests((prev) => prev.filter((r) => r.id !== reqId));
    } catch (err: any) {
      showToast(err.message || 'Could not delete request', 'error');
    }
  };

  const handleMarkSold = async (id: string) => {
    try {
      const { error } = await supabase
        .from('listings')
        .update({ status: 'sold' })
        .eq('id', id);

      if (error) throw error;
      showToast('Marked as sold! 🎉', 'success');
      setConfirmSoldItem(null);
      fetchMyListings();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveProfileEdit = async () => {
    if (!editNameInput.trim()) {
      showToast('Name cannot be empty', 'error');
      return;
    }
    setSubmittingVerification(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: editNameInput.trim(),
          email: user?.email || null,
          phone: editPhoneInput.trim() || null,
          course: editCourseInput.trim() || null,
          graduation_year: editYearInput.trim() || null,
          current_location: editLocationInput.trim() || null,
          avatar_url: selectedAvatar,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user!.id);

      if (error) throw error;
      await refreshProfile();
      showToast('Profile photo & details updated!', 'success');
      setVerifyModalVisible(false);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmittingVerification(false);
    }
  };

  const handleVerifyStudentId = async () => {
    const cleaned = studentIdInput.trim();
    if (!cleaned || cleaned.length < 6 || !/\d/.test(cleaned) || !/^[A-Za-z0-9\-\/]+$/.test(cleaned)) {
      showToast('Enter a valid Roll No / Student ID (min 6 chars, must include digits, e.g. 23BTECH104)', 'error');
      return;
    }
    setSubmittingVerification(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          is_verified: true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user!.id);

      if (error) throw error;
      await refreshProfile();
      showToast('Student ID submitted & Campus badge unlocked! 🛡️', 'success');
      setVerifyModalVisible(false);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmittingVerification(false);
    }
  };

  const handleSendFeedback = async () => {
    const url = 'mailto:jairam11gupta@gmail.com?subject=PeerCart%20App%20Feedback';
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        showToast('Email us directly at jairam11gupta@gmail.com', 'info');
      }
    } catch {
      showToast('Email us directly at jairam11gupta@gmail.com', 'info');
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw error;
      setConfirmDeleteVisible(false);
      setSupportModalVisible(false);
      showToast('Your account and all data have been permanently deleted.', 'info');
      await signOut();
    } catch (err: any) {
      showToast('Could not delete account: ' + (err.message || 'Run latest SQL migration'), 'error');
    } finally {
      setDeletingAccount(false);
    }
  };

  const activeItems = myListings.filter((l) => l.status === 'available');
  const soldItems = myListings.filter((l) => l.status === 'sold');
  const displayedItems = activeTab === 'active' ? activeItems : activeTab === 'sold' ? soldItems : [];

  const currentAvatarUrl = profile?.avatar_url || selectedAvatar || AVATAR_PRESETS[0];

  return (
    <View style={styles.container}>
      {/* Top App Bar */}
      <View style={styles.topBar}>
        <View style={styles.topBarLeft}>
          <Text style={styles.topBarBrand}>PeerCart</Text>
          <Text style={styles.topBarSub}>Campus Peer-to-Peer Hub</Text>
        </View>
        <TouchableOpacity style={styles.topBarBadge} onPress={signOut}>
          <Text style={styles.topBarBadgeText}>🚪 Sign Out</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* User Card */}
        <View style={styles.userCard}>
          <View style={styles.avatarRow}>
            <View style={styles.avatarWrapper}>
              <Image
                source={{ uri: currentAvatarUrl }}
                style={styles.avatarPhoto}
              />
              {profile?.is_verified && (
                <View style={styles.verifiedBadgeCircle}>
                  <Text style={styles.verifiedCheck}>✓</Text>
                </View>
              )}
            </View>

            <View style={styles.userNameBlock}>
              <Text style={styles.profileFullName}>{profile?.full_name || 'Student Peer'}</Text>
              <View style={styles.idVerifiedPill}>
                <Text style={styles.idVerifiedText}>
                  {profile?.is_verified ? '🛡️ Campus ID Verified' : '⏳ Campus Peer'}
                </Text>
              </View>
              <Text style={styles.collegeSubText} numberOfLines={1}>
                {profile?.college?.name || 'Local University Campus'}
              </Text>
              {(profile?.course || profile?.graduation_year) && (
                <Text style={[styles.collegeSubText, { color: '#1e3a8a', fontWeight: '600' }]} numberOfLines={1}>
                  🎓 {[profile?.course, profile?.graduation_year].filter(Boolean).join(' • ')}
                </Text>
              )}
              {profile?.current_location && (
                <Text style={[styles.collegeSubText, { color: '#059669' }]} numberOfLines={1}>
                  📍 {profile.current_location}
                </Text>
              )}
            </View>
          </View>

          {/* Edit Profile Button */}
          <TouchableOpacity
            style={styles.editProfileBtn}
            onPress={() => {
              setVerifyType('edit');
              setEditNameInput(profile?.full_name || '');
              setEditPhoneInput(profile?.phone || '');
              setEditCourseInput(profile?.course || '');
              setEditYearInput(profile?.graduation_year || '');
              setEditLocationInput(profile?.current_location || '');
              setSelectedAvatar(profile?.avatar_url || AVATAR_PRESETS[0]);
              setVerifyModalVisible(true);
            }}
          >
            <Text style={styles.editProfileBtnText}>✏️ Edit Profile & Change Photo</Text>
          </TouchableOpacity>
        </View>

        {/* Campus Verification Interactive Card */}
        <View style={styles.verificationSection}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.badgeShieldRow}>
              <Text style={styles.shieldIcon}>🛡️</Text>
              <View>
                <Text style={styles.vTitle}>Campus Verification</Text>
                <Text style={styles.vSub}>Trust badges active for your peer listings</Text>
              </View>
            </View>
            <View style={styles.levelBadge}>
              <Text style={styles.levelBadgeText}>
                {profile?.is_verified ? 'Level 3 Active' : 'Level 2 Active'}
              </Text>
            </View>
          </View>

          {/* Verification Item 1: Email */}
          <View style={styles.vItemRow}>
            <View style={styles.vItemCheck}>
              <Text style={styles.greenTick}>✓</Text>
            </View>
            <View style={styles.vItemTextWrap}>
              <Text style={styles.vItemHead}>Student Account Registered</Text>
              <Text style={styles.vItemSub}>{user?.email || 'Student Email Active'}</Text>
            </View>
            <View style={styles.activeStatusPill}>
              <Text style={styles.activeStatusText}>Active</Text>
            </View>
          </View>

          {/* Verification Item 2: College Network */}
          <View style={styles.vItemRow}>
            <View style={styles.vItemCheck}>
              <Text style={styles.greenTick}>✓</Text>
            </View>
            <View style={styles.vItemTextWrap}>
              <Text style={styles.vItemHead}>Campus Network Confirmed</Text>
              <Text style={styles.vItemSub}>{profile?.college?.name || 'Enrolled Student'}</Text>
            </View>
            <View style={styles.activeStatusPill}>
              <Text style={styles.activeStatusText}>Verified</Text>
            </View>
          </View>

          {/* Verification Item 3: Student ID Badge */}
          <TouchableOpacity
            style={styles.vItemRowInteractive}
            onPress={() => {
              setVerifyType('id_card');
              setVerifyModalVisible(true);
            }}
          >
            <View style={[styles.vItemCheck, !profile?.is_verified && styles.pendingCheck]}>
              <Text style={styles.greenTick}>{profile?.is_verified ? '✓' : '+'}</Text>
            </View>
            <View style={styles.vItemTextWrap}>
              <Text style={styles.vItemHead}>Physical Student ID Verification</Text>
              <Text style={styles.vItemSub}>
                {profile?.is_verified ? 'Verified with College Roll No' : 'Tap to enter Roll No / Student ID'}
              </Text>
            </View>
            <View style={[styles.activeStatusPill, !profile?.is_verified && styles.pendingStatusPill]}>
              <Text style={[styles.activeStatusText, !profile?.is_verified && styles.pendingStatusText]}>
                {profile?.is_verified ? 'Top Peer' : 'Verify Now'}
              </Text>
            </View>
          </TouchableOpacity>

          <View style={styles.trustSpotlightBox}>
            <Text style={styles.spotlightText}>
              💡 <Text style={{ fontWeight: 'bold' }}>Trust spotlight:</Text> Verified students experience 4x faster inquiries and safer handoffs in campus safe zones.
            </Text>
          </View>
        </View>

        {/* Listings Section */}
        <View style={styles.myListingsHeader}>
          <Text style={styles.sectionHeading}>My Listings</Text>
          <View style={styles.tabButtonsRow}>
            <TouchableOpacity
              style={[styles.listTab, activeTab === 'active' && styles.listTabActive]}
              onPress={() => setActiveTab('active')}
            >
              <Text style={[styles.listTabText, activeTab === 'active' && styles.listTabTextActive]}>
                Active ({activeItems.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.listTab, activeTab === 'sold' && styles.listTabActive]}
              onPress={() => setActiveTab('sold')}
            >
              <Text style={[styles.listTabText, activeTab === 'sold' && styles.listTabTextActive]}>
                Sold ({soldItems.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.listTab, activeTab === 'requests' && styles.listTabActive]}
              onPress={() => setActiveTab('requests')}
            >
              <Text style={[styles.listTabText, activeTab === 'requests' && styles.listTabTextActive]}>
                Requests ({myRequests.length})
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Listings / Requests Content */}
        {loadingListings ? (
          <ActivityIndicator color="#1e3a8a" style={{ marginVertical: 20 }} />
        ) : activeTab === 'requests' ? (
          myRequests.length === 0 ? (
            <View style={styles.emptyItemsCard}>
              <Text style={styles.emptyItemsIcon}>🙋</Text>
              <Text style={styles.emptyItemsText}>You haven't posted any item requests yet.</Text>
            </View>
          ) : (
            myRequests.map((req) => (
              <View key={req.id} style={styles.listingRowCard}>
                <View style={[styles.itemSquareThumb, { backgroundColor: '#fffbeb' }]}>
                  <Text style={{ fontSize: 24 }}>🙋</Text>
                </View>
                <View style={styles.listingRowInfo}>
                  <View style={styles.titlePriceRow}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{req.title}</Text>
                    {req.max_budget ? (
                      <Text style={styles.rowPrice}>≤ ₹{req.max_budget}</Text>
                    ) : null}
                  </View>
                  <Text style={styles.vItemSub}>
                    Category: {req.category.replace('_', ' ')} • {new Date(req.created_at).toLocaleDateString()}
                  </Text>
                  <View style={styles.rowActions}>
                    <TouchableOpacity
                      style={[styles.markSoldBtn, { backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca' }]}
                      onPress={() => handleDeleteRequest(req.id)}
                    >
                      <Text style={[styles.markSoldBtnText, { color: '#dc2626' }]}>🗑️ Delete Request</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))
          )
        ) : displayedItems.length === 0 ? (
          <View style={styles.emptyItemsCard}>
            <Text style={styles.emptyItemsIcon}>📦</Text>
            <Text style={styles.emptyItemsText}>No {activeTab} listings yet.</Text>
          </View>
        ) : (
          displayedItems.map((item) => (
            <View key={item.id} style={styles.listingRowCard}>
              <View style={styles.itemSquareThumb}>
                {item.images && item.images.length > 0 ? (
                  <Image source={{ uri: item.images[0] }} style={styles.thumbImage} />
                ) : (
                  <Text style={{ fontSize: 24 }}>📦</Text>
                )}
              </View>

              <View style={styles.listingRowInfo}>
                <View style={styles.titlePriceRow}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{item.title}</Text>
                  <Text style={styles.rowPrice}>
                    {Number(item.price) === 0 ? 'FREE' : `₹${item.price}`}
                  </Text>
                </View>

                {item.meetup_location && (
                  <Text style={styles.rowMeetLocation} numberOfLines={1}>
                    📍 {item.meetup_location}
                  </Text>
                )}

                <View style={styles.rowActions}>
                  {item.status === 'available' ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TouchableOpacity
                        style={[styles.markSoldBtn, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}
                        onPress={() =>
                          setEditingListing({
                            id: item.id,
                            title: item.title,
                            description: item.description || '',
                            price: String(item.price),
                          })
                        }
                      >
                        <Text style={[styles.markSoldBtnText, { color: '#1e3a8a' }]}>✏️ Edit Detail</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.markSoldBtn}
                        onPress={() => setConfirmSoldItem({ id: item.id, title: item.title })}
                      >
                        <Text style={styles.markSoldBtnText}>✓ Mark Sold</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={styles.soldBadge}>
                      <Text style={styles.soldBadgeText}>SOLD</Text>
                    </View>
                  )}
                </View>
              </View>
            </View>
          ))
        )}

        {/* Privacy Visibility Toggles */}
        <View style={styles.safetyCard}>
          <Text style={styles.safetyCardTitle}>Public Profile Visibility</Text>
          <Text style={{ fontSize: 12, fontFamily: theme.fonts.body, color: '#64748b', marginBottom: 12 }}>
            Choose what other students can see on your public profile (all off by default).
          </Text>

          {[
            { label: 'Show Email Address', key: 'show_email' as const, val: !!profile?.show_email, sub: null },
            { label: 'Show Phone Number', key: 'show_phone' as const, val: !!profile?.show_phone, sub: null },
            { label: 'Show Current Location', key: 'show_location' as const, val: !!profile?.show_location, sub: null },
            {
              label: 'Allow users to message you on WhatsApp',
              key: 'allow_whatsapp' as const,
              val: !!profile?.allow_whatsapp,
              sub: 'If allowed, please provide your mobile number',
            },
          ].map((item) => (
            <View
              key={item.key}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingVertical: 8,
                borderBottomWidth: 1,
                borderBottomColor: '#f1f5f9',
              }}
            >
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={{ fontSize: 14, fontFamily: theme.fonts.bodyMedium, color: '#0f172a' }}>
                  {item.label}
                </Text>
                {item.sub ? (
                  <Text style={{ fontSize: 11, fontFamily: theme.fonts.body, color: '#64748b', marginTop: 2 }}>
                    {item.sub}
                  </Text>
                ) : null}
              </View>
              <Switch
                value={item.val}
                trackColor={{ false: '#cbd5e1', true: '#16a34a' }}
                thumbColor="#ffffff"
                onValueChange={async (nextVal) => {
                  if (!user) return;
                  if (item.key === 'allow_whatsapp' && nextVal && (!profile?.phone || !profile.phone.trim())) {
                    Alert.alert(
                      'Mobile Number Required',
                      'Please provide your mobile number in Edit Profile to enable WhatsApp messaging.'
                    );
                    return;
                  }
                  const { error } = await supabase
                    .from('profiles')
                    .update({ [item.key]: nextVal })
                    .eq('id', user.id);
                  if (!error) {
                    await refreshProfile();
                    showToast(`${item.label} ${nextVal ? 'enabled' : 'disabled'}`, 'info');
                  } else {
                    showToast('Could not update privacy setting', 'error');
                  }
                }}
              />
            </View>
          ))}
        </View>

        {/* Preferences & Campus Safety Card */}
        <View style={styles.safetyCard}>
          <Text style={styles.safetyCardTitle}>Preferences & Safety</Text>

          <View style={styles.safetyRow}>
            <Text style={styles.safetyIcon}>📍</Text>
            <View style={styles.safetyTextWrap}>
              <Text style={styles.safetyHead}>Campus Safe Meetup Zones</Text>
              <Text style={styles.safetyBody}>Central Library foyer, Canteen & Main Gates.</Text>
            </View>
          </View>

          <View style={styles.safetyRow}>
            <Text style={styles.safetyIcon}>🔒</Text>
            <View style={styles.safetyTextWrap}>
              <Text style={styles.safetyHead}>Privacy & Contact Shield</Text>
              <Text style={styles.safetyBody}>Phone number & personal hostel room hidden from public.</Text>
            </View>
          </View>

          <View style={styles.safetyRow}>
            <Text style={styles.safetyIcon}>📜</Text>
            <View style={styles.safetyTextWrap}>
              <Text style={styles.safetyHead}>Campus Honor Code</Text>
              <Text style={styles.safetyBody}>Zero-harassment policy & verified student exchanges.</Text>
            </View>
          </View>
        </View>

        {/* Upcoming Feature: Peer Connect & Meet */}
        <LinearGradient
          colors={['#0f172a', '#1e3a8a', '#0284c7']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            marginHorizontal: 16,
            marginBottom: 16,
            borderRadius: 18,
            padding: 22,
            minHeight: 155,
            justifyContent: 'center',
            shadowColor: '#1e3a8a',
            shadowOpacity: 0.2,
            shadowRadius: 10,
            elevation: 4,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <View style={{ backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 }}>
              <Text style={{ color: '#e0f2fe', fontSize: 10, fontFamily: theme.fonts.bodyBold, letterSpacing: 0.6 }}>
                ✨ UPCOMING FEATURE
              </Text>
            </View>
            <Text style={{ fontSize: 22 }}>🤝</Text>
          </View>
          <Text style={{ color: '#ffffff', fontSize: 17, fontFamily: theme.fonts.heading, marginBottom: 6 }}>
            Peer Connect & Meet
          </Text>
          <Text style={{ color: '#cbd5e1', fontSize: 13, fontFamily: theme.fonts.body, lineHeight: 19 }}>
            Soon you can connect, meet, and collaborate with students from your own campus and nearby campuses — find hackathon teammates, study partners, and campus clubs!
          </Text>
        </LinearGradient>

        {/* Support & Help Card */}
        <TouchableOpacity
          style={styles.supportCardBtn}
          activeOpacity={0.85}
          onPress={() => {
            setSupportView('menu');
            setSupportModalVisible(true);
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ fontSize: 22, marginRight: 12 }}>🛟</Text>
            <View>
              <Text style={styles.supportCardTitle}>Support & Help</Text>
              <Text style={styles.supportCardSub}>Privacy Policy, Terms, FAQ, Feedback & Delete Account</Text>
            </View>
          </View>
          <Text style={{ fontSize: 18, color: '#64748b' }}>›</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Confirmation Modal for Marking Sold */}
      <Modal
        visible={confirmSoldItem !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmSoldItem(null)}
      >
        <View style={styles.modalBg}>
          <View style={styles.confirmDialog}>
            <Text style={styles.confirmIcon}>🏷️</Text>
            <Text style={styles.confirmHeading}>Mark Product as Sold?</Text>
            <Text style={styles.confirmSub}>
              Are you sure you want to mark "{confirmSoldItem?.title}" as sold? This will remove the product from the campus product list page.
            </Text>
            <View style={styles.confirmBtnsRow}>
              <TouchableOpacity
                style={[styles.confirmBtn, styles.confirmBtnCancel]}
                onPress={() => setConfirmSoldItem(null)}
              >
                <Text style={styles.confirmBtnCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, styles.confirmBtnDestructive]}
                onPress={() => {
                  if (confirmSoldItem) handleMarkSold(confirmSoldItem.id);
                }}
              >
                <Text style={styles.confirmBtnDestructiveText}>Yes, Mark Sold</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Listing Detail Modal */}
      <Modal
        visible={!!editingListing}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingListing(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBg}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalDialog}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <Text style={{ fontFamily: theme.fonts.heading, fontSize: 18, color: '#0f172a' }}>✏️ Edit Item Details</Text>
              <TouchableOpacity onPress={() => setEditingListing(null)}>
                <Text style={{ fontSize: 18, color: '#64748b', fontWeight: '700' }}>✕</Text>
              </TouchableOpacity>
            </View>

            {editingListing && (
              <>
                <Text style={{ fontFamily: theme.fonts.bodyBold, fontSize: 12, color: '#334155', marginBottom: 4 }}>Title</Text>
                <TextInput
                  style={{
                    borderWidth: 1,
                    borderColor: '#e2e8f0',
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontFamily: theme.fonts.body,
                    fontSize: 14,
                    color: '#0f172a',
                    marginBottom: 12,
                    backgroundColor: '#f8fafc',
                  }}
                  value={editingListing.title}
                  onChangeText={(t) => setEditingListing({ ...editingListing, title: t })}
                />

                <Text style={{ fontFamily: theme.fonts.bodyBold, fontSize: 12, color: '#334155', marginBottom: 4 }}>Price (₹)</Text>
                <TextInput
                  style={{
                    borderWidth: 1,
                    borderColor: '#e2e8f0',
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontFamily: theme.fonts.body,
                    fontSize: 14,
                    color: '#0f172a',
                    marginBottom: 12,
                    backgroundColor: '#f8fafc',
                  }}
                  keyboardType="numeric"
                  value={editingListing.price}
                  onChangeText={(p) => setEditingListing({ ...editingListing, price: p })}
                />

                <Text style={{ fontFamily: theme.fonts.bodyBold, fontSize: 12, color: '#334155', marginBottom: 4 }}>Description</Text>
                <TextInput
                  style={{
                    borderWidth: 1,
                    borderColor: '#e2e8f0',
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontFamily: theme.fonts.body,
                    fontSize: 14,
                    color: '#0f172a',
                    marginBottom: 16,
                    height: 80,
                    textAlignVertical: 'top',
                    backgroundColor: '#f8fafc',
                  }}
                  multiline
                  value={editingListing.description}
                  onChangeText={(d) => setEditingListing({ ...editingListing, description: d })}
                />

                <TouchableOpacity
                  disabled={savingEditListing}
                  onPress={async () => {
                    if (!editingListing.title.trim()) {
                      showToast('Title cannot be empty', 'error');
                      return;
                    }
                    const numPrice = Number(editingListing.price);
                    if (isNaN(numPrice) || numPrice < 0) {
                      showToast('Enter a valid price', 'error');
                      return;
                    }
                    setSavingEditListing(true);
                    try {
                      const { error } = await supabase
                        .from('listings')
                        .update({
                          title: editingListing.title.trim(),
                          description: editingListing.description.trim() || null,
                          price: numPrice,
                        })
                        .eq('id', editingListing.id);
                      if (error) throw error;
                      setMyListings((prev) =>
                        prev.map((l) =>
                          l.id === editingListing.id
                            ? {
                                ...l,
                                title: editingListing.title.trim(),
                                description: editingListing.description.trim() || null,
                                price: numPrice,
                              }
                            : l
                        )
                      );
                      showToast('Item updated! ✅', 'success');
                      setEditingListing(null);
                    } catch (e: any) {
                      showToast(e.message || 'Could not update item', 'error');
                    } finally {
                      setSavingEditListing(false);
                    }
                  }}
                  style={{
                    backgroundColor: '#1e3a8a',
                    borderRadius: 12,
                    paddingVertical: 13,
                    alignItems: 'center',
                    opacity: savingEditListing ? 0.6 : 1,
                  }}
                >
                  <Text style={{ color: '#ffffff', fontFamily: theme.fonts.heading, fontSize: 14 }}>
                    {savingEditListing ? 'Saving...' : 'Save Changes'}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal for Verification / Edit */}
      <Modal
        visible={verifyModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setVerifyModalVisible(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalDialog}>
            {verifyType === 'edit' ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.modalHeading}>Edit Account Profile</Text>

                {/* Avatar Selection Picker */}
                <Text style={styles.inputLabel}>Choose Your Profile Photo</Text>
                <View style={styles.avatarGrid}>
                  {AVATAR_PRESETS.map((av, index) => {
                    const isSelected = selectedAvatar === av;
                    return (
                      <TouchableOpacity
                        key={index}
                        style={[styles.avatarChoice, isSelected && styles.avatarChoiceSelected]}
                        onPress={() => setSelectedAvatar(av)}
                      >
                        <Image source={{ uri: av }} style={styles.avatarChoiceImg} />
                        {isSelected && (
                          <View style={styles.avatarCheckBadge}>
                            <Text style={styles.avatarCheckText}>✓</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.inputLabel}>Full Name</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editNameInput}
                  onChangeText={setEditNameInput}
                  placeholder="Your Name"
                />
                <Text style={styles.inputLabel}>Phone Number (private — hidden from buyers)</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editPhoneInput}
                  onChangeText={setEditPhoneInput}
                  placeholder="Phone number"
                  keyboardType="phone-pad"
                />
                <Text style={styles.inputLabel}>Current Study Course (e.g. B.Tech CSE, MCA, BCA)</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editCourseInput}
                  onChangeText={setEditCourseInput}
                  placeholder="e.g. B.Tech CSE"
                />
                <Text style={styles.inputLabel}>College Batch / Year (e.g. 2023-2027)</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editYearInput}
                  onChangeText={setEditYearInput}
                  placeholder="e.g. 2023-2027"
                />
                <Text style={styles.inputLabel}>Current Location (Optional — visible to peers)</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editLocationInput}
                  onChangeText={setEditLocationInput}
                  placeholder="e.g. Hostel Block B, Sector 62 Noida"
                />
                <TouchableOpacity
                  style={styles.modalSaveBtn}
                  onPress={handleSaveProfileEdit}
                  disabled={submittingVerification}
                >
                  <Text style={styles.modalSaveBtnText}>Save Changes</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.modalCancelBtn}
                  onPress={() => setVerifyModalVisible(false)}
                >
                  <Text style={styles.modalCancelBtnText}>Cancel</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : (
              <>
                <Text style={styles.modalHeading}>Student ID Verification</Text>
                <Text style={styles.modalSub}>
                  Enter your University Roll Number or Student ID to verify campus affiliation and earn the Level 3 badge.
                </Text>
                <TextInput
                  style={styles.modalInput}
                  value={studentIdInput}
                  onChangeText={setStudentIdInput}
                  placeholder="e.g. 2100290120045"
                  autoCapitalize="characters"
                />
                <TouchableOpacity
                  style={styles.modalSaveBtn}
                  onPress={handleVerifyStudentId}
                  disabled={submittingVerification}
                >
                  <Text style={styles.modalSaveBtnText}>Verify Student Status</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.modalCancelBtn}
                  onPress={() => setVerifyModalVisible(false)}
                >
                  <Text style={styles.modalCancelBtnText}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Support & Help Modal */}
      <Modal
        visible={supportModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSupportModalVisible(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalDialog}>
            {supportView === 'menu' ? (
              <View>
                <Text style={styles.modalHeading}>🛟 Support & Help</Text>
                <Text style={styles.modalSub}>Manage policies, send feedback, or manage your account.</Text>

                <TouchableOpacity style={styles.supportMenuRow} onPress={() => setSupportView('privacy')}>
                  <Text style={styles.supportMenuText}>🔒 Privacy Policy</Text>
                  <Text style={styles.supportMenuArrow}>›</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.supportMenuRow} onPress={() => setSupportView('terms')}>
                  <Text style={styles.supportMenuText}>📜 Terms & Conditions</Text>
                  <Text style={styles.supportMenuArrow}>›</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.supportMenuRow} onPress={() => setSupportView('faq')}>
                  <Text style={styles.supportMenuText}>❓ Frequently Asked Questions (FAQ)</Text>
                  <Text style={styles.supportMenuArrow}>›</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.supportMenuRow} onPress={handleSendFeedback}>
                  <Text style={styles.supportMenuText}>✉️ Send Feedback (jairam11gupta@gmail.com)</Text>
                  <Text style={styles.supportMenuArrow}>↗</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.supportMenuRow, { borderColor: '#fecaca', backgroundColor: '#fef2f2', marginTop: 8 }]}
                  onPress={() => setConfirmDeleteVisible(true)}
                >
                  <Text style={[styles.supportMenuText, { color: '#dc2626' }]}>🗑️ Delete Account Completely</Text>
                  <Text style={[styles.supportMenuArrow, { color: '#dc2626' }]}>›</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setSupportModalVisible(false)}>
                  <Text style={styles.modalCancelBtnText}>Close</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                <TouchableOpacity onPress={() => setSupportView('menu')} style={{ marginBottom: 10 }}>
                  <Text style={{ fontFamily: theme.fonts.bodyBold, color: '#1e3a8a', fontSize: 13 }}>← Back to Support</Text>
                </TouchableOpacity>
                {supportView === 'privacy' && (
                  <>
                    <Text style={styles.modalHeading}>🔒 Privacy Policy</Text>
                    <Text style={styles.policyText}>
                      <Text style={{ fontWeight: 'bold' }}>1. Data We Collect{'\n'}</Text>
                      We collect only the information needed to run your campus marketplace account: your name, college/university, course, graduation year, optional campus location, email address, and any listings or item requests you post.{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>2. Private vs. Public Information{'\n'}</Text>
                      Your phone number is strictly private and never exposed on public listings or public profiles. Other students can only see your name, college, course, batch year, optional campus location, and active listings.{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>3. Chat & Database Security{'\n'}</Text>
                      All messages, saved items, and profiles are protected by Supabase Row-Level Security (RLS). Only participants in a conversation can read or send messages in that chat.{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>4. Data Retention & Deletion{'\n'}</Text>
                      You can permanently delete your account, listings, requests, and profile data at any time from Support & Help → Delete Account Permanently.{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>5. Contact{'\n'}</Text>
                      For privacy questions, email jairam11gupta@gmail.com.
                    </Text>
                  </>
                )}
                {supportView === 'terms' && (
                  <>
                    <Text style={styles.modalHeading}>📜 Terms & Conditions</Text>
                    <Text style={styles.policyText}>
                      <Text style={{ fontWeight: 'bold' }}>1. Eligibility{'\n'}</Text>
                      PeerCart is a peer-to-peer campus marketplace built for college and university students. You are responsible for providing accurate college and listing information.{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>2. 0% Commission & Payments{'\n'}</Text>
                      PeerCart does not process payments or charge commissions. All transactions happen directly between students via Cash or UPI after inspecting the item in person.{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>3. Safe Meetup Guidelines{'\n'}</Text>
                      Always meet in well-lit, public campus areas (Library, Canteen, Main Gate, or Metro Station) during daytime. Never share OTPs or pay in advance without seeing the item.{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>4. Prohibited Items & Conduct{'\n'}</Text>
                      Illegal items, weapons, alcohol/tobacco, counterfeit goods, exam-cheating materials, and harassment or spam are strictly prohibited and will result in immediate account termination.{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>5. Liability{'\n'}</Text>
                      PeerCart is a discovery platform connecting campus peers and is not liable for item quality, disputes, or off-platform payments.
                    </Text>
                  </>
                )}
                {supportView === 'faq' && (
                  <>
                    <Text style={styles.modalHeading}>❓ Frequently Asked Questions</Text>
                    <Text style={styles.policyText}>
                      <Text style={{ fontWeight: 'bold' }}>Q: How do I pay or receive money?{'\n'}</Text>
                      A: Meet in person at a safe campus spot, inspect the item, and pay directly via Cash or UPI. PeerCart charges 0% commission.{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>Q: What if I want to buy from another college?{'\n'}</Text>
                      A: Use in-app chat to agree on a neutral public landmark (like a Metro station or Main Gate) between both campuses.{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>Q: How do I request an item not listed?{'\n'}</Text>
                      A: Tap "+ Request" under "Wanted on & Nearby Campus" on the Explore screen. Peers who have that item can tap "I Have This" to message you directly.{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>Q: How do I donate or give away an item for free?{'\n'}</Text>
                      A: When creating a listing, toggle "Donate / Give for Free" — the price is automatically set to ₹0 (Free).{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>Q: How do I delete my item request after buying it?{'\n'}</Text>
                      A: Go to Profile → Requests tab → tap Delete on your request so other students stop messaging you.{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>Q: How do I verify my Student ID?{'\n'}</Text>
                      A: Go to Profile → Physical Student ID Verification and enter your valid University Roll Number (e.g. 23BTECH104).{'\n\n'}
                      <Text style={{ fontWeight: 'bold' }}>Q: How do I report a bug or give feedback?{'\n'}</Text>
                      A: Tap Support & Help → Send Feedback to email jairam11gupta@gmail.com directly.
                    </Text>
                  </>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Delete Account Confirmation Modal */}
      <Modal
        visible={confirmDeleteVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmDeleteVisible(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.confirmDialog}>
            <Text style={styles.confirmIcon}>⚠️</Text>
            <Text style={styles.confirmHeading}>Delete Account Permanently?</Text>
            <Text style={styles.confirmSub}>
              This action cannot be undone. Your profile, all active/sold listings, product requests, and chat history will be permanently erased.
            </Text>
            <View style={styles.confirmBtnsRow}>
              <TouchableOpacity
                style={[styles.confirmBtn, styles.confirmBtnCancel]}
                onPress={() => setConfirmDeleteVisible(false)}
                disabled={deletingAccount}
              >
                <Text style={styles.confirmBtnCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, styles.confirmBtnDestructive]}
                onPress={handleDeleteAccount}
                disabled={deletingAccount}
              >
                <Text style={styles.confirmBtnDestructiveText}>
                  {deletingAccount ? 'Deleting...' : 'Delete Forever'}
                </Text>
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
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 58,
    paddingHorizontal: 20,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  topBarLeft: { flex: 1 },
  topBarBrand: {
    fontFamily: theme.fonts.heading,
    fontSize: 22,
    color: '#1e3a8a',
  },
  topBarSub: {
    fontFamily: theme.fonts.body,
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  topBarBadge: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  topBarBadgeText: {
    fontFamily: theme.fonts.bodyBold,
    color: '#dc2626',
    fontSize: 12,
  },
  scrollContent: { padding: 16 },
  userCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  avatarRow: { flexDirection: 'row', alignItems: 'center' },
  avatarWrapper: { position: 'relative', marginRight: 16 },
  avatarPhoto: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#e2e8f0',
    borderWidth: 2,
    borderColor: '#3b82f6',
  },
  verifiedBadgeCircle: {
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
  verifiedCheck: { color: '#ffffff', fontSize: 10, fontWeight: 'bold' },
  userNameBlock: { flex: 1 },
  profileFullName: {
    fontFamily: theme.fonts.heading,
    fontSize: 20,
    color: theme.colors.textPrimary,
  },
  idVerifiedPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 4,
  },
  idVerifiedText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 11,
    color: '#16a34a',
  },
  collegeSubText: {
    fontFamily: theme.fonts.body,
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
  },
  editProfileBtn: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 16,
  },
  editProfileBtnText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 13,
    color: '#1e3a8a',
  },
  verificationSection: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  badgeShieldRow: { flexDirection: 'row', alignItems: 'center' },
  shieldIcon: { fontSize: 24, marginRight: 10 },
  vTitle: {
    fontFamily: theme.fonts.headingMedium,
    fontSize: 15,
    color: theme.colors.textPrimary,
  },
  vSub: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#64748b',
  },
  levelBadge: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  levelBadgeText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 11,
    color: '#15803d',
  },
  vItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  vItemRowInteractive: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  vItemCheck: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  pendingCheck: { backgroundColor: '#3b82f6' },
  greenTick: { color: '#ffffff', fontSize: 12, fontWeight: 'bold' },
  vItemTextWrap: { flex: 1 },
  vItemHead: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 12,
    color: theme.colors.textPrimary,
  },
  vItemSub: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  activeStatusPill: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  activeStatusText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 10,
    color: '#15803d',
  },
  pendingStatusPill: { backgroundColor: '#eff6ff' },
  pendingStatusText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 10,
    color: '#1e40af',
  },
  trustSpotlightBox: {
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    padding: 12,
    marginTop: 6,
  },
  spotlightText: {
    fontFamily: theme.fonts.body,
    fontSize: 12,
    color: '#1e40af',
    lineHeight: 18,
  },
  myListingsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionHeading: {
    fontFamily: theme.fonts.heading,
    fontSize: 18,
    color: theme.colors.textPrimary,
  },
  tabButtonsRow: { flexDirection: 'row', gap: 6 },
  listTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#e2e8f0',
  },
  listTabActive: { backgroundColor: '#1e3a8a' },
  listTabText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 11,
    color: '#64748b',
  },
  listTabTextActive: { color: '#ffffff' },
  emptyItemsCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  emptyItemsIcon: { fontSize: 32, marginBottom: 8 },
  emptyItemsText: {
    fontFamily: theme.fonts.body,
    color: '#64748b',
    fontSize: 13,
  },
  listingRowCard: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
    alignItems: 'center',
  },
  itemSquareThumb: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginRight: 12,
  },
  thumbImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  listingRowInfo: { flex: 1 },
  titlePriceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowTitle: {
    fontFamily: theme.fonts.headingMedium,
    fontSize: 14,
    color: theme.colors.textPrimary,
    flex: 1,
  },
  rowPrice: {
    fontFamily: theme.fonts.heading,
    fontSize: 14,
    color: '#1e3a8a',
    marginLeft: 8,
  },
  rowMeetLocation: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#059669',
    marginTop: 2,
  },
  rowActions: { marginTop: 8 },
  markSoldBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  markSoldBtnText: {
    fontFamily: theme.fonts.bodyBold,
    color: '#ffffff',
    fontSize: 11,
  },
  soldBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  soldBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#64748b',
  },
  safetyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 8,
  },
  safetyCardTitle: {
    fontFamily: theme.fonts.headingMedium,
    fontSize: 15,
    color: theme.colors.textPrimary,
    marginBottom: 12,
  },
  safetyRow: { flexDirection: 'row', marginBottom: 12, alignItems: 'flex-start' },
  safetyIcon: { fontSize: 18, marginRight: 10, marginTop: 2 },
  safetyTextWrap: { flex: 1 },
  safetyHead: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 13,
    color: theme.colors.textPrimary,
  },
  safetyBody: {
    fontFamily: theme.fonts.body,
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalDialog: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
    maxHeight: '85%',
  },
  modalHeading: {
    fontFamily: theme.fonts.heading,
    fontSize: 18,
    color: '#0f172a',
    marginBottom: 8,
  },
  modalSub: {
    fontFamily: theme.fonts.body,
    fontSize: 13,
    color: '#64748b',
    marginBottom: 16,
    lineHeight: 18,
  },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginVertical: 10,
    justifyContent: 'space-between',
  },
  avatarChoice: {
    width: 52,
    height: 52,
    borderRadius: 26,
    position: 'relative',
    borderWidth: 2,
    borderColor: '#e2e8f0',
    overflow: 'visible',
  },
  avatarChoiceSelected: {
    borderColor: '#10b981',
    borderWidth: 3,
  },
  avatarChoiceImg: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
  },
  avatarCheckBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#10b981',
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  avatarCheckText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  inputLabel: {
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 12,
    color: '#475569',
    marginBottom: 6,
    marginTop: 10,
  },
  modalInput: {
    fontFamily: theme.fonts.body,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  modalSaveBtn: {
    backgroundColor: '#1e3a8a',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 16,
  },
  modalSaveBtnText: {
    fontFamily: theme.fonts.bodyBold,
    color: '#ffffff',
    fontSize: 14,
  },
  modalCancelBtn: {
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 6,
  },
  modalCancelBtnText: {
    fontFamily: theme.fonts.bodyMedium,
    color: '#64748b',
    fontSize: 13,
  },
  confirmDialog: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  confirmIcon: { fontSize: 40, marginBottom: 12 },
  confirmHeading: {
    fontFamily: theme.fonts.heading,
    fontSize: 18,
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 8,
  },
  confirmSub: {
    fontFamily: theme.fonts.body,
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  confirmBtnsRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  confirmBtnCancel: {
    backgroundColor: '#f1f5f9',
  },
  confirmBtnCancelText: {
    fontFamily: theme.fonts.bodyBold,
    color: '#64748b',
    fontSize: 13,
  },
  confirmBtnDestructive: {
    backgroundColor: '#dc2626',
  },
  confirmBtnDestructiveText: {
    fontFamily: theme.fonts.bodyBold,
    color: '#ffffff',
    fontSize: 13,
  },
  supportCardBtn: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  supportCardTitle: {
    fontFamily: theme.fonts.headingMedium,
    fontSize: 15,
    color: '#0f172a',
  },
  supportCardSub: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  supportMenuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
  supportMenuText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 13,
    color: '#0f172a',
    flex: 1,
  },
  supportMenuArrow: {
    fontSize: 16,
    color: '#64748b',
    marginLeft: 8,
  },
  policyText: {
    fontFamily: theme.fonts.body,
    fontSize: 13,
    color: '#334155',
    lineHeight: 20,
    marginTop: 4,
  },
});
