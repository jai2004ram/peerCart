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
  KeyboardAvoidingView,
  Linking,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../lib/supabase';
import { getCached, setCache } from '../lib/cache';
import { ListingGridSkeleton } from '../components/Skeleton';
import { Listing, ListingCategory, College, ProductRequest } from '../types/database';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { theme } from '../theme';
import { INDIAN_COLLEGES } from '../constants/indianColleges';

const CATEGORIES: { label: string; value: ListingCategory | 'all' }[] = [
  { label: 'All Categories', value: 'all' },
  { label: 'Notes 📝', value: 'notes' },
  { label: 'Books 📚', value: 'books' },
  { label: 'Electronics 💻', value: 'electronics' },
  { label: 'Stationery ✏️', value: 'stationery' },
  { label: 'Hostel Gear 🛏️', value: 'hostel_gear' },
];

const PRICE_FILTERS = [
  { label: 'Any Price', min: 0, max: 999999 },
  { label: 'Free (₹0)', min: 0, max: 0 },
  { label: 'Under ₹500', min: 0, max: 500 },
  { label: '₹500 - ₹1,500', min: 500, max: 1500 },
  { label: '₹1,500+', min: 1500, max: 999999 },
];

export const HomeScreen: React.FC<{
  onSelectListing: (listing: Listing) => void;
  onOpenCreate: () => void;
  onOpenChats: () => void;
  onOpenProfile: () => void;
  onOpenSellerProfile?: (sellerId: string) => void;
  onOpenAllRequests?: () => void;
  onOpenAllListings?: () => void;
  onRespondToRequest?: (req: ProductRequest) => void;
  savedListingIds: string[];
  onToggleSave: (id: string) => void;
  initialCategory?: ListingCategory | 'all';
  onlySaved?: boolean;
  hasUnreadMessages?: boolean;
}> = ({
  onSelectListing,
  onOpenCreate,
  onOpenChats,
  onOpenProfile,
  onOpenSellerProfile,
  onOpenAllRequests,
  onOpenAllListings,
  onRespondToRequest,
  savedListingIds,
  onToggleSave,
  initialCategory = 'all',
  onlySaved = false,
  hasUnreadMessages = false,
}) => {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const [listings, setListings] = useState<Listing[]>([]);
  const [requests, setRequests] = useState<ProductRequest[]>([]);
  const [colleges, setColleges] = useState<College[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ListingCategory | 'all'>(initialCategory);
  const [scopeFilter, setScopeFilter] = useState<'all' | 'my_college'>('all');
  const [priceFilterIndex, setPriceFilterIndex] = useState(0);
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [filterCollegeId, setFilterCollegeId] = useState<string | null>(null);
  const [filterCollegeSearch, setFilterCollegeSearch] = useState('');

  // Request a Product Modal State
  const [requestModalVisible, setRequestModalVisible] = useState(false);
  const [reqTitle, setReqTitle] = useState('');
  const [reqCategory, setReqCategory] = useState<ListingCategory>('books');
  const [reqCategoryDropdownOpen, setReqCategoryDropdownOpen] = useState(false);
  const [reqUrgency, setReqUrgency] = useState<'urgent' | 'normal' | 'flexible'>('normal');
  const [reqBudget, setReqBudget] = useState('');
  const [reqDescription, setReqDescription] = useState('');
  const [activeRequestDetail, setActiveRequestDetail] = useState<ProductRequest | null>(null);
  const [submittingReq, setSubmittingReq] = useState(false);

  // Fetch available colleges for the filter
  useEffect(() => {
    supabase
      .from('colleges')
      .select('*')
      .order('name')
      .then(({ data }) => {
        if (data) setColleges(data as College[]);
      });
  }, []);

  useEffect(() => {
    setSelectedCategory(initialCategory);
  }, [initialCategory]);

  const PAGE_SIZE = 20;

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

      // Category filter
      if (selectedCategory !== 'all') {
        query = query.eq('category', selectedCategory);
      }

      // College Scope filter
      if (scopeFilter === 'my_college' && profile?.college_id) {
        query = query.eq('college_id', profile.college_id);
      } else if (filterCollegeId) {
        query = query.eq('college_id', filterCollegeId);
      }

      // Price filter
      const pFilter = PRICE_FILTERS[priceFilterIndex];
      if (pFilter.max === 0) {
        query = query.eq('price', 0);
      } else {
        query = query.gte('price', pFilter.min).lte('price', pFilter.max);
      }

      // Search keyword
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
          const cacheKey = `home_${selectedCategory}_${scopeFilter}_${priceFilterIndex}_${filterCollegeId || 'all'}_${search.trim()}`;
          setCache(cacheKey, fetched);
        }
      }
    } catch (e) {
      console.warn('Error fetching listings:', e);
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  };

  const loadMoreListings = () => {
    if (loading || loadingMore || !hasMore || onlySaved) return;
    setLoadingMore(true);
    fetchListings(page + 1, true);
  };

  const fetchRequests = async () => {
    try {
      const { data, error } = await supabase
        .from('product_requests')
        .select('*, requester:profiles(full_name, avatar_url, is_verified, allow_whatsapp, phone), college:colleges(name, short_name)')
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(10);

      if (!error && data) {
        setRequests(data as ProductRequest[]);
      }
    } catch (e) {
      console.warn('Error fetching requests:', e);
    }
  };

  const handleCreateRequest = async () => {
    if (!reqTitle.trim()) {
      showToast('Please enter what item you need', 'error');
      return;
    }
    if (!user) return;
    setSubmittingReq(true);
    try {
      const { error } = await supabase.from('product_requests').insert({
        user_id: user.id,
        college_id: profile?.college_id || null,
        title: reqTitle.trim(),
        category: reqCategory,
        urgency: reqUrgency,
        max_budget: reqBudget.trim() ? Number(reqBudget.trim()) : null,
        description: reqDescription.trim() || null,
        status: 'open',
      });
      if (error) throw error;
      showToast('Request posted! Campus peers notified 🔔', 'success');
      setRequestModalVisible(false);
      setReqTitle('');
      setReqBudget('');
      setReqDescription('');
      fetchRequests();
    } catch (e: any) {
      showToast(e.message || 'Could not post request (run latest SQL)', 'error');
    } finally {
      setSubmittingReq(false);
    }
  };

  useEffect(() => {
    const cacheKey = `home_${selectedCategory}_${scopeFilter}_${priceFilterIndex}_${filterCollegeId || 'all'}_${search.trim()}`;
    const cached = getCached<Listing[]>(cacheKey);
    if (cached && cached.length > 0) {
      setListings(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    fetchListings(0, false);
    fetchRequests();
  }, [selectedCategory, scopeFilter, priceFilterIndex, filterCollegeId, search]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchListings(0, false);
    fetchRequests();
  };

  const isFilterActive = priceFilterIndex > 0 || filterCollegeId !== null;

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
        {/* Strict 1:1 Square Image Container with Consistent Background */}
        <View style={styles.imageSquare}>
          {hasImage ? (
            <Image
              source={{ uri: listing.images[0] }}
              style={styles.cardImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.placeholderBox}>
              <Text style={styles.placeholderEmoji}>
                {listing.category === 'notes' ? '📝' : listing.category === 'books' ? '📚' : '📦'}
              </Text>
            </View>
          )}

          {/* Bookmark / Save Button */}
          <TouchableOpacity
            style={[styles.bookmarkBtn, isSaved && styles.bookmarkBtnActive]}
            onPress={(e) => {
              e.stopPropagation();
              onToggleSave(listing.id);
            }}
          >
            <Text style={styles.bookmarkIcon}>{isSaved ? '🔖' : '🏷️'}</Text>
          </TouchableOpacity>

          {/* Campus Tag Pill in Top-Right */}
          <View style={[styles.campusTag, isMyCollege ? styles.campusTagMy : styles.campusTagOther]}>
            <Text style={[styles.campusTagText, isMyCollege ? styles.campusTagTextMy : styles.campusTagTextOther]} numberOfLines={1}>
              {isMyCollege ? '🎓 My Campus' : (listing.college?.short_name || 'Nearby')}
            </Text>
          </View>
        </View>

        {/* Card Info Section */}
        <View style={styles.cardInfo}>
          {/* Strong Price Typography */}
          <View style={styles.priceRow}>
            <Text style={styles.priceText}>
              {isFree ? 'FREE' : `₹${Number(listing.price).toLocaleString('en-IN')}`}
            </Text>
            {listing.meetup_location ? (
              <Text style={styles.meetPill} numberOfLines={1}>
                📍 {listing.meetup_location}
              </Text>
            ) : null}
          </View>

          {/* Title */}
          <Text style={styles.itemTitle} numberOfLines={2}>
            {listing.title}
          </Text>

          {/* Seller Block with Verification Indicator (Tappable) */}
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

            <View style={styles.sellerInfoCol}>
              <View style={styles.sellerNameBadgeRow}>
                <Text style={styles.sellerName} numberOfLines={1}>
                  {listing.seller?.full_name || 'Student Peer'}
                </Text>
                {listing.seller?.is_verified && (
                  <Text style={styles.verifiedTick}>✓</Text>
                )}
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

  // Header Section inside FlatList: Wanted on Campus (Always visible at top even with thousands of listings)
  const renderWantedHeader = () => {
    if (onlySaved) return null;
    return (
      <View style={styles.wantedSection}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.trustBannerTitle}>Wanted on & Nearby Campus 🙋</Text>
            <Text style={styles.trustBannerSub}>Peers looking for items — sell yours directly!</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {onOpenAllRequests && (
              <TouchableOpacity
                style={{ backgroundColor: '#e2e8f0', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 }}
                onPress={onOpenAllRequests}
              >
                <Text style={{ color: '#0f172a', fontSize: 11, fontFamily: theme.fonts.bodyBold }}>More →</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={{ backgroundColor: '#0f172a', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 }}
              onPress={() => setRequestModalVisible(true)}
            >
              <Text style={{ color: '#fff', fontSize: 11, fontFamily: theme.fonts.bodyBold }}>+ Request</Text>
            </TouchableOpacity>
          </View>
        </View>

        {requests.length === 0 ? (
          <View style={{ backgroundColor: '#fffbeb', padding: 14, borderRadius: 14, borderWidth: 1, borderColor: '#fde68a' }}>
            <Text style={{ fontFamily: theme.fonts.body, fontSize: 12, color: '#92400e' }}>
              No active item requests yet. Need a specific book or calculator? Tap "+ Request" to notify your campus!
            </Text>
          </View>
        ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {[...requests]
            .sort((a, b) => (a.urgency === 'urgent' ? -1 : b.urgency === 'urgent' ? 1 : 0))
            .map((req) => {
              const isUrgent = req.urgency === 'urgent';
              return (
                <TouchableOpacity
                  key={req.id}
                  activeOpacity={0.85}
                  onPress={() => setActiveRequestDetail(req)}
                  style={{
                    width: 175,
                    backgroundColor: isUrgent ? '#fef2f2' : '#fffbeb',
                    borderRadius: 16,
                    padding: 12,
                    borderWidth: 1.5,
                    borderColor: isUrgent ? '#fecaca' : '#fde68a',
                    shadowColor: isUrgent ? '#dc2626' : '#d97706',
                    shadowOpacity: 0.08,
                    shadowRadius: 6,
                    elevation: 2,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                    <View
                      style={{
                        backgroundColor: isUrgent ? '#fee2e2' : '#fef3c7',
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        borderRadius: 6,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 9,
                          fontFamily: theme.fonts.bodyBold,
                          color: isUrgent ? '#dc2626' : '#b45309',
                        }}
                      >
                        {isUrgent ? '🔥 URGENT' : '🙋 WANTED'}
                      </Text>
                    </View>
                    {req.max_budget ? (
                      <Text style={{ fontSize: 12, fontFamily: theme.fonts.heading, color: '#0f172a' }}>
                        ≤ ₹{req.max_budget}
                      </Text>
                    ) : null}
                  </View>
                <Text style={{ fontFamily: theme.fonts.bodyBold, fontSize: 13, color: '#0f172a', marginBottom: 4 }} numberOfLines={2}>
                  {req.title}
                </Text>
                <Text style={{ fontFamily: theme.fonts.body, fontSize: 10, color: '#78350f', marginBottom: 10 }} numberOfLines={1}>
                  {req.requester?.full_name || 'Student'} • {req.college?.short_name || 'Campus'}
                </Text>
                {req.user_id !== user?.id && (
                  <TouchableOpacity
                    style={{ backgroundColor: '#0f172a', paddingVertical: 7, borderRadius: 8, alignItems: 'center' }}
                    onPress={() => onRespondToRequest && onRespondToRequest(req)}
                  >
                    <Text style={{ fontFamily: theme.fonts.bodyBold, fontSize: 11, color: '#ffffff' }}>
                      I have this →
                    </Text>
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 18, marginBottom: 8 }}>
          <Text style={styles.trustBannerTitle}>Campus Listings</Text>
          {onOpenAllListings && (
            <TouchableOpacity onPress={onOpenAllListings} activeOpacity={0.7}>
              <Text style={{ color: '#1e3a8a', fontFamily: theme.fonts.bodyBold, fontSize: 13 }}>
                See all items →
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  // Footer Discovery Section (See All Items button + Safe Campus Protocol)
  const renderFooterDiscovery = () => (
    <View style={styles.footerSection}>
      {onOpenAllListings && (
        <TouchableOpacity
          onPress={onOpenAllListings}
          activeOpacity={0.85}
          style={{
            backgroundColor: '#1e3a8a',
            borderRadius: 14,
            paddingVertical: 14,
            alignItems: 'center',
            marginBottom: 16,
          }}
        >
          <Text style={{ color: '#ffffff', fontFamily: theme.fonts.heading, fontSize: 15 }}>
            See all items →
          </Text>
        </TouchableOpacity>
      )}
      <View style={styles.trustBanner}>
        <View style={styles.trustBannerHeader}>
          <Text style={styles.trustBannerIcon}>🛡️</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.trustBannerTitle, { color: '#ffffff' }]}>Safe Campus Protocol</Text>
            <Text style={[styles.trustBannerSub, { color: '#94a3b8' }]}>Built exclusively for student-to-student exchange</Text>
          </View>
        </View>

        <View style={[styles.trustPointsRow, { borderTopColor: '#1e293b' }]}>
          <View style={styles.trustPoint}>
            <Text style={styles.trustPointIcon}>🤝</Text>
            <Text style={[styles.trustPointTitle, { color: '#ffffff' }]}>Public Hand-off</Text>
            <Text style={[styles.trustPointDesc, { color: '#94a3b8' }]}>Meet at Library or Canteen hubs</Text>
          </View>
          <View style={styles.trustPoint}>
            <Text style={styles.trustPointIcon}>💬</Text>
            <Text style={[styles.trustPointTitle, { color: '#ffffff' }]}>Direct Chat</Text>
            <Text style={[styles.trustPointDesc, { color: '#94a3b8' }]}>Talk & negotiate before buying</Text>
          </View>
          <View style={styles.trustPoint}>
            <Text style={styles.trustPointIcon}>⚡</Text>
            <Text style={[styles.trustPointTitle, { color: '#ffffff' }]}>0% Fees</Text>
            <Text style={[styles.trustPointDesc, { color: '#94a3b8' }]}>Inspect first, pay offline</Text>
          </View>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* ── Top Header Bar ── */}
      <View style={styles.navBar}>
        <View style={styles.navBrand}>
          <Image
            source={require('../../assets/peercart-logo.png')}
            style={styles.navLogo}
            resizeMode="contain"
          />
          <View>
            <Text style={styles.navTitle}>PeerCart</Text>
            <Text style={styles.navSubtitle} numberOfLines={1}>
              {profile?.college?.short_name || profile?.college?.name || 'Campus Peer Exchange'}
            </Text>
          </View>
        </View>

        <View style={styles.topRightActions}>
          {/* Borderless Chat Icon with Dynamic Red Notification Dot */}
          <TouchableOpacity
            style={styles.chatIconBtnBorderless}
            activeOpacity={0.75}
            onPress={onOpenChats}
          >
            <Image
              source={require('../../assets/chat-icon.png')}
              style={styles.chatIconImg}
              resizeMode="contain"
            />
            {hasUnreadMessages && <View style={styles.chatRedDot} />}
          </TouchableOpacity>

          {/* Profile Avatar Button */}
          <TouchableOpacity
            style={styles.profileAvatarButton}
            activeOpacity={0.8}
            onPress={onOpenProfile}
          >
            {profile?.avatar_url && profile.avatar_url.startsWith('http') ? (
              <Image source={{ uri: profile.avatar_url }} style={styles.topProfileImg} />
            ) : (
              <Text style={styles.profileAvatarIcon}>👤</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Hero Promo Banner with Black-to-Blue Gradient ── */}
      {!onlySaved ? (
        <LinearGradient
          colors={['#020617', '#0f172a', '#1e3a8a']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.heroBannerCard}
        >
          <View style={styles.heroBannerLeft}>
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeText}>CAMPUS HUB</Text>
            </View>
            <Text style={styles.heroBannerTitle}>Good finds, closer to campus.</Text>
            <Text style={styles.heroBannerSub}>
              Buy & sell textbooks, notes & gear with peers.
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity style={styles.heroBannerBtn} onPress={onOpenCreate}>
                <Text style={styles.heroBannerBtnText}>+ List Item</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.heroBannerBtn, { backgroundColor: '#1e3a8a', borderWidth: 1, borderColor: '#60a5fa' }]}
                onPress={() => setRequestModalVisible(true)}
              >
                <Text style={[styles.heroBannerBtnText, { color: '#ffffff' }]}>🙋 Request</Text>
              </TouchableOpacity>
            </View>
          </View>
          <View style={styles.heroBannerRight}>
            <Text style={{ fontSize: 48 }}>🎓</Text>
          </View>
        </LinearGradient>
      ) : (
        <View style={styles.heroSection}>
          <Text style={styles.heroMainTitle}>Saved Items 🔖</Text>
          <Text style={styles.heroSubTitle}>
            Your bookmarked campus listings for quick inspection and handoff.
          </Text>
        </View>
      )}

      {/* ── Search Input with Integrated Filter Button ── */}
      <View style={styles.searchRow}>
        <View style={styles.searchWrap}>
          <Text style={styles.searchMagnifier}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Search textbooks, calculators, gear..."
            placeholderTextColor="#94a3b8"
            value={search}
            onChangeText={setSearch}
          />
        </View>

        <TouchableOpacity
          style={[styles.filterTriggerBtn, isFilterActive && styles.filterTriggerBtnActive]}
          onPress={() => setFilterModalVisible(true)}
        >
          <Text style={styles.filterTriggerIcon}>⚙️</Text>
          {isFilterActive && <View style={styles.filterActiveDot} />}
        </TouchableOpacity>
      </View>

      {/* ── Single Compact 1-Row Horizontally Scrollable Filters ── */}
      <View style={styles.singleRowFiltersWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScrollContent}
        >
          {/* 1. All Campuses scope pill */}
          <TouchableOpacity
            style={[
              styles.filterPillCompact,
              scopeFilter === 'all' && selectedCategory === 'all' && !filterCollegeId && styles.filterPillCompactActive,
            ]}
            onPress={() => {
              setScopeFilter('all');
              setSelectedCategory('all');
              setFilterCollegeId(null);
            }}
          >
            <Text
              style={[
                styles.filterPillText,
                scopeFilter === 'all' && selectedCategory === 'all' && !filterCollegeId && styles.filterPillTextActive,
              ]}
            >
              All Items
            </Text>
          </TouchableOpacity>

          {/* 2. My College scope pill */}
          <TouchableOpacity
            style={[
              styles.filterPillCompact,
              scopeFilter === 'my_college' && styles.filterPillCompactActive,
            ]}
            onPress={() => {
              setScopeFilter(scopeFilter === 'my_college' ? 'all' : 'my_college');
              setFilterCollegeId(null);
            }}
          >
            <Text
              style={[
                styles.filterPillText,
                scopeFilter === 'my_college' && styles.filterPillTextActive,
              ]}
            >
              🎓 In Your College ({profile?.college?.short_name || 'Campus'})
            </Text>
          </TouchableOpacity>

          {/* 3. Category pills */}
          {CATEGORIES.filter((c) => c.value !== 'all').map((cat) => (
            <TouchableOpacity
              key={cat.value}
              style={[
                styles.filterPillCompact,
                selectedCategory === cat.value && styles.filterPillCompactActive,
              ]}
              onPress={() =>
                setSelectedCategory(selectedCategory === cat.value ? 'all' : cat.value)
              }
            >
              <Text
                style={[
                  styles.filterPillText,
                  selectedCategory === cat.value && styles.filterPillTextActive,
                ]}
              >
                {cat.label}
              </Text>
            </TouchableOpacity>
          ))}

          {/* 4. Quick Price filter: Under ₹500 */}
          <TouchableOpacity
            style={[
              styles.filterPillCompact,
              priceFilterIndex === 2 && styles.filterPillCompactActive,
            ]}
            onPress={() => setPriceFilterIndex(priceFilterIndex === 2 ? 0 : 2)}
          >
            <Text
              style={[
                styles.filterPillText,
                priceFilterIndex === 2 && styles.filterPillTextActive,
              ]}
            >
              💰 Under ₹500
            </Text>
          </TouchableOpacity>

          {/* 5. Quick Price filter: Free */}
          <TouchableOpacity
            style={[
              styles.filterPillCompact,
              priceFilterIndex === 1 && styles.filterPillCompactActive,
            ]}
            onPress={() => setPriceFilterIndex(priceFilterIndex === 1 ? 0 : 1)}
          >
            <Text
              style={[
                styles.filterPillText,
                priceFilterIndex === 1 && styles.filterPillTextActive,
              ]}
            >
              ⚡ Free Items
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* ── Product Listings Grid Feed ── */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#1e3a8a" />
        </View>
      ) : (onlySaved ? listings.filter((l) => savedListingIds.includes(l.id)) : listings).length === 0 ? (
        <View style={styles.emptyContainer}>
          <Image
            source={require('../../assets/peercart-logo.png')}
            style={styles.emptyLogo}
            resizeMode="contain"
          />
          <Text style={styles.emptyTitle}>
            {onlySaved ? 'No saved items yet' : 'No listings found with these filters'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {onlySaved
              ? 'Tap the 🔖 bookmark icon on any textbook, notes, or gear to save it here for quick access.'
              : 'Try clearing the price or college filter, or be the first to list an item for your peers!'}
          </Text>
          {!onlySaved && (
            <TouchableOpacity
              style={styles.clearFilterBtn}
              onPress={() => {
                setPriceFilterIndex(0);
                setFilterCollegeId(null);
                setScopeFilter('all');
                setSelectedCategory('all');
              }}
            >
              <Text style={styles.clearFilterText}>Reset Filters</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={onlySaved ? listings.filter((l) => savedListingIds.includes(l.id)) : listings}
          keyExtractor={(item) => item.id}
          numColumns={2}
          contentContainerStyle={styles.listContent}
          columnWrapperStyle={styles.columnGap}
          renderItem={renderListingCard}
          ListHeaderComponent={onlySaved ? undefined : renderWantedHeader}
          ListFooterComponent={onlySaved ? undefined : renderFooterDiscovery}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#1e3a8a"
            />
          }
        />
      )}

      {/* ── Filter Modal ── */}
      <Modal
        visible={filterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.filterModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Refine Listings</Text>
              <TouchableOpacity onPress={() => setFilterModalVisible(false)}>
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Price Filter Options */}
            <Text style={styles.filterSectionTitle}>Filter by Price</Text>
            <View style={styles.priceChipsGrid}>
              {PRICE_FILTERS.map((pf, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[
                    styles.priceChip,
                    priceFilterIndex === idx && styles.priceChipActive,
                  ]}
                  onPress={() => setPriceFilterIndex(idx)}
                >
                  <Text
                    style={[
                      styles.priceChipText,
                      priceFilterIndex === idx && styles.priceChipTextActive,
                    ]}
                  >
                    {pf.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* College Selection Filter */}
            <Text style={styles.filterSectionTitle}>Filter by Specific Campus</Text>
            <TextInput
              style={{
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
              }}
              placeholder="🔍 Search college..."
              placeholderTextColor="#94a3b8"
              value={filterCollegeSearch}
              onChangeText={setFilterCollegeSearch}
            />
            <ScrollView style={styles.collegeListScroll}>
              <TouchableOpacity
                style={[
                  styles.collegeFilterItem,
                  filterCollegeId === null && styles.collegeFilterItemActive,
                ]}
                onPress={() => setFilterCollegeId(null)}
              >
                <Text
                  style={[
                    styles.collegeFilterName,
                    filterCollegeId === null && styles.collegeFilterNameActive,
                  ]}
                >
                  🌐 Any College / All Campuses
                </Text>
              </TouchableOpacity>

              {colleges
                .filter((col) =>
                  filterCollegeSearch.trim().length === 0 ||
                  col.name.toLowerCase().includes(filterCollegeSearch.toLowerCase()) ||
                  (col.short_name && col.short_name.toLowerCase().includes(filterCollegeSearch.toLowerCase())) ||
                  (col.city && col.city.toLowerCase().includes(filterCollegeSearch.toLowerCase()))
                )
                .map((col) => (
                <TouchableOpacity
                  key={col.id}
                  style={[
                    styles.collegeFilterItem,
                    filterCollegeId === col.id && styles.collegeFilterItemActive,
                  ]}
                  onPress={() => setFilterCollegeId(col.id)}
                >
                  <Text
                    style={[
                      styles.collegeFilterName,
                      filterCollegeId === col.id && styles.collegeFilterNameActive,
                    ]}
                  >
                    🏫 {col.name} ({col.city})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.applyFilterBtn}
              onPress={() => setFilterModalVisible(false)}
            >
              <Text style={styles.applyFilterBtnText}>Apply Filters</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Request an Item Modal ── */}
      <Modal
        visible={requestModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setRequestModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBg}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.filterModalCard}>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>🙋 Request a Product</Text>
                <TouchableOpacity onPress={() => setRequestModalVisible(false)}>
                  <Text style={styles.modalCloseText}>✕</Text>
                </TouchableOpacity>
              </View>
              <Text style={{ fontFamily: theme.fonts.body, fontSize: 12, color: '#64748b', marginBottom: 12 }}>
                Notify students in your campus & nearby colleges if someone has what you need!
              </Text>

              <Text style={styles.filterSectionTitle}>What do you need? *</Text>
              <TextInput
                style={styles.reqInput}
                placeholder="e.g. Casio FX-991EX Calculator, Drafter, OS Notes"
                placeholderTextColor="#94a3b8"
                value={reqTitle}
                onChangeText={setReqTitle}
              />

              <Text style={styles.filterSectionTitle}>Category</Text>
              <TouchableOpacity
                style={{
                  borderWidth: 1,
                  borderColor: '#e2e8f0',
                  borderRadius: 12,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  backgroundColor: '#f8fafc',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 8,
                }}
                onPress={() => setReqCategoryDropdownOpen(!reqCategoryDropdownOpen)}
              >
                <Text style={{ fontFamily: theme.fonts.bodyMedium, fontSize: 14, color: '#0f172a' }}>
                  {[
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
                  ].find((c) => c.value === reqCategory)?.label || 'Select Category'}
                </Text>
                <Text style={{ color: '#64748b', fontSize: 12 }}>
                  {reqCategoryDropdownOpen ? '▲' : '▼'}
                </Text>
              </TouchableOpacity>
              {reqCategoryDropdownOpen && (
                <View style={{ borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, backgroundColor: '#fff', marginBottom: 10, maxHeight: 180 }}>
                  <ScrollView nestedScrollEnabled>
                    {[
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
                    ].map((cat) => (
                      <TouchableOpacity
                        key={cat.value}
                        style={{
                          paddingVertical: 10,
                          paddingHorizontal: 14,
                          backgroundColor: reqCategory === cat.value ? '#eff6ff' : 'transparent',
                          borderBottomWidth: 1,
                          borderBottomColor: '#f1f5f9',
                        }}
                        onPress={() => {
                          setReqCategory(cat.value as ListingCategory);
                          setReqCategoryDropdownOpen(false);
                        }}
                      >
                        <Text style={{ fontFamily: reqCategory === cat.value ? theme.fonts.bodyBold : theme.fonts.body, fontSize: 13, color: reqCategory === cat.value ? '#1e3a8a' : '#334155' }}>
                          {cat.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              <Text style={styles.filterSectionTitle}>Urgency</Text>
              <View style={styles.priceChipsGrid}>
                {[
                  { label: '🔥 Urgent Need', value: 'urgent' as const },
                  { label: '🙋 Want', value: 'normal' as const },
                  { label: '🕒 Flexible', value: 'flexible' as const },
                ].map((urg) => (
                  <TouchableOpacity
                    key={urg.value}
                    style={[
                      styles.priceChip,
                      reqUrgency === urg.value && (urg.value === 'urgent' ? { backgroundColor: '#dc2626', borderColor: '#dc2626' } : styles.priceChipActive),
                    ]}
                    onPress={() => setReqUrgency(urg.value)}
                  >
                    <Text style={[styles.priceChipText, reqUrgency === urg.value && styles.priceChipTextActive]}>
                      {urg.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.filterSectionTitle}>Max Budget (₹) — Optional</Text>
              <TextInput
                style={[styles.reqInput, { marginBottom: 12 }]}
                placeholder="e.g. 500"
                placeholderTextColor="#94a3b8"
                keyboardType="numeric"
                value={reqBudget}
                onChangeText={setReqBudget}
              />

              <Text style={styles.filterSectionTitle}>Description — Optional</Text>
              <TextInput
                style={[styles.reqInput, { marginBottom: 18, height: 70, textAlignVertical: 'top' }]}
                placeholder="e.g. Need 3rd sem OS notes or Casio FX-991EX in good condition"
                placeholderTextColor="#94a3b8"
                multiline
                value={reqDescription}
                onChangeText={setReqDescription}
              />

              <TouchableOpacity
                style={[styles.applyFilterBtn, submittingReq && { opacity: 0.6 }]}
                onPress={handleCreateRequest}
                disabled={submittingReq}
              >
                <Text style={styles.applyFilterBtnText}>
                  {submittingReq ? 'Posting Request...' : 'Notify Campus Peers 🔔'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Request Detail Modal */}
      <Modal
        visible={!!activeRequestDetail}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveRequestDetail(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: '#ffffff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ fontSize: 17, fontFamily: theme.fonts.heading, color: '#0f172a' }}>Requested Item Details 🙋</Text>
              <TouchableOpacity onPress={() => setActiveRequestDetail(null)}>
                <Text style={{ fontSize: 20, color: '#64748b' }}>✕</Text>
              </TouchableOpacity>
            </View>
            {activeRequestDetail && (
              <>
                <Text style={{ fontSize: 18, fontFamily: theme.fonts.heading, color: '#0f172a', marginBottom: 4 }}>
                  {activeRequestDetail.title}
                </Text>
                <Text style={{ fontSize: 13, fontFamily: theme.fonts.bodyBold, color: '#1e3a8a', marginBottom: 12 }}>
                  Budget: {activeRequestDetail.max_budget ? `Up to ₹${activeRequestDetail.max_budget}` : 'Flexible'} • {activeRequestDetail.category.toUpperCase()}
                </Text>
                <View style={{ backgroundColor: '#f8fafc', padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 16 }}>
                  <Text style={{ fontSize: 11, fontFamily: theme.fonts.bodyBold, color: '#64748b' }}>Requested By</Text>
                  <Text style={{ fontSize: 14, fontFamily: theme.fonts.bodyMedium, color: '#0f172a', marginBottom: 8 }}>
                    {activeRequestDetail.requester?.full_name || 'Campus Student'}
                  </Text>
                  <Text style={{ fontSize: 11, fontFamily: theme.fonts.bodyBold, color: '#64748b' }}>College / Campus</Text>
                  <Text style={{ fontSize: 14, fontFamily: theme.fonts.bodyMedium, color: '#0f172a', marginBottom: activeRequestDetail.description ? 8 : 0 }}>
                    {activeRequestDetail.college?.name || activeRequestDetail.requester?.college?.name || 'Campus'}
                  </Text>
                  {!!activeRequestDetail.description && (
                    <>
                      <Text style={{ fontSize: 11, fontFamily: theme.fonts.bodyBold, color: '#64748b' }}>Description</Text>
                      <Text style={{ fontSize: 14, fontFamily: theme.fonts.body, color: '#0f172a' }}>
                        {activeRequestDetail.description}
                      </Text>
                    </>
                  )}
                </View>
                {activeRequestDetail.user_id !== user?.id && (
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    <TouchableOpacity
                      style={[styles.applyFilterBtn, { flex: 1 }]}
                      onPress={() => {
                        const req = activeRequestDetail;
                        setActiveRequestDetail(null);
                        onRespondToRequest && onRespondToRequest(req);
                      }}
                    >
                      <Text style={styles.applyFilterBtnText}>I Have This 💬</Text>
                    </TouchableOpacity>
                    {activeRequestDetail.requester?.allow_whatsapp && activeRequestDetail.requester?.phone && (
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => {
                          const digits = activeRequestDetail.requester!.phone!.replace(/\D/g, '');
                          const phone = digits.length === 10 ? `91${digits}` : digits;
                          const msg = `Hi! I saw your request for "${activeRequestDetail.title}" on PeerCart. I have this item — do you still need it?`;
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
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },

  // Top Navbar (shifted upward)
  navBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 54 : 38,
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  navBrand: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  navLogo: { width: 46, height: 46, marginRight: 10, borderRadius: 12 },
  navTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 22,
    color: '#0f172a',
    letterSpacing: -0.5,
  },
  navSubtitle: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#64748b',
    maxWidth: 160,
  },
  topRightActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chatIconBtnBorderless: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    position: 'relative',
  },
  chatIconImg: {
    width: 26,
    height: 26,
    tintColor: '#0f172a',
  },
  chatRedDot: {
    position: 'absolute',
    top: 2,
    right: 1,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#ef4444',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  profileAvatarButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#0f172a',
    overflow: 'hidden',
  },
  topProfileImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  profileAvatarIcon: { fontSize: 18 },

  // Hero Promo Banner (Blue-Black & White)
  heroBannerCard: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 12,
    backgroundColor: '#0f172a',
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#0f172a',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  heroBannerLeft: { flex: 1, paddingRight: 10 },
  heroBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  heroBadgeText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 9,
    color: '#93c5fd',
    letterSpacing: 0.6,
  },
  heroBannerTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 17,
    color: '#ffffff',
    lineHeight: 22,
  },
  heroBannerSub: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#cbd5e1',
    marginTop: 3,
    marginBottom: 10,
  },
  heroBannerBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
  },
  heroBannerBtnText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 12,
    color: '#0f172a',
  },
  heroBannerRight: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Circular Category Icons Row
  circleCatsRow: {
    paddingHorizontal: 16,
    gap: 14,
    alignItems: 'center',
  },
  circleCatItem: {
    alignItems: 'center',
    width: 58,
  },
  circleCatBubble: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 4,
  },
  circleCatBubbleActive: {
    borderColor: '#0f172a',
    borderWidth: 2,
  },
  circleCatLabel: {
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 11,
    color: '#475569',
  },
  circleCatLabelActive: {
    fontFamily: theme.fonts.bodyBold,
    color: '#0f172a',
  },

  // Hero
  heroSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  heroMainTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 21,
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  heroSubTitle: {
    fontFamily: theme.fonts.body,
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },

  // Search Row
  searchRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginVertical: 10,
    alignItems: 'center',
    gap: 10,
  },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 12,
  },
  searchMagnifier: { fontSize: 14, marginRight: 8 },
  searchInput: {
    flex: 1,
    fontFamily: theme.fonts.body,
    fontSize: 13,
    color: '#0f172a',
    paddingVertical: 10,
  },
  filterTriggerBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterTriggerBtnActive: {
    backgroundColor: '#eff6ff',
    borderColor: '#3b82f6',
  },
  filterTriggerIcon: { fontSize: 18 },
  filterActiveDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#3b82f6',
  },

  // Single Row Compact Filters
  singleRowFiltersWrap: {
    marginBottom: 12,
  },
  filterScrollContent: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  filterPillCompact: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filterPillCompactActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  filterPillText: {
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 12,
    color: '#475569',
  },
  filterPillTextActive: {
    fontFamily: theme.fonts.bodyBold,
    color: '#ffffff',
  },

  // Grid Feed
  listContent: {
    paddingHorizontal: 14,
    paddingBottom: 40,
  },
  columnGap: {
    justifyContent: 'space-between',
  },
  card: {
    width: '48.5%',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    marginBottom: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  imageSquare: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: '#f8fafc',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  cardImage: { width: '100%', height: '100%' },
  placeholderBox: { alignItems: 'center', justifyContent: 'center' },
  placeholderEmoji: { fontSize: 36 },

  // Bookmark
  bookmarkBtn: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  bookmarkBtnActive: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#3b82f6',
  },
  bookmarkIcon: { fontSize: 15 },

  // Campus Tag
  campusTag: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    maxWidth: 90,
  },
  campusTagMy: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  campusTagOther: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  campusTagText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 9,
  },
  campusTagTextMy: { color: '#059669' },
  campusTagTextOther: { color: '#475569' },

  // Card Info
  cardInfo: { padding: 10 },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  priceText: {
    fontFamily: theme.fonts.heading,
    fontSize: 14,
    color: '#ffffff',
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden',
    letterSpacing: -0.3,
  },
  meetPill: {
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 10,
    color: '#059669',
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    maxWidth: 80,
  },
  itemTitle: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 13,
    color: '#1e293b',
    lineHeight: 18,
    marginBottom: 8,
  },

  // Seller Block
  sellerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  sellerMiniAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
    overflow: 'hidden',
  },
  sellerMiniImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  sellerMiniInitial: { fontSize: 10, fontWeight: 'bold', color: '#1e3a8a' },
  sellerInfoCol: { flex: 1 },
  sellerNameBadgeRow: { flexDirection: 'row', alignItems: 'center' },
  sellerName: {
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 11,
    color: '#334155',
    flex: 1,
  },
  verifiedTick: {
    color: '#10b981',
    fontSize: 10,
    fontWeight: 'bold',
    marginLeft: 2,
  },
  collegeNameSub: {
    fontFamily: theme.fonts.body,
    fontSize: 10,
    color: '#94a3b8',
  },

  // Bottom Discovery Section
  footerSection: {
    marginTop: 20,
    marginBottom: 20,
    gap: 14,
  },
  trustBanner: {
    backgroundColor: '#000000',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  trustBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  trustBannerIcon: { fontSize: 24, marginRight: 10 },
  trustBannerTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 15,
    color: '#0f172a',
  },
  trustBannerSub: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  trustPointsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  trustPoint: {
    width: '31%',
    alignItems: 'center',
  },
  trustPointIcon: { fontSize: 20, marginBottom: 4 },
  trustPointTitle: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 11,
    color: '#0f172a',
    textAlign: 'center',
  },
  trustPointDesc: {
    fontFamily: theme.fonts.body,
    fontSize: 9,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 2,
  },
  ctaCard: {
    backgroundColor: '#eff6ff',
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  ctaTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 14,
    color: '#1e3a8a',
  },
  ctaSub: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#3b82f6',
    marginTop: 2,
    paddingRight: 8,
  },
  ctaBtn: {
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  ctaBtnText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 12,
    color: '#ffffff',
  },

  // Empty
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 40 },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 36,
    paddingVertical: 40,
  },
  emptyLogo: { width: 68, height: 68, opacity: 0.6, marginBottom: 14 },
  emptyTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 17,
    color: '#0f172a',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: theme.fonts.body,
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  clearFilterBtn: {
    marginTop: 16,
    backgroundColor: '#0f172a',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  clearFilterText: {
    fontFamily: theme.fonts.bodyBold,
    color: '#ffffff',
    fontSize: 13,
  },

  // Modal
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  filterModalCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 18,
    color: '#0f172a',
  },
  modalCloseText: { fontSize: 18, color: '#64748b', fontWeight: 'bold' },
  filterSectionTitle: {
    fontFamily: theme.fonts.headingMedium,
    fontSize: 14,
    color: '#334155',
    marginTop: 12,
    marginBottom: 8,
  },
  priceChipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  priceChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  priceChipActive: {
    backgroundColor: '#eff6ff',
    borderColor: '#1e3a8a',
  },
  priceChipText: {
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 12,
    color: '#475569',
  },
  priceChipTextActive: {
    color: '#1e3a8a',
    fontFamily: theme.fonts.bodyBold,
  },
  collegeListScroll: { maxHeight: 180, marginBottom: 16 },
  collegeFilterItem: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  collegeFilterItemActive: { backgroundColor: '#eff6ff' },
  collegeFilterName: {
    fontFamily: theme.fonts.body,
    fontSize: 13,
    color: '#334155',
  },
  collegeFilterNameActive: {
    color: '#1e3a8a',
    fontFamily: theme.fonts.bodyBold,
  },
  applyFilterBtn: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  applyFilterBtnText: {
    fontFamily: theme.fonts.bodyBold,
    color: '#ffffff',
    fontSize: 15,
  },
  wantedSection: {
    marginBottom: 4,
  },
  reqInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: theme.fonts.body,
    fontSize: 14,
    color: '#0f172a',
  },
});
