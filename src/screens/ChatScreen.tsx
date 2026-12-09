import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
  ScrollView,
  Modal,
  Alert,
  Linking,
} from 'react-native';
import { supabase } from '../lib/supabase';
import { Message, Listing } from '../types/database';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { theme } from '../theme';

// ─── Types ───────────────────────────────────────────────────────────────────

interface ChatMessage extends Message {
  isOffer?: boolean;
  offerAmount?: number;
}

// ─── Component ───────────────────────────────────────────────────────────────

export const ChatScreen: React.FC<{
  conversationId: string;
  listing?: Listing | null;
  onBack: () => void;
  onOpenUserProfile?: (userId: string) => void;
}> = ({ conversationId, listing, onBack, onOpenUserProfile }) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [offerModalVisible, setOfferModalVisible] = useState(false);
  const [offerInput, setOfferInput] = useState('');
  const [otherUserId, setOtherUserId] = useState<string | null>(null);
  const flatListRef = useRef<FlatList>(null);

  // ── Quick chips ────────────────────────────────────────────────────────────
  const suggestedPrice = listing?.price
    ? Math.max(10, Math.round(Number(listing.price) * 0.85))
    : null;

  const quickChips = [
    { label: '👋 Still available?', text: '👋 Hey! Is this still available?' },
    { label: '📍 Meet at library', text: '📍 Can we meet near the campus library for handoff?' },
    { label: '🏫 Main Gate / Metro', text: '🏫 Let’s meet at the Main Gate or nearest public landmark!' },
    { label: '🚶 At meetup spot', text: '🚶 I have arrived at the meetup spot!' },
    ...(suggestedPrice
      ? [{ label: `💰 Offer ₹${suggestedPrice}`, text: `OFFER:₹${suggestedPrice}` }]
      : []),
  ];

  // ── Parse message: detect OFFER: prefix ───────────────────────────────────
  const parseMessage = (msg: Message): ChatMessage => {
    if (msg.content?.startsWith('OFFER:₹')) {
      const amount = parseInt(msg.content.replace('OFFER:₹', ''), 10);
      return { ...msg, isOffer: true, offerAmount: isNaN(amount) ? undefined : amount };
    }
    return msg;
  };

  // ── Fetch messages ─────────────────────────────────────────────────────────
  const fetchMessages = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true });

      if (!error && data) {
        setMessages(data.map(parseMessage));
        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: false }), 100);
      }
    } catch (e) {
      console.warn('fetchMessages error:', e);
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  // ── Realtime subscription ──────────────────────────────────────────────────
  useEffect(() => {
    fetchMessages();

    const channel = supabase
      .channel(`chat:${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const newMsg = parseMessage(payload.new as Message);
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
          setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [conversationId, fetchMessages]);

  // ── Send message ───────────────────────────────────────────────────────────
  const handleSend = async (textToSend: string) => {
    if (!textToSend.trim() || !user) return;
    const content = textToSend.trim();
    setInput('');
    setSending(true);

    // Optimistic UI: display message right away
    const tempId = 'temp-' + Date.now();
    const optimisticMsg: ChatMessage = parseMessage({
      id: tempId,
      conversation_id: conversationId,
      sender_id: user.id,
      content,
      is_read: false,
      created_at: new Date().toISOString(),
    });
    setMessages((prev) => [...prev, optimisticMsg]);
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 50);

    try {
      const { data, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          sender_id: user.id,
          content,
        })
        .select()
        .single();

      if (error) throw error;
      if (data) {
        // Replace temp optimistic message with real message from server
        const realMsg = parseMessage(data as Message);
        setMessages((prev) => prev.map((m) => (m.id === tempId ? realMsg : m)));
      }
    } catch (err: any) {
      // Revert optimistic msg on failure
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      showToast('Message not sent: ' + (err.message || 'Error'), 'error');
    } finally {
      setSending(false);
    }
  };

  // ── Send offer ─────────────────────────────────────────────────────────────
  const handleSendOffer = async () => {
    const amount = parseInt(offerInput.trim(), 10);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Invalid amount', 'Please enter a valid price in ₹');
      return;
    }
    setOfferModalVisible(false);
    setOfferInput('');
    await handleSend(`OFFER:₹${amount}`);
  };

  const formatDateLabel = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const msgDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diffDays = Math.round((today.getTime() - msgDay.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };

  // ── Render message bubble ──────────────────────────────────────────────────
  const renderMessage = ({ item, index }: { item: ChatMessage; index: number }) => {
    const isMine = item.sender_id === user?.id;
    const prevMsg = index > 0 ? messages[index - 1] : null;
    const showDateHeader =
      !prevMsg ||
      new Date(prevMsg.created_at).toDateString() !== new Date(item.created_at).toDateString();

    const datePill = showDateHeader ? (
      <View style={{ alignItems: 'center', marginVertical: 10 }}>
        <View style={{ backgroundColor: '#e2e8f0', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 }}>
          <Text style={{ fontFamily: theme.fonts.bodyMedium, fontSize: 11, color: '#475569' }}>
            {formatDateLabel(item.created_at)}
          </Text>
        </View>
      </View>
    ) : null;

    if (item.isOffer) {
      return (
        <View>
          {datePill}
          <View style={[styles.offerCard, isMine ? styles.offerCardMine : styles.offerCardOther]}>
          <Text style={styles.offerEmoji}>💰</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.offerLabel, isMine && styles.offerLabelMine]}>
              {isMine ? 'You offered' : 'Peer offered'}
            </Text>
            <Text style={[styles.offerAmount, isMine && styles.offerAmountMine]}>
              ₹{item.offerAmount?.toLocaleString('en-IN') ?? '—'}
            </Text>
            {listing?.price && (
              <Text style={styles.offerOriginal}>
                Listed at ₹{Number(listing.price).toLocaleString('en-IN')}
              </Text>
            )}
            {!isMine && (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <TouchableOpacity
                  style={{ backgroundColor: '#10b981', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 }}
                  onPress={() => handleSend(`✅ Offer of ₹${item.offerAmount} Accepted! Let's decide meetup time.`)}
                >
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: 'bold' }}>✓ Accept</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ backgroundColor: '#ef4444', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 }}
                  onPress={() => handleSend(`❌ Offer of ₹${item.offerAmount} Declined. Let's negotiate!`)}
                >
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: 'bold' }}>✕ Decline</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
          </View>
        </View>
      );
    }

    const renderLinkedText = (text: string) => {
      const parts = text.split(/(https?:\/\/[^\s]+|www\.[^\s]+)/gi);
      return parts.map((part, idx) => {
        if (/^(https?:\/\/|www\.)/i.test(part)) {
          const url = part.startsWith('http') ? part : `https://${part}`;
          return (
            <Text
              key={idx}
              style={{ color: '#ef4444', textDecorationLine: 'underline', fontWeight: '600' }}
              onPress={() => Linking.openURL(url).catch(() => {})}
            >
              {part}
            </Text>
          );
        }
        return <Text key={idx}>{part}</Text>;
      });
    };

    return (
      <View>
        {datePill}
        <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleOther]}>
          <Text style={[styles.bubbleText, isMine ? styles.bubbleTextMine : styles.bubbleTextOther]}>
            {renderLinkedText(item.content)}
          </Text>
          <Text style={[styles.bubbleTime, isMine && styles.bubbleTimeMine]}>
            {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
      </View>
    );
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
    >
      {/* ── Header ── */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>

        {listing?.images && listing.images.length > 0 ? (
          <Image source={{ uri: listing.images[0] }} style={styles.listingThumb} />
        ) : (
          <View style={styles.thumbFallback}><Text style={{ fontSize: 20 }}>📦</Text></View>
        )}

        <TouchableOpacity
          style={styles.headerInfo}
          activeOpacity={0.7}
          onPress={() => {
            if (otherUserId && onOpenUserProfile) {
              onOpenUserProfile(otherUserId);
            }
          }}
        >
          <Text style={styles.headerTitle} numberOfLines={1}>
            {listing?.title ?? 'Campus Peer Chat'}
          </Text>
          {listing?.price !== undefined && (
            <Text style={styles.headerPrice}>
              {Number(listing.price) === 0 ? 'FREE' : `₹${Number(listing.price).toLocaleString('en-IN')}`}
              {listing.meetup_location ? `  •  📍 ${listing.meetup_location}` : ''}
            </Text>
          )}
          {otherUserId && onOpenUserProfile && (
            <Text style={{ fontSize: 10, color: '#1e3a8a', fontFamily: theme.fonts.bodyBold, marginTop: 1 }}>
              Tap to view peer profile →
            </Text>
          )}
        </TouchableOpacity>

        {/* Make Offer button in header */}
        <TouchableOpacity
          style={styles.offerBtn}
          onPress={() => setOfferModalVisible(true)}
        >
          <Text style={styles.offerBtnText}>Make Offer</Text>
        </TouchableOpacity>
      </View>

      {/* ── Safety strip ── */}
      <View style={styles.safetyStrip}>
        <Text style={styles.safetyText}>
          🛡️ Meet at a public campus spot · Pay offline after inspection · No advance payments
        </Text>
      </View>

      {/* ── Messages ── */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={styles.loadingText}>Loading chat…</Text>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messageList}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          onLayout={() => flatListRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            <View style={styles.emptyChat}>
              <Text style={styles.emptyChatIcon}>💬</Text>
              <Text style={styles.emptyChatTitle}>Start the conversation</Text>
              <Text style={styles.emptyChatSub}>
                Use quick replies below or type a message. Keep it safe!
              </Text>
            </View>
          }
          renderItem={renderMessage}
        />
      )}

      {/* ── Quick chips ── */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chipsContent}
      >
        {quickChips.map((chip) => (
          <TouchableOpacity
            key={chip.label}
            style={styles.chip}
            onPress={() => setInput(chip.text)}
          >
            <Text style={styles.chipText}>{chip.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* ── Input row ── */}
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Type a message…"
          placeholderTextColor="#94a3b8"
          value={input}
          onChangeText={setInput}
          multiline
          maxLength={500}
          returnKeyType="send"
          onSubmitEditing={() => handleSend(input)}
        />
        <TouchableOpacity
          style={[styles.sendBtn, (sending || !input.trim()) && styles.sendBtnDisabled]}
          onPress={() => handleSend(input)}
          disabled={sending || !input.trim()}
        >
          {sending ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.sendIcon}>➤</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* ── Offer Modal ── */}
      <Modal
        visible={offerModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setOfferModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>💰 Make a Price Offer</Text>
            {listing?.price !== undefined && (
              <Text style={styles.modalSub}>
                Listed price: ₹{Number(listing.price).toLocaleString('en-IN')}
              </Text>
            )}
            <TextInput
              style={styles.modalInput}
              placeholder="Your offer in ₹"
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              value={offerInput}
              onChangeText={setOfferInput}
              autoFocus
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => { setOfferModalVisible(false); setOfferInput(''); }}
              >
                <Text style={styles.modalBtnCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSend]}
                onPress={handleSendOffer}
              >
                <Text style={styles.modalBtnSendText}>Send Offer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  backBtn: { marginRight: 8 },
  backArrow: { fontSize: 22, color: '#1e3a8a', fontWeight: '600' },
  listingThumb: { width: 42, height: 42, borderRadius: 8, marginRight: 10, backgroundColor: '#e2e8f0' },
  thumbFallback: {
    width: 42, height: 42, borderRadius: 8, marginRight: 10,
    backgroundColor: '#e8f0fe', alignItems: 'center', justifyContent: 'center',
  },
  headerInfo: { flex: 1 },
  headerTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 15,
    color: '#1e293b',
  },
  headerPrice: {
    fontFamily: theme.fonts.body,
    fontSize: 12,
    color: '#475569',
    marginTop: 1,
  },
  offerBtn: {
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    marginLeft: 8,
  },
  offerBtnText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 12,
    color: '#ffffff',
  },

  // Safety strip
  safetyStrip: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#bfdbfe',
  },
  safetyText: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#1d4ed8',
    textAlign: 'center',
  },

  // Messages
  messageList: { paddingHorizontal: 14, paddingVertical: 16, flexGrow: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: {
    fontFamily: theme.fonts.body,
    fontSize: 13,
    color: '#64748b',
    marginTop: 10,
  },

  // Empty
  emptyChat: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 },
  emptyChatIcon: { fontSize: 48, marginBottom: 12 },
  emptyChatTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 18,
    color: '#1e293b',
  },
  emptyChatSub: {
    fontFamily: theme.fonts.body,
    fontSize: 13,
    color: '#64748b',
    marginTop: 6,
    textAlign: 'center',
    paddingHorizontal: 24,
  },

  // Bubbles
  bubble: {
    maxWidth: '78%',
    marginBottom: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
  },
  bubbleMine: {
    alignSelf: 'flex-end',
    backgroundColor: '#1e3a8a',
    borderBottomRightRadius: 4,
  },
  bubbleOther: {
    alignSelf: 'flex-start',
    backgroundColor: '#ffffff',
    borderBottomLeftRadius: 4,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  bubbleText: { fontFamily: theme.fonts.body, fontSize: 14, lineHeight: 20 },
  bubbleTextMine: { color: '#ffffff' },
  bubbleTextOther: { color: '#1e293b' },
  bubbleTime: { fontFamily: theme.fonts.body, fontSize: 10, marginTop: 4, color: '#94a3b8' },
  bubbleTimeMine: { color: 'rgba(255,255,255,0.65)', textAlign: 'right' },

  // Offer card
  offerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    maxWidth: '78%',
    borderWidth: 1.5,
  },
  offerCardMine: {
    alignSelf: 'flex-end',
    backgroundColor: '#eff6ff',
    borderColor: '#3b82f6',
  },
  offerCardOther: {
    alignSelf: 'flex-start',
    backgroundColor: '#fefce8',
    borderColor: '#fbbf24',
  },
  offerEmoji: { fontSize: 28 },
  offerLabel: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  offerLabelMine: { color: '#1d4ed8' },
  offerAmount: {
    fontFamily: theme.fonts.heading,
    fontSize: 22,
    color: '#1e293b',
  },
  offerAmountMine: { color: '#1e3a8a' },
  offerOriginal: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
    marginTop: 1,
  },

  // Quick chips
  chipsScroll: { maxHeight: 50, backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  chipsContent: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  chip: {
    backgroundColor: '#f1f5f9',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chipText: { fontFamily: theme.fonts.body, fontSize: 12, color: '#1e3a8a' },

  // Input
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 10,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  input: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontFamily: theme.fonts.body,
    fontSize: 14,
    color: '#1e293b',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    maxHeight: 100,
  },
  sendBtn: {
    marginLeft: 10,
    backgroundColor: '#1e3a8a',
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.4 },
  sendIcon: { color: '#ffffff', fontSize: 16 },

  // Offer Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: Platform.OS === 'ios' ? 40 : 28,
  },
  modalTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 20,
    color: '#1e293b',
    marginBottom: 4,
  },
  modalSub: {
    fontFamily: theme.fonts.body,
    fontSize: 13,
    color: '#64748b',
    marginBottom: 16,
  },
  modalInput: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontFamily: theme.fonts.heading,
    fontSize: 24,
    color: '#1e3a8a',
    borderWidth: 1.5,
    borderColor: '#3b82f6',
    marginBottom: 20,
    textAlign: 'center',
  },
  modalBtns: { flexDirection: 'row', gap: 12 },
  modalBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  modalBtnCancel: { backgroundColor: '#f1f5f9' },
  modalBtnCancelText: { fontFamily: theme.fonts.bodyBold, fontSize: 15, color: '#64748b' },
  modalBtnSend: { backgroundColor: '#1e3a8a' },
  modalBtnSendText: { fontFamily: theme.fonts.bodyBold, fontSize: 15, color: '#ffffff' },
});
