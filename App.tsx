import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ActivityIndicator, Text, Image, Modal, TouchableOpacity, BackHandler } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Updates from 'expo-updates';
import { useFonts, Lexend_700Bold, Lexend_600SemiBold } from '@expo-google-fonts/lexend';
import { Manrope_400Regular, Manrope_500Medium, Manrope_700Bold } from '@expo-google-fonts/manrope';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { ToastProvider, useToast } from './src/context/ToastContext';
import { AuthScreen } from './src/screens/AuthScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { CategoriesScreen } from './src/screens/CategoriesScreen';
import { CategoryProductsScreen } from './src/screens/CategoryProductsScreen';
import { ProductDetailScreen } from './src/screens/ProductDetailScreen';
import { ChatScreen } from './src/screens/ChatScreen';
import { CreateListingScreen } from './src/screens/CreateListingScreen';
import { ProfileSetupScreen } from './src/screens/ProfileSetupScreen';
import { ProfileDetailsScreen } from './src/screens/ProfileDetailsScreen';
import { PublicProfileScreen } from './src/screens/PublicProfileScreen';
import { WantedRequestsScreen } from './src/screens/WantedRequestsScreen';
import { AllListingsScreen } from './src/screens/AllListingsScreen';
import { ConversationsListScreen } from './src/screens/ConversationsListScreen';
import { BottomNavBar, TabType } from './src/components/BottomNavBar';
import { Listing, ListingCategory, ProductRequest } from './src/types/database';
import { supabase } from './src/lib/supabase';
import { theme } from './src/theme';

type Screen = 'tabs' | 'product_detail' | 'chat' | 'create' | 'profile_setup' | 'chats_inbox' | 'category_products' | 'public_profile' | 'wanted_requests' | 'all_listings';

