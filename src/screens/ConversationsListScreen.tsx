import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Image,
} from 'react-native';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { theme } from '../theme';

interface ConversationItem {
  id: string;
  listing_id?: string | null;
  listing?: {
    title: string;
    price: number;
    images: string[];
  } | null;
  other_user?: {
    id: string;
    full_name: string;
    avatar_url?: string | null;
  } | null;
  last_message?: {
    content: string;
    created_at: string;
  } | null;
}

export const ConversationsListScreen: React.FC<{
  onSelectConversation: (conversationId: string, listing: any) => void;
  onBack: () => void;
}> = ({ onSelectConversation, onBack }) => {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchConversations = async () => {
    if (!user) return;
    try {
      // 1. Fetch all conversations the user is a participant of
      const { data: myPart, error: partError } = await supabase
        .from('conversation_participants')
        .select('conversation_id')
        .eq('user_id', user.id);

      if (partError || !myPart || myPart.length === 0) {
        setConversations([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const convIds = myPart.map((p) => p.conversation_id);

      // 2. Fetch conversation records with listing
      const { data: convData, error: convError } = await supabase
        .from('conversations')
        .select('id, listing_id, listing:listings(id, title, price, images, seller_id)')
        .in('id', convIds)
        .order('updated_at', { ascending: false });

      if (convError || !convData) throw convError;

      // 3. For each conversation, fetch the other participant and last message
      const populated: ConversationItem[] = await Promise.all(
        convData.map(async (c: any) => {
          // Other participant
          const { data: otherPart } = await supabase
            .from('conversation_participants')
            .select('user_id, profile:profiles(id, full_name, avatar_url)')
            .eq('conversation_id', c.id)
            .neq('user_id', user.id)
            .limit(1)
            .maybeSingle();

          // Last message
          const { data: lastMsg } = await supabase
            .from('messages')
            .select('content, created_at')
            .eq('conversation_id', c.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

          return {
            id: c.id,
            listing_id: c.listing_id,
            listing: c.listing,
            other_user: otherPart?.profile as any,
            last_message: lastMsg,
          };
        })
      );

      // Only show conversations where users have actually chatted (at least 1 message exchanged)
      const activeChats = populated.filter(
        (c) => c.last_message !== null && c.last_message !== undefined
      );

      setConversations(activeChats);
    } catch (e: any) {
      console.warn('Error loading conversations:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchConversations();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchConversations();
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Messages & Chats</Text>
        <View style={{ width: 48 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
        </View>
      ) : conversations.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>💬</Text>
          <Text style={styles.emptyTitle}>No active chats yet</Text>
          <Text style={styles.emptySubtitle}>
            You haven't messaged any student yet. Tap "Chat & Meet" on any campus product to start talking!
          </Text>
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.primary} />
          }
          renderItem={({ item }) => {
            const hasImage = item.listing?.images && item.listing.images.length > 0;
            return (
              <TouchableOpacity
                style={styles.chatCard}
                activeOpacity={0.8}
                onPress={() => onSelectConversation(item.id, item.listing)}
              >
                <View style={styles.avatarBox}>
                  {hasImage ? (
                    <Image source={{ uri: item.listing!.images[0] }} style={styles.thumb} />
                  ) : (
                    <Text style={styles.avatarPlaceholder}>📦</Text>
                  )}
                </View>

                <View style={styles.chatDetails}>
                  <View style={styles.topRow}>
                    <Text style={styles.peerName} numberOfLines={1}>
                      {item.other_user?.full_name || 'Student Peer'}
                    </Text>
                    {item.listing && (
                      <Text style={styles.pricePill}>
                        {Number(item.listing.price) === 0 ? 'FREE' : `₹${item.listing.price}`}
                      </Text>
                    )}
                  </View>

                  <Text style={styles.itemRef} numberOfLines={1}>
                    Regarding: {item.listing?.title || 'Product'}
                  </Text>

                  <Text style={styles.lastMsgText} numberOfLines={1}>
                    {item.last_message?.content || 'Tap to chat & arrange campus meetup'}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 58,
    paddingHorizontal: 20,
    paddingBottom: 16,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceBorder,
  },
  backButton: { width: 48 },
  backButtonText: {
    fontFamily: theme.fonts.bodyBold,
    color: theme.colors.primary,
    fontSize: 14,
  },
  headerTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 18,
    color: theme.colors.textPrimary,
  },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 18,
    color: theme.colors.textPrimary,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: theme.fonts.body,
    fontSize: 13,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  list: { padding: 16 },
  chatCard: {
    flexDirection: 'row',
    backgroundColor: theme.colors.surface,
    padding: 14,
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.colors.surfaceBorder,
    alignItems: 'center',
  },
  avatarBox: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
    overflow: 'hidden',
  },
  thumb: { width: '100%', height: '100%', resizeMode: 'cover' },
  avatarPlaceholder: { fontSize: 22 },
  chatDetails: { flex: 1 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  peerName: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 14,
    color: theme.colors.textPrimary,
  },
  pricePill: {
    fontFamily: theme.fonts.bodyBold,
    color: theme.colors.primary,
    fontSize: 12,
  },
  itemRef: {
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  lastMsgText: {
    fontFamily: theme.fonts.body,
    fontSize: 12,
    color: theme.colors.textMuted,
    marginTop: 4,
  },
});
