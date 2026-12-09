import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Linking,
  ScrollView,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Share,
} from 'react-native';
import { Listing } from '../types/database';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { theme } from '../theme';

interface ProductDetailProps {
  listing: Listing;
  onBack: () => void;
  onStartChat: (listing: Listing) => void;
  onSelectRelated?: (listing: Listing) => void;
  onOpenSellerProfile?: (sellerId: string) => void;
  isSaved?: boolean;
  onToggleSave?: (listingId: string) => void;
}

export const ProductDetailScreen: React.FC<ProductDetailProps> = ({
  listing,
  onBack,
  onStartChat,
  onSelectRelated,
  onOpenSellerProfile,
  isSaved = false,
  onToggleSave,
}) => {
  const { user } = useAuth();
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [chatLoading, setChatLoading] = useState(false);
  const [collegeProducts, setCollegeProducts] = useState<Listing[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(true);
  const [loadingMoreRelated, setLoadingMoreRelated] = useState(false);
  const [hasMoreRelated, setHasMoreRelated] = useState(true);
  const [relatedPage, setRelatedPage] = useState(0);
  const [descExpanded, setDescExpanded] = useState(false);
  const [sellerWhatsappPhone, setSellerWhatsappPhone] = useState<string | null>(null);

  useEffect(() => {
    if (!listing.seller_id) return;
    supabase
      .from('profiles')
      .select('allow_whatsapp, phone')
      .eq('id', listing.seller_id)
      .single()
      .then(({ data }) => {
        if (data?.allow_whatsapp && data?.phone) {
          setSellerWhatsappPhone(data.phone);
        } else {
          setSellerWhatsappPhone(null);
        }
      });
  }, [listing.seller_id]);

  const images = listing.images && listing.images.length > 0 ? listing.images : [];
  const isFree = Number(listing.price) === 0;
  const isMyListing = listing.seller_id === user?.id;

  const RELATED_PAGE_SIZE = 10;

  // Fetch more products from the same college (paginated)
  const fetchMoreFromCollege = async (pageToLoad = 0, append = false) => {
    if (!listing.college_id) {
      setLoadingRelated(false);
      return;
    }
    try {
      const from = pageToLoad * RELATED_PAGE_SIZE;
      const to = from + RELATED_PAGE_SIZE - 1;
      const { data, error } = await supabase
        .from('listings')
        .select('*, seller:profiles(full_name, avatar_url, is_verified), college:colleges(name, short_name)')
        .eq('college_id', listing.college_id)
        .eq('status', 'available')
        .neq('id', listing.id)
        .order('created_at', { ascending: false })
        .range(from, to);

      if (!error && data) {
        const fetched = data as Listing[];
        setHasMoreRelated(fetched.length === RELATED_PAGE_SIZE);
        setRelatedPage(pageToLoad);
        setCollegeProducts((prev) => (append ? [...prev, ...fetched] : fetched));
      }
    } catch (e) {
      console.warn('Error fetching related college listings:', e);
    } finally {
      setLoadingRelated(false);
      setLoadingMoreRelated(false);
    }
  };

  useEffect(() => {
    setLoadingRelated(true);
    setHasMoreRelated(true);
    setRelatedPage(0);
    fetchMoreFromCollege(0, false);
  }, [listing.id, listing.college_id]);

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Check out "${listing.title}" on PeerCart for ₹${listing.price}!`,
      });
    } catch (e) {
      console.warn(e);
    }
  };

  const handleChatPress = async () => {
    setChatLoading(true);
    try {
      await onStartChat(listing);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={onBack}>
          <Text style={styles.headerBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {listing.category.toUpperCase()}
        </Text>
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.headerBtn} onPress={handleShare}>
            <Text style={styles.headerBtnIcon}>↗</Text>
          </TouchableOpacity>
          {onToggleSave && (
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={() => onToggleSave(listing.id)}
            >
              <Text style={styles.headerBtnIcon}>{isSaved ? '🔖' : '🏷️'}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* 1:1 Aspect Ratio Carousel Image View */}
        <View style={styles.imageGallery}>
          {images.length > 0 ? (
            <Image
              source={{ uri: images[activeImageIndex] }}
              style={styles.mainImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.imageFallback}>
              <Text style={styles.fallbackEmoji}>
                {listing.category === 'notes' ? '📝' : listing.category === 'books' ? '📚' : '📦'}
              </Text>
              <Text style={styles.fallbackText}>No photo uploaded by seller</Text>
            </View>
          )}

          {/* Price Badge Overlay */}
          <View style={[styles.priceTag, isFree ? styles.freePriceTag : styles.regPriceTag]}>
            <Text style={styles.priceTagText}>{isFree ? 'FREE' : `₹${listing.price}`}</Text>
          </View>

          {/* Dots Indicator */}
          {images.length > 1 && (
            <View style={styles.dotsRow}>
              {images.map((_, i) => (
                <TouchableOpacity
                  key={i}
                  style={[styles.dot, i === activeImageIndex && styles.dotActive]}
                  onPress={() => setActiveImageIndex(i)}
                />
              ))}
            </View>
          )}
        </View>

        {/* Thumbnail Selector */}
        {images.length > 1 && (
          <View style={styles.thumbRow}>
            {images.map((img, idx) => (
              <TouchableOpacity
                key={idx}
                onPress={() => setActiveImageIndex(idx)}
                style={[styles.thumbWrap, idx === activeImageIndex && styles.thumbWrapActive]}
              >
                <Image source={{ uri: img }} style={styles.thumbImg} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Product Details Section */}
        <View style={styles.detailsCard}>
          <Text style={styles.productTitle}>{listing.title}</Text>
          <Text style={{ fontSize: 12, fontFamily: theme.fonts.body, color: '#64748b', marginBottom: 8 }}>
            📅 Listed on {new Date(listing.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
          </Text>

          <View style={styles.metaRow}>
            <View style={styles.metaBadge}>
              <Text style={styles.metaBadgeText}>
                🏫 {listing.college?.short_name || listing.college?.name || 'Campus Student'}
              </Text>
            </View>
            <View style={[styles.metaBadge, styles.categoryBadge]}>
              <Text style={styles.categoryBadgeText}>
                {listing.category.replace('_', ' ')}
              </Text>
            </View>
          </View>

          {/* Campus Meetup Spot Card */}
          <View style={styles.meetupCard}>
            <Text style={styles.meetupLabel}>🤝 Campus Meetup Location</Text>
            <Text style={styles.meetupText}>
              {listing.meetup_location || 'Campus Common Area (coordinate in chat)'}
            </Text>
            <Text style={styles.meetupHint}>
              Shield Protected: In-person handoff & offline payment.
            </Text>
          </View>

          {/* Description */}
          <View style={styles.descSection}>
            <Text style={styles.descHeading}>Product Description</Text>
            <Text
              style={styles.descBody}
              numberOfLines={descExpanded ? undefined : 4}
            >
              {listing.description || 'The student seller did not provide extra details for this item.'}
            </Text>
            {listing.description && listing.description.length > 140 && (
              <TouchableOpacity
                onPress={() => setDescExpanded(!descExpanded)}
                style={{ marginTop: 6, alignSelf: 'flex-start' }}
              >
                <Text style={{ color: '#1e3a8a', fontFamily: theme.fonts.bodyBold, fontSize: 13 }}>
                  {descExpanded ? 'See less ▲' : 'See more ▼'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Verified Seller Card (Tappable to open Read-Only Public Profile) */}
          <TouchableOpacity
            style={styles.sellerCard}
            activeOpacity={0.8}
            onPress={() => onOpenSellerProfile && onOpenSellerProfile(listing.seller_id)}
          >
            <View style={styles.sellerAvatar}>
              {listing.seller?.avatar_url && listing.seller.avatar_url.startsWith('http') ? (
                <Image source={{ uri: listing.seller.avatar_url }} style={styles.sellerAvatarImg} />
              ) : (
                <Text style={styles.sellerInitial}>
                  {listing.seller?.full_name ? listing.seller.full_name.charAt(0).toUpperCase() : '👤'}
                </Text>
              )}
            </View>
            <View style={styles.sellerInfo}>
              <View style={styles.sellerNameRow}>
                <Text style={styles.sellerName}>{listing.seller?.full_name || 'Student Peer'}</Text>
                {listing.seller?.is_verified && (
                  <View style={styles.verifiedTag}>
                    <Text style={styles.verifiedTagText}>✓ Verified</Text>
                  </View>
                )}
              </View>
              <Text style={styles.sellerSub}>
                {listing.college?.name || 'Campus Peer'} • Tap to view profile & items ›
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* "More Products From Your College" Section */}
        <View style={styles.moreFromCollegeSection}>
          <View style={styles.moreFromCollegeHeader}>
            <Text style={styles.moreFromCollegeTitle}>
              More products from {listing.college?.short_name || 'your college'}
            </Text>
            <Text style={styles.moreFromCollegeCount}>
              {collegeProducts.length} items
            </Text>
          </View>

          {loadingRelated ? (
            <ActivityIndicator color="#1e3a8a" style={{ marginVertical: 14 }} />
          ) : collegeProducts.length === 0 ? (
            <View style={styles.noMoreBox}>
              <Text style={styles.noMoreText}>
                No other items listed from {listing.college?.short_name || 'this campus'} yet.
              </Text>
            </View>
          ) : (
            <View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 16 }}>
                {collegeProducts.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.relatedCard, { width: '48.5%', marginRight: 0, marginBottom: 12 }]}
                    activeOpacity={0.85}
                    onPress={() => onSelectRelated && onSelectRelated(item)}
                  >
                    <View style={[styles.relatedSquare, { width: '100%', height: undefined, aspectRatio: 1 }]}>
                      {item.images && item.images.length > 0 ? (
                        <Image source={{ uri: item.images[0] }} style={styles.relatedImg} />
                      ) : (
                        <Text style={{ fontSize: 28 }}>
                          {item.category === 'notes' ? '📝' : '📦'}
                        </Text>
                      )}
                      <View style={styles.relatedPriceTag}>
                        <Text style={styles.relatedPriceText}>
                          {Number(item.price) === 0 ? 'FREE' : `₹${item.price}`}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.relatedTitle} numberOfLines={1}>{item.title}</Text>
                    <Text style={styles.relatedSeller} numberOfLines={1}>
                      By {item.seller?.full_name || 'Student'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {loadingMoreRelated && (
                <ActivityIndicator color="#1e3a8a" style={{ marginVertical: 12 }} />
              )}
              {hasMoreRelated && !loadingMoreRelated && (
                <TouchableOpacity
                  onPress={() => {
                    setLoadingMoreRelated(true);
                    fetchMoreFromCollege(relatedPage + 1, true);
                  }}
                  style={{
                    marginHorizontal: 16,
                    marginTop: 4,
                    paddingVertical: 10,
                    borderRadius: 10,
                    backgroundColor: '#f1f5f9',
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ fontFamily: theme.fonts.bodyBold, fontSize: 12, color: '#1e3a8a' }}>
                    Load more from {listing.college?.short_name || 'college'} ↓
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Floating Bottom Bar with Call To Action */}
      <View style={styles.bottomCtaBar}>
        <View style={styles.priceContainer}>
          <Text style={styles.priceSmallLabel}>Price</Text>
          <Text style={styles.priceBottomVal}>{isFree ? 'FREE' : `₹${listing.price}`}</Text>
        </View>

        {isMyListing ? (
          <View style={styles.myListingBanner}>
            <Text style={styles.myListingText}>This is your listing</Text>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <TouchableOpacity
              style={[
                styles.chatCtaButton,
                { backgroundColor: '#1e3a8a', paddingVertical: 11, paddingHorizontal: 20, borderRadius: 12 },
                chatLoading && styles.chatCtaDisabled,
              ]}
              activeOpacity={0.85}
              onPress={handleChatPress}
              disabled={chatLoading}
            >
              {chatLoading ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={[styles.chatCtaText, { fontSize: 14 }]}>💬 Chat</Text>
              )}
            </TouchableOpacity>
            {sellerWhatsappPhone && (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  const digits = sellerWhatsappPhone.replace(/\D/g, '');
                  const phone = digits.length === 10 ? `91${digits}` : digits;
                  const priceLabel = isFree ? 'FREE' : `₹${Number(listing.price).toLocaleString('en-IN')}`;
                  const msg = `Hi! I am interested in your product "${listing.title}" (${priceLabel}) listed on PeerCart. Is it still available?\n\nView on PeerCart: peercart://listing/${listing.id}`;
                  Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`).catch(() => {});
                }}
                style={{
                  backgroundColor: '#25D366',
                  borderRadius: 12,
                  width: 46,
                  height: 44,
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
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 58,
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtnText: { fontSize: 20, color: '#0f172a', fontWeight: 'bold' },
  headerBtnIcon: { fontSize: 18, color: '#0f172a' },
  headerTitle: {
    fontFamily: theme.fonts.headingMedium,
    fontSize: 14,
    color: '#64748b',
    letterSpacing: 1,
  },
  headerRight: { flexDirection: 'row', gap: 8 },
  scrollContent: { paddingBottom: 100 },
  imageGallery: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: '#cbd5e1',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mainImage: { width: '100%', height: '100%' },
  imageFallback: { alignItems: 'center', padding: 20 },
  fallbackEmoji: { fontSize: 60, marginBottom: 8 },
  fallbackText: {
    fontFamily: theme.fonts.body,
    color: '#64748b',
    fontSize: 13,
  },
  priceTag: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  regPriceTag: { backgroundColor: '#1e3a8a' },
  freePriceTag: { backgroundColor: '#10b981' },
  priceTagText: {
    fontFamily: theme.fonts.heading,
    fontSize: 18,
    color: '#ffffff',
  },
  dotsRow: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    flexDirection: 'row',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
  dotActive: {
    backgroundColor: '#ffffff',
    width: 18,
  },
  thumbRow: {
    flexDirection: 'row',
    padding: 12,
    gap: 10,
    backgroundColor: '#ffffff',
  },
  thumbWrap: {
    width: 60,
    height: 60,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  thumbWrapActive: { borderColor: '#1e3a8a' },
  thumbImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  detailsCard: {
    backgroundColor: '#ffffff',
    marginTop: 8,
    padding: 20,
    borderRadius: 20,
    marginHorizontal: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  productTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 22,
    color: theme.colors.textPrimary,
    lineHeight: 28,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 12 },
  metaBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  metaBadgeText: {
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 12,
    color: '#475569',
  },
  categoryBadge: { backgroundColor: '#eff6ff' },
  categoryBadgeText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 12,
    color: '#1e40af',
    textTransform: 'capitalize',
  },
  meetupCard: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 14,
    padding: 14,
    marginVertical: 12,
  },
  meetupLabel: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 13,
    color: '#065f46',
  },
  meetupText: {
    fontFamily: theme.fonts.headingMedium,
    fontSize: 15,
    color: '#047857',
    marginTop: 4,
  },
  meetupHint: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#059669',
    marginTop: 4,
  },
  descSection: { marginVertical: 12 },
  descHeading: {
    fontFamily: theme.fonts.headingMedium,
    fontSize: 15,
    color: theme.colors.textPrimary,
    marginBottom: 6,
  },
  descBody: {
    fontFamily: theme.fonts.body,
    fontSize: 14,
    color: theme.colors.textSecondary,
    lineHeight: 22,
  },
  sellerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 14,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sellerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#dbeafe',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    overflow: 'hidden',
  },
  sellerAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 24,
    resizeMode: 'cover',
  },
  sellerInitial: {
    fontFamily: theme.fonts.heading,
    fontSize: 22,
  },
  sellerInfo: { flex: 1 },
  sellerNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sellerName: {
    fontFamily: theme.fonts.headingMedium,
    fontSize: 15,
    color: theme.colors.textPrimary,
  },
  verifiedTag: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  verifiedTagText: {
    fontSize: 10,
    color: '#15803d',
    fontWeight: 'bold',
  },
  sellerSub: {
    fontFamily: theme.fonts.body,
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  moreFromCollegeSection: {
    marginTop: 18,
    paddingHorizontal: 16,
  },
  moreFromCollegeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  moreFromCollegeTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 16,
    color: '#0f172a',
  },
  moreFromCollegeCount: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 12,
    color: '#1e3a8a',
  },
  noMoreBox: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  noMoreText: {
    fontFamily: theme.fonts.body,
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
  },
  relatedScrollContent: { gap: 12 },
  relatedCard: {
    width: 140,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  relatedSquare: {
    width: '100%',
    height: 110,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  relatedImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  relatedPriceTag: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    backgroundColor: '#1e3a8a',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  relatedPriceText: {
    color: '#ffffff',
    fontSize: 10,
    fontFamily: theme.fonts.bodyBold,
  },
  relatedTitle: {
    fontFamily: theme.fonts.headingMedium,
    fontSize: 12,
    color: '#0f172a',
    marginTop: 6,
  },
  relatedSeller: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  bottomCtaBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 80,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 10,
  },
  priceContainer: { justifyContent: 'center' },
  priceSmallLabel: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#64748b',
  },
  priceBottomVal: {
    fontFamily: theme.fonts.heading,
    fontSize: 22,
    color: '#1e3a8a',
  },
  myListingBanner: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
  },
  myListingText: {
    fontFamily: theme.fonts.bodyBold,
    color: '#64748b',
    fontSize: 14,
  },
  chatCtaButton: {
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 14,
    shadowColor: '#1e3a8a',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  chatCtaDisabled: { opacity: 0.7 },
  chatCtaText: {
    fontFamily: theme.fonts.bodyBold,
    color: '#ffffff',
    fontSize: 14,
  },
});