function MainApp() {
  const { session, user, profile, loading } = useAuth();
  const { showToast } = useToast();
  const [currentTab, setCurrentTab] = useState<TabType>('explore');
  const [currentScreen, setCurrentScreen] = useState<Screen>('tabs');
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Listing | null>(null);
  const [savedListingIds, setSavedListingIds] = useState<string[]>([]);
  const [filterCategory, setFilterCategory] = useState<ListingCategory | 'all'>('all');
  const [selectedCategoryForPage, setSelectedCategoryForPage] = useState<ListingCategory>('books');
  const [selectedSellerId, setSelectedSellerId] = useState<string | null>(null);
  const [hasUnreadMessages, setHasUnreadMessages] = useState<boolean>(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updatingApp, setUpdatingApp] = useState(false);

  useEffect(() => {
    const onBackPress = () => {
      if (currentScreen !== 'tabs') {
        if (currentScreen === 'chat') {
          setActiveConversationId(null);
        }
        setCurrentScreen('tabs');
        return true;
      }
      if (currentTab !== 'explore') {
        setCurrentTab('explore');
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [currentScreen, currentTab]);

  useEffect(() => {
    if (__DEV__) return;
    Updates.checkForUpdateAsync()
      .then((res) => {
        if (res.isAvailable) {
          setUpdateAvailable(true);
        }
      })
      .catch(() => {});
  }, []);

  const handleApplyUpdate = async () => {
    setUpdatingApp(true);
    try {
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    } catch {
      setUpdatingApp(false);
      setUpdateAvailable(false);
    }
  };

  // Real-time unread messages & campus product request listener
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel('global_unread_messages')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
        },
        (payload) => {
          const newMsg = payload.new as any;
          if (newMsg && newMsg.sender_id !== user.id) {
            setHasUnreadMessages(true);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'product_requests',
        },
        (payload) => {
          const newReq = payload.new as any;
          if (newReq && newReq.user_id !== user.id) {
            showToast(`🔔 Campus Request: Someone needs "${newReq.title}"!`, 'info');
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  // Profile setup guard for new students
  useEffect(() => {
    if (!loading && session && profile !== null) {
      const needsSetup = !profile.college_id;
      if (needsSetup && currentScreen === 'tabs') {
        setCurrentScreen('profile_setup');
      }
    }
  }, [loading, session, profile]);

  // Load saved listings from Supabase on login
  useEffect(() => {
    if (!user) {
      setSavedListingIds([]);
      return;
    }
    supabase
      .from('saved_listings')
      .select('listing_id')
      .eq('user_id', user.id)
      .then(({ data }) => {
        if (data) {
          setSavedListingIds(data.map((r) => r.listing_id));
        }
      });
  }, [user]);

  const toggleSaveListing = async (id: string) => {
    const isCurrentlySaved = savedListingIds.includes(id);
    setSavedListingIds((prev) =>
      isCurrentlySaved ? prev.filter((item) => item !== id) : [...prev, id]
    );
    showToast(
      isCurrentlySaved ? 'Removed from saved' : 'Saved to watchlist! 🔖',
      'info'
    );
    if (!user) return;
    if (isCurrentlySaved) {
      await supabase
        .from('saved_listings')
        .delete()
        .eq('user_id', user.id)
        .eq('listing_id', id);
    } else {
      await supabase
        .from('saved_listings')
        .upsert({ user_id: user.id, listing_id: id }, { onConflict: 'user_id,listing_id' });
    }
  };

  // Open 1-on-1 peer chat for any listed item
  const handleStartChat = async (listing: Listing) => {
    if (!user) return;
    if (listing.seller_id === user.id) {
      showToast('This is your own listing 👀', 'info');
      return;
    }

    try {
      // ── Step 1: Check if an existing conversation already exists ──
      const { data: myParticipantRows } = await supabase
        .from('conversation_participants')
        .select('conversation_id')
        .eq('user_id', user.id);

      if (myParticipantRows && myParticipantRows.length > 0) {
        const myConvIds = myParticipantRows.map((r) => r.conversation_id);
        const { data: existing } = await supabase
          .from('conversations')
          .select('id')
          .eq('listing_id', listing.id)
          .in('id', myConvIds)
          .maybeSingle();

        if (existing) {
          setActiveConversationId(existing.id);
          setSelectedProduct(listing);
          setCurrentScreen('chat');
          return;
        }
      }

      // ── Step 2: Generate UUID client-side to prevent 403 SELECT RLS check on insert ──
      const newConvId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
        ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            const v = c === 'x' ? r : (r & 0x3) | 0x8;
            return v.toString(16);
          });

      // Insert conversation row WITHOUT .select() — avoids immediate RETURNING RLS check
      const { error: convError } = await supabase
        .from('conversations')
        .insert({ id: newConvId, listing_id: listing.id });

      if (convError) {
        console.warn('Conv insert note:', convError.message);
      }

      // ── Step 3: Add buyer and seller to conversation_participants ──
      const { error: cpInsertErr } = await supabase
        .from('conversation_participants')
        .insert([
          { conversation_id: newConvId, user_id: user.id },
          { conversation_id: newConvId, user_id: listing.seller_id },
        ]);

      if (cpInsertErr) {
        console.warn('Participant insert note:', cpInsertErr.message);
      }

      // Navigate to chat
      setActiveConversationId(newConvId);
      setSelectedProduct(listing);
      setCurrentScreen('chat');
      showToast('Chat opened 🎉 Coordinate with your peer!', 'success');
    } catch (e: any) {
      console.error('handleStartChat error:', e);
      showToast('Could not open chat: ' + (e.message ?? 'Unknown error'), 'error');
    }
  };

  // Respond to a peer's "Wanted on Campus" product request by opening a 1-on-1 chat
  const handleRespondToRequest = async (req: ProductRequest) => {
    if (!user) return;
    if (req.user_id === user.id) {
      showToast('This is your own request', 'info');
      return;
    }
    try {
      const newConvId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
              const r = (Math.random() * 16) | 0;
              const v = c === 'x' ? r : (r & 0x3) | 0x8;
              return v.toString(16);
            });

      await supabase.from('conversations').insert({ id: newConvId, listing_id: null });
      await supabase.from('conversation_participants').insert([
        { conversation_id: newConvId, user_id: user.id },
        { conversation_id: newConvId, user_id: req.user_id },
      ]);
      await supabase.from('messages').insert({
        conversation_id: newConvId,
        sender_id: user.id,
        content: `👋 Hi! I saw your campus request for "${req.title}" and I have one available!`,
      });

      setActiveConversationId(newConvId);
      setSelectedProduct(null);
      setCurrentScreen('chat');
      showToast('Connected with requester! 💬', 'success');
    } catch (e: any) {
      showToast('Could not open chat: ' + (e.message ?? 'Error'), 'error');
    }
  };

  // Modern App Splash Loading State
  if (loading) {
    return (
      <View style={styles.splashContainer}>
        <View style={styles.splashCard}>
          <Image
            source={require('./assets/peercart-logo.png')}
            style={styles.splashLogo}
            resizeMode="contain"
          />
          <Text style={styles.splashTitle}>PeerCart</Text>
          <Text style={styles.splashSub}>Campus Peer-to-Peer Exchange</Text>
          <ActivityIndicator size="small" color="#1e3a8a" style={{ marginTop: 20 }} />
        </View>
      </View>
    );
  }

  if (!session || !user) {
    return <AuthScreen />;
  }

  // Profile setup mandatory modal
  if (currentScreen === 'profile_setup') {
    return (
      <ProfileSetupScreen
        onComplete={() => setCurrentScreen('tabs')}
      />
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      {/* Screen Views */}
      <View style={styles.screenArea}>
        {currentScreen === 'product_detail' && selectedProduct && (
          <ProductDetailScreen
            listing={selectedProduct}
            onBack={() => {
              setSelectedProduct(null);
              setCurrentScreen('tabs');
            }}
            onStartChat={handleStartChat}
            onSelectRelated={(relatedItem) => {
              setSelectedProduct(relatedItem);
            }}
            onOpenSellerProfile={(sellerId) => {
              setSelectedSellerId(sellerId);
              setCurrentScreen('public_profile');
            }}
            isSaved={savedListingIds.includes(selectedProduct.id)}
            onToggleSave={toggleSaveListing}
          />
        )}

        {currentScreen === 'public_profile' && selectedSellerId && (
          <PublicProfileScreen
            userId={selectedSellerId}
            onBack={() => {
              setSelectedSellerId(null);
              setCurrentScreen('tabs');
            }}
            onSelectListing={(listing) => {
              setSelectedProduct(listing);
              setCurrentScreen('product_detail');
            }}
          />
        )}

        {currentScreen === 'chat' && activeConversationId && (
          <ChatScreen
            conversationId={activeConversationId}
            listing={selectedProduct}
            onBack={() => {
              setCurrentScreen('tabs');
              setActiveConversationId(null);
            }}
            onOpenUserProfile={(userId) => {
              setSelectedSellerId(userId);
              setCurrentScreen('public_profile');
            }}
          />
        )}

        {currentScreen === 'all_listings' && (
          <AllListingsScreen
            onBack={() => setCurrentScreen('tabs')}
            onSelectListing={(listing) => {
              setSelectedProduct(listing);
              setCurrentScreen('product_detail');
            }}
            onOpenSellerProfile={(sellerId) => {
              setSelectedSellerId(sellerId);
              setCurrentScreen('public_profile');
            }}
            savedListingIds={savedListingIds}
            onToggleSave={toggleSaveListing}
          />
        )}

        {currentScreen === 'wanted_requests' && (
          <WantedRequestsScreen
            onBack={() => setCurrentScreen('tabs')}
            onRespondToRequest={handleRespondToRequest}
          />
        )}

        {currentScreen === 'chats_inbox' && (
          <ConversationsListScreen
            onBack={() => setCurrentScreen('tabs')}
            onSelectConversation={(convId, listing) => {
              setActiveConversationId(convId);
              setSelectedProduct(listing);
              setCurrentScreen('chat');
            }}
          />
        )}

        {currentScreen === 'category_products' && (
          <CategoryProductsScreen
            category={selectedCategoryForPage}
            onBack={() => setCurrentScreen('tabs')}
            onSelectListing={(listing) => {
              setSelectedProduct(listing);
              setCurrentScreen('product_detail');
            }}
            savedListingIds={savedListingIds}
            onToggleSave={toggleSaveListing}
          />
        )}

        {currentScreen === 'create' && (
          <CreateListingScreen
            onClose={() => setCurrentScreen('tabs')}
            onSuccess={() => {
              setCurrentScreen('tabs');
              setCurrentTab('explore');
            }}
          />
        )}

        {/* Tab-driven screens */}
        {currentScreen === 'tabs' && (
          <>
            {currentTab === 'explore' && (
              <HomeScreen
                onSelectListing={(listing) => {
                  setSelectedProduct(listing);
                  setCurrentScreen('product_detail');
                }}
                onOpenCreate={() => setCurrentScreen('create')}
                onOpenChats={() => {
                  setHasUnreadMessages(false);
                  setCurrentScreen('chats_inbox');
                }}
                onOpenProfile={() => setCurrentTab('profile')}
                onOpenSellerProfile={(sellerId) => {
                  setSelectedSellerId(sellerId);
                  setCurrentScreen('public_profile');
                }}
                onRespondToRequest={handleRespondToRequest}
                onOpenAllRequests={() => setCurrentScreen('wanted_requests')}
                onOpenAllListings={() => setCurrentScreen('all_listings')}
                savedListingIds={savedListingIds}
                onToggleSave={toggleSaveListing}
                initialCategory={filterCategory}
                hasUnreadMessages={hasUnreadMessages}
              />
            )}

            {currentTab === 'categories' && (
              <CategoriesScreen
                onSelectCategory={(cat) => {
                  setSelectedCategoryForPage(cat);
                  setCurrentScreen('category_products');
                }}
              />
            )}

            {currentTab === 'saved' && (
              <HomeScreen
                onSelectListing={(listing) => {
                  setSelectedProduct(listing);
                  setCurrentScreen('product_detail');
                }}
                onOpenCreate={() => setCurrentScreen('create')}
                onOpenChats={() => {
                  setHasUnreadMessages(false);
                  setCurrentScreen('chats_inbox');
                }}
                onOpenProfile={() => setCurrentTab('profile')}
                onOpenSellerProfile={(sellerId) => {
                  setSelectedSellerId(sellerId);
                  setCurrentScreen('public_profile');
                }}
                onRespondToRequest={handleRespondToRequest}
                onOpenAllRequests={() => setCurrentScreen('wanted_requests')}
                onOpenAllListings={() => setCurrentScreen('all_listings')}
                savedListingIds={savedListingIds}
                onToggleSave={toggleSaveListing}
                onlySaved={true}
                hasUnreadMessages={hasUnreadMessages}
              />
            )}

            {currentTab === 'profile' && (
              <ProfileDetailsScreen
                onBack={() => setCurrentTab('explore')}
                onEditListing={(listing) => {
                  setSelectedProduct(listing);
                  setCurrentScreen('product_detail');
                }}
              />
            )}
          </>
        )}
      </View>

      {/* Persistent Mobile Bottom Navigation Bar */}
      {currentScreen === 'tabs' && (
        <BottomNavBar
          currentTab={currentTab}
          onSelectTab={(tab) => {
            if (tab === 'create') {
              if (!profile?.college_id) {
                showToast('Complete your profile before listing', 'error');
                setCurrentScreen('profile_setup');
                return;
              }
              setCurrentScreen('create');
            } else {
              if (tab === 'explore') setFilterCategory('all');
              setCurrentTab(tab);
            }
          }}
        />
      )}

      {/* OTA Update Available Card */}
      <Modal visible={updateAvailable} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
          <View style={{ backgroundColor: '#ffffff', borderRadius: 20, padding: 22, width: '100%', maxWidth: 340, alignItems: 'center' }}>
            <Text style={{ fontSize: 36, marginBottom: 8 }}>🚀</Text>
            <Text style={{ fontFamily: theme.fonts.heading, fontSize: 18, color: '#0f172a', marginBottom: 6 }}>
              New Update Available
            </Text>
            <Text style={{ fontFamily: theme.fonts.body, fontSize: 13, color: '#64748b', textAlign: 'center', marginBottom: 18 }}>
              A new version of PeerCart with latest improvements is ready. Tap below to update!
            </Text>
            <TouchableOpacity
              onPress={handleApplyUpdate}
              disabled={updatingApp}
              style={{ backgroundColor: '#1e3a8a', borderRadius: 12, paddingVertical: 12, width: '100%', alignItems: 'center', marginBottom: 8 }}
            >
              <Text style={{ color: '#ffffff', fontFamily: theme.fonts.heading, fontSize: 14 }}>
                {updatingApp ? 'Updating...' : 'Update Now'}
              </Text>
            </TouchableOpacity>
            {!updatingApp && (
              <TouchableOpacity onPress={() => setUpdateAvailable(false)} style={{ paddingVertical: 6 }}>
                <Text style={{ color: '#64748b', fontFamily: theme.fonts.bodyMedium, fontSize: 12 }}>Later</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    Lexend_700Bold,
    Lexend_600SemiBold,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_700Bold,
  });

  if (!fontsLoaded) {
    return (
      <View style={styles.splashContainer}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  return (
    <ToastProvider>
      <AuthProvider>
        <MainApp />
      </AuthProvider>
    </ToastProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  screenArea: { flex: 1 },
  splashContainer: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  splashCard: {
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 32,
    borderRadius: 24,
    shadowColor: '#1e3a8a',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  splashLogo: { width: 100, height: 100, marginBottom: 16, borderRadius: 20 },
  splashTitle: {
    fontFamily: 'Lexend_700Bold',
    fontSize: 26,
    color: '#1e3a8a',
    letterSpacing: -0.5,
  },
  splashSub: {
    fontFamily: 'Manrope_400Regular',
    fontSize: 13,
    color: '#64748b',
    marginTop: 4,
  },
});
