import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  ImageBackground,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { supabase } from '../lib/supabase';

WebBrowser.maybeCompleteAuthSession();
import { useToast } from '../context/ToastContext';
import { theme } from '../theme';

// Curated low-size student avatar presets (lightweight SVG/emoji/vector avatars)
export const AVATAR_PRESETS = [
  { id: 'av1', label: '👨‍🎓', name: 'Scholar Boy' },
  { id: 'av2', label: '👩‍🎓', name: 'Scholar Girl' },
  { id: 'av3', label: '🧑‍💻', name: 'Coder' },
  { id: 'av4', label: '👩‍🔬', name: 'Scientist' },
  { id: 'av5', label: '🎨', name: 'Designer' },
  { id: 'av6', label: '🎸', name: 'Musician' },
  { id: 'av7', label: '⚡', name: 'Explorer' },
  { id: 'av8', label: '🚀', name: 'Innovator' },
];

export const AuthScreen: React.FC<{
  onBrowseGuest?: () => void;
}> = ({ onBrowseGuest }) => {
  const { showToast } = useToast();
  const [showWelcome, setShowWelcome] = useState(true);
  const [authMode, setAuthMode] = useState<'email_pass' | 'otp'>('email_pass');
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState(AVATAR_PRESETS[0].label);
  const [otpSent, setOtpSent] = useState(false);
  const [otpToken, setOtpToken] = useState('');
  const [loading, setLoading] = useState(false);

  // Email / Password Sign In or Sign Up
  const handleAuth = async () => {
    if (!email.trim()) {
      showToast('Please enter your email address', 'error');
      return;
    }

    if (authMode === 'email_pass') {
      if (!password.trim()) {
        showToast('Please enter your password', 'error');
        return;
      }

      if (isSignUp && !fullName.trim()) {
        showToast('Please enter your full name', 'error');
        return;
      }

      if (isSignUp && password.length < 6) {
        showToast('Password must be at least 6 characters', 'error');
        return;
      }

      if (isSignUp && password !== confirmPassword) {
        showToast('Passwords do not match', 'error');
        return;
      }

      setLoading(true);
      try {
        if (isSignUp) {
          const { error } = await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              data: {
                full_name: fullName.trim(),
                avatar_url: selectedAvatar,
              },
            },
          });
          if (error) throw error;
          showToast('Welcome to PeerCart! Account created 🎉', 'success');
        } else {
          const { error } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
          if (error) throw error;
          showToast('Signed in successfully!', 'success');
        }
      } catch (err: any) {
        showToast(err.message || 'Authentication error', 'error');
      } finally {
        setLoading(false);
      }
    } else {
      // OTP mode
      if (!otpSent) {
        setLoading(true);
        try {
          const { error } = await supabase.auth.signInWithOtp({
            email: email.trim(),
          });
          if (error) throw error;
          setOtpSent(true);
          showToast('6-digit verification code sent to your email! ✉️', 'success');
        } catch (err: any) {
          showToast(err.message || 'Failed to send OTP code', 'error');
        } finally {
          setLoading(false);
        }
      } else {
        if (!otpToken.trim()) {
          showToast('Please enter the 6-digit code', 'error');
          return;
        }
        setLoading(true);
        try {
          const { error } = await supabase.auth.verifyOtp({
            email: email.trim(),
            token: otpToken.trim(),
            type: 'email',
          });
          if (error) throw error;
          showToast('Signed in with OTP! Welcome 🎉', 'success');
        } catch (err: any) {
          showToast(err.message || 'Invalid or expired OTP', 'error');
        } finally {
          setLoading(false);
        }
      }
    }
  };

  // Google OAuth
  const handleGoogleSignIn = async () => {
    try {
      setLoading(true);
      const redirectUrl = Platform.OS === 'web' ? window.location.origin : Linking.createURL('/');
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
          skipBrowserRedirect: Platform.OS !== 'web',
        },
      });
      if (error) throw error;

      if (Platform.OS !== 'web' && data?.url) {
        const res = await WebBrowser.openAuthSessionAsync(data.url, redirectUrl);
        if (res.type === 'success' && res.url) {
          const parsed = Linking.parse(res.url);
          const code = parsed.queryParams?.code as string | undefined;
          if (code) {
            await supabase.auth.exchangeCodeForSession(code);
          } else {
            // Implicit flow fallback (#access_token=...&refresh_token=...)
            const hash = res.url.split('#')[1] || '';
            const params = new URLSearchParams(hash);
            const access_token = params.get('access_token');
            const refresh_token = params.get('refresh_token');
            if (access_token && refresh_token) {
              await supabase.auth.setSession({ access_token, refresh_token });
            }
          }
        }
      }
    } catch (err: any) {
      showToast(err.message || 'Google Sign-In failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  if (showWelcome) {
    return (
      <ImageBackground
        source={{ uri: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=1080&q=80' }}
        style={{ flex: 1, backgroundColor: '#0f172a' }}
        resizeMode="cover"
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'space-between' }}>
          {/* Center Brand */}
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 }}>
            <Image
              source={require('../../assets/peercart-logo.png')}
              style={{ width: 72, height: 72, borderRadius: 18, marginBottom: 12 }}
              resizeMode="contain"
            />
            <Text style={{ fontFamily: theme.fonts.heading, fontSize: 32, color: '#ffffff', letterSpacing: 1 }}>
              PEERCART
            </Text>
            <Text style={{ fontFamily: theme.fonts.bodyMedium, fontSize: 14, color: '#e2e8f0', marginTop: 4 }}>
              Campus Peer-to-Peer Exchange
            </Text>
          </View>

          {/* Curved White Bottom Sheet */}
          <View
            style={{
              backgroundColor: '#ffffff',
              borderTopLeftRadius: 34,
              borderTopRightRadius: 34,
              paddingHorizontal: 28,
              paddingTop: 30,
              paddingBottom: Platform.OS === 'ios' ? 42 : 30,
              alignItems: 'center',
            }}
          >
            <Text style={{ fontFamily: theme.fonts.heading, fontSize: 24, color: '#0f172a', marginBottom: 8 }}>
              WELCOME
            </Text>
            <Text style={{ fontFamily: theme.fonts.body, fontSize: 13, color: '#64748b', textAlign: 'center', lineHeight: 20, marginBottom: 24 }}>
              Buy, sell, and hand off textbooks, notes, and campus essentials safely with verified students.
            </Text>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                setIsSignUp(false);
                setAuthMode('email_pass');
                setShowWelcome(false);
              }}
              style={{
                backgroundColor: '#0f172a',
                borderRadius: 28,
                paddingVertical: 15,
                width: '100%',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <Text style={{ color: '#ffffff', fontFamily: theme.fonts.heading, fontSize: 15 }}>
                Login
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                setIsSignUp(true);
                setAuthMode('email_pass');
                setShowWelcome(false);
              }}
              style={{
                backgroundColor: '#ffffff',
                borderRadius: 28,
                paddingVertical: 15,
                width: '100%',
                alignItems: 'center',
                borderWidth: 1.5,
                borderColor: '#cbd5e1',
              }}
            >
              <Text style={{ color: '#0f172a', fontFamily: theme.fonts.heading, fontSize: 15 }}>
                Sign Up
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ImageBackground>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Top Mini Bar with Back + Browse as Guest */}
        <View style={styles.topMiniBar}>
          <View style={styles.logoRow}>
            <TouchableOpacity onPress={() => setShowWelcome(true)} style={{ marginRight: 8, padding: 4 }}>
              <Text style={{ fontSize: 18, color: '#0f172a', fontWeight: '700' }}>←</Text>
            </TouchableOpacity>
            <Image
              source={require('../../assets/peercart-logo.png')}
              style={styles.miniLogo}
              resizeMode="contain"
            />
            <Text style={styles.miniBrandName}>PeerCart</Text>
          </View>
          {onBrowseGuest && (
            <TouchableOpacity style={styles.guestBtn} onPress={onBrowseGuest}>
              <Text style={styles.guestBtnText}>Browse as Guest →</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 100% Student-Only Campus Network Pill */}
        <View style={styles.studentBadgePill}>
          <Text style={styles.studentBadgeText}>🛡️ 100% Student-Only Campus Network</Text>
        </View>

        {/* Welcome Header */}
        <View style={styles.heroTextContainer}>
          <Text style={styles.heroTitle}>Welcome to PeerCart</Text>
          <Text style={styles.heroSubtitle}>
            Buy, sell, and hand off textbooks, calculators, and essentials right on your campus.
          </Text>
        </View>

        {/* Detected Campus Hub Card */}
        <View style={styles.detectedHubCard}>
          <View style={styles.detectedHubLeft}>
            <Text style={styles.hubPinIcon}>📍</Text>
            <View>
              <Text style={styles.hubLabel}>DETECTED CAMPUS HUB</Text>
              <Text style={styles.hubName}>Local Campus Network</Text>
            </View>
          </View>
          <Text style={styles.hubChangeText}>Active</Text>
        </View>

        {/* Card with Mode Switcher */}
        <View style={styles.mainCard}>
          <View style={styles.modeTabs}>
            <TouchableOpacity
              style={[styles.modeTab, authMode === 'email_pass' && styles.modeTabActive]}
              onPress={() => {
                setAuthMode('email_pass');
                setOtpSent(false);
              }}
            >
              <Text
                style={[styles.modeTabText, authMode === 'email_pass' && styles.modeTabTextActive]}
              >
                🎓 College Email
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeTab, authMode === 'otp' && styles.modeTabActive]}
              onPress={() => {
                setAuthMode('otp');
                setIsSignUp(false);
              }}
            >
              <Text style={[styles.modeTabText, authMode === 'otp' && styles.modeTabTextActive]}>
                📱 Email OTP
              </Text>
            </TouchableOpacity>
          </View>

          {/* Avatar Preset Selector (Lightweight profile image choices) */}
          {isSignUp && authMode === 'email_pass' && (
            <View style={styles.avatarSection}>
              <Text style={styles.fieldLabel}>Choose Profile Avatar</Text>
              <View style={styles.avatarGrid}>
                {AVATAR_PRESETS.map((av) => (
                  <TouchableOpacity
                    key={av.id}
                    style={[
                      styles.avatarBubble,
                      selectedAvatar === av.label && styles.avatarBubbleActive,
                    ]}
                    onPress={() => setSelectedAvatar(av.label)}
                  >
                    <Text style={styles.avatarEmoji}>{av.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {isSignUp && authMode === 'email_pass' && (
            <View style={styles.inputGroup}>
              <Text style={styles.fieldLabel}>Full Name</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Aarav Sharma"
                placeholderTextColor="#94a3b8"
                value={fullName}
                onChangeText={setFullName}
                autoCapitalize="words"
              />
            </View>
          )}

          <View style={styles.inputGroup}>
            <View style={styles.inputLabelRow}>
              <Text style={styles.fieldLabel}>Campus or Personal Email</Text>
              <Text style={styles.instantTag}>💳 Instant verification</Text>
            </View>
            <View style={styles.inputBoxWithIcon}>
              <Text style={styles.leadingIcon}>✉️</Text>
              <TextInput
                style={styles.textInputInside}
                placeholder="student@college.edu or personal email"
                placeholderTextColor="#94a3b8"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>
          </View>

          {authMode === 'email_pass' && (
            <View style={styles.inputGroup}>
              <Text style={styles.fieldLabel}>Password</Text>
              <TextInput
                style={styles.textInput}
                placeholder="••••••••"
                placeholderTextColor="#94a3b8"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />
            </View>
          )}

          {isSignUp && authMode === 'email_pass' && (
            <View style={styles.inputGroup}>
              <Text style={styles.fieldLabel}>Confirm Password</Text>
              <TextInput
                style={styles.textInput}
                placeholder="••••••••"
                placeholderTextColor="#94a3b8"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
              />
            </View>
          )}

          {authMode === 'otp' && otpSent && (
            <View style={styles.inputGroup}>
              <Text style={styles.fieldLabel}>Enter 6-Digit OTP</Text>
              <TextInput
                style={styles.textInput}
                placeholder="123456"
                placeholderTextColor="#94a3b8"
                value={otpToken}
                onChangeText={setOtpToken}
                keyboardType="number-pad"
              />
            </View>
          )}

          {/* Verified Badge Notice */}
          <View style={styles.eduNoticeBox}>
            <Text style={styles.eduNoticeText}>
              🛡️ College .edu or university domain emails unlock the instant Verified Student Badge.
            </Text>
          </View>

          {/* Primary Action Button */}
          <TouchableOpacity
            style={[styles.primarySubmitBtn, loading && styles.btnDisabled]}
            onPress={handleAuth}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.primarySubmitText}>
                {authMode === 'otp'
                  ? otpSent
                    ? 'Verify & Sign In →'
                    : 'Send 6-Digit OTP Code →'
                  : isSignUp
                  ? 'Create Student Account →'
                  : 'Sign In to Campus Hub →'}
              </Text>
            )}
          </TouchableOpacity>

          {authMode === 'email_pass' && (
            <TouchableOpacity
              style={styles.toggleRow}
              onPress={() => setIsSignUp(!isSignUp)}
            >
              <Text style={styles.toggleText}>
                {isSignUp ? 'Already registered? ' : 'New student on PeerCart? '}
                <Text style={styles.toggleTextBold}>
                  {isSignUp ? 'Sign In' : 'Create an account'}
                </Text>
              </Text>
            </TouchableOpacity>
          )}

        </View>

        {/* Why verify with your student ID? (from uploaded image) */}
        <View style={styles.whyVerifyCard}>
          <Text style={styles.whyVerifyTitle}>🔒 Why verify with your student ID?</Text>

          <View style={styles.whyItem}>
            <Text style={styles.checkIcon}>✓</Text>
            <View style={styles.whyTextWrap}>
              <Text style={styles.whyItemHeading}>Access Safe Campus Meetup Directory:</Text>
              <Text style={styles.whyItemDesc}>
                Hand off gear inside vetted spots like Library Foyers and Cafeteria hubs.
              </Text>
            </View>
          </View>

          <View style={styles.whyItem}>
            <Text style={styles.checkIcon}>✓</Text>
            <View style={styles.whyTextWrap}>
              <Text style={styles.whyItemHeading}>Direct In-App Peer Chat:</Text>
              <Text style={styles.whyItemDesc}>
                Talk freely with genuine batchmates without exposing personal phone numbers.
              </Text>
            </View>
          </View>

          <View style={styles.whyItem}>
            <Text style={styles.checkIcon}>✓</Text>
            <View style={styles.whyTextWrap}>
              <Text style={styles.whyItemHeading}>Higher Seller Credibility:</Text>
              <Text style={styles.whyItemDesc}>
                Listings with Verified Student Badges sell up to 3x faster with zero haggling friction.
              </Text>
            </View>
          </View>
        </View>

        {/* Campus Stats Footer Bar */}
        <View style={styles.statsFooterRow}>
          <View style={styles.statFooterBox}>
            <Text style={styles.statFooterVal}>1,420+</Text>
            <Text style={styles.statFooterLabel}>Active Students</Text>
          </View>
          <View style={styles.statFooterBox}>
            <Text style={styles.statFooterVal}>₹3.8L</Text>
            <Text style={styles.statFooterLabel}>Campus Savings</Text>
          </View>
          <View style={styles.statFooterBox}>
            <Text style={styles.statFooterVal}>0%</Text>
            <Text style={styles.statFooterLabel}>Platform Fees</Text>
          </View>
        </View>

        <Text style={styles.legalDisclaimer}>
          By continuing, you agree to the Campus Resale Honor Code & Privacy Shield. No spam, no anonymous scams, verified in-person handoffs only.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  scroll: { padding: 18, paddingBottom: 40 },
  topMiniBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 42,
    marginBottom: 16,
  },
  logoRow: { flexDirection: 'row', alignItems: 'center' },
  miniLogo: { width: 34, height: 34, marginRight: 8 },
  miniBrandName: {
    fontFamily: theme.fonts.heading,
    fontSize: 20,
    color: '#1e3a8a',
  },
  guestBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#eff6ff',
    borderRadius: 20,
  },
  guestBtnText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 12,
    color: '#1e40af',
  },
  studentBadgePill: {
    alignSelf: 'flex-start',
    backgroundColor: '#ede9fe',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    marginBottom: 12,
  },
  studentBadgeText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 12,
    color: '#5b21b6',
  },
  heroTextContainer: { marginBottom: 14 },
  heroTitle: {
    fontFamily: theme.fonts.heading,
    fontSize: 26,
    color: '#0f172a',
    lineHeight: 32,
  },
  heroSubtitle: {
    fontFamily: theme.fonts.body,
    fontSize: 14,
    color: '#475569',
    marginTop: 6,
    lineHeight: 20,
  },
  detectedHubCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#dbeafe',
  },
  detectedHubLeft: { flexDirection: 'row', alignItems: 'center' },
  hubPinIcon: { fontSize: 20, marginRight: 10 },
  hubLabel: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 10,
    color: '#64748b',
    letterSpacing: 0.5,
  },
  hubName: {
    fontFamily: theme.fonts.headingMedium,
    fontSize: 14,
    color: '#1e3a8a',
  },
  hubChangeText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 12,
    color: '#10b981',
  },
  mainCard: {
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 3,
    marginBottom: 18,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10,
  },
  modeTabActive: {
    backgroundColor: '#1e3a8a',
  },
  modeTabText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 13,
    color: '#64748b',
  },
  modeTabTextActive: {
    color: '#ffffff',
  },
  avatarSection: { marginBottom: 14 },
  avatarGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  avatarBubble: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  avatarBubbleActive: {
    borderColor: '#1e3a8a',
    backgroundColor: '#eff6ff',
  },
  avatarEmoji: { fontSize: 22 },
  inputGroup: { marginBottom: 14 },
  inputLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  fieldLabel: {
    fontFamily: theme.fonts.bodyMedium,
    fontSize: 12,
    color: '#334155',
  },
  instantTag: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#64748b',
  },
  inputBoxWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 12,
  },
  leadingIcon: { fontSize: 16, marginRight: 8 },
  textInputInside: {
    flex: 1,
    fontFamily: theme.fonts.body,
    color: '#0f172a',
    paddingVertical: 12,
    fontSize: 14,
  },
  textInput: {
    fontFamily: theme.fonts.body,
    backgroundColor: '#f8fafc',
    color: '#0f172a',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  eduNoticeBox: {
    backgroundColor: '#eff6ff',
    borderRadius: 10,
    padding: 10,
    marginVertical: 10,
  },
  eduNoticeText: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#1e40af',
    lineHeight: 16,
  },
  primarySubmitBtn: {
    backgroundColor: '#1e3a8a',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
    shadowColor: '#1e3a8a',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  btnDisabled: { opacity: 0.7 },
  primarySubmitText: {
    fontFamily: theme.fonts.bodyBold,
    color: '#ffffff',
    fontSize: 15,
  },
  toggleRow: { marginTop: 14, alignItems: 'center' },
  toggleText: {
    fontFamily: theme.fonts.body,
    color: '#64748b',
    fontSize: 13,
  },
  toggleTextBold: {
    color: '#1e3a8a',
    fontFamily: theme.fonts.bodyBold,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 18,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#e2e8f0' },
  dividerText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 10,
    color: '#94a3b8',
    marginHorizontal: 10,
    letterSpacing: 0.5,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  googleIconG: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#ea4335',
    marginRight: 10,
  },
  googleButtonText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 13,
    color: '#1e293b',
  },
  whyVerifyCard: {
    backgroundColor: '#eff6ff',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#dbeafe',
    marginBottom: 18,
  },
  whyVerifyTitle: {
    fontFamily: theme.fonts.headingMedium,
    fontSize: 15,
    color: '#1e3a8a',
    marginBottom: 12,
  },
  whyItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  checkIcon: {
    color: '#10b981',
    fontSize: 14,
    fontWeight: 'bold',
    marginRight: 8,
    marginTop: 2,
  },
  whyTextWrap: { flex: 1 },
  whyItemHeading: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: 12,
    color: '#0f172a',
  },
  whyItemDesc: {
    fontFamily: theme.fonts.body,
    fontSize: 12,
    color: '#475569',
    marginTop: 1,
    lineHeight: 16,
  },
  statsFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  statFooterBox: { alignItems: 'center' },
  statFooterVal: {
    fontFamily: theme.fonts.heading,
    fontSize: 18,
    color: '#1e3a8a',
  },
  statFooterLabel: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  legalDisclaimer: {
    fontFamily: theme.fonts.body,
    fontSize: 11,
    color: '#94a3b8',
    textAlign: 'center',
    lineHeight: 16,
    paddingHorizontal: 12,
  },
});
