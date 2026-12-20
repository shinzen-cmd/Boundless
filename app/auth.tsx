import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  StyleSheet,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from '../utils/storage';
import { router, useLocalSearchParams } from 'expo-router';
import { Heart, Copy, Check, ArrowRight, UserCheck, ShieldCheck, RefreshCw } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import KeyboardAvoidingAnimatedView from '../components/KeyboardAvoidingAnimatedView';
import {
  apiRegister,
  apiPair,
  apiRotatePairingCode,
  apiUpdateProfile,
  ensureUserIdentityKey,
} from '../lib/supabase/api';
import { formatAppError } from '../lib/errors';
import { supabase } from '../lib/supabase/client';
import {
  notifySessionUpdated,
  registerForPushNotificationsAsync,
} from '../lib/notifications';
import { THEME } from '../constants/theme';
import { showToast } from '../components/ui/Toast';

WebBrowser.maybeCompleteAuthSession();

function GoogleLogo({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <Path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <Path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <Path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </Svg>
  );
}

export default function AuthScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ step?: string }>();
  const [step, setStep] = useState<'register' | 'pair'>(
    params.step === 'pair' ? 'pair' : 'register'
  );
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');

  const [pairingCodeInput, setPairingCodeInput] = useState('');
  const [myCode, setMyCode] = useState('');
  const [userId, setUserId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);

  const completingRef = useRef(false);
  const handlingUrlRef = useRef(false);

  const reportError = useCallback((_title: string, err: any) => {
    const message = formatAppError(err, 'auth');
    showToast(message, 'error', 4200);
  }, []);

  const completeOAuthSession = useCallback(
    async (session: any) => {
      const authUser = session?.user;
      if (!authUser?.email || completingRef.current) return;
      completingRef.current = true;

      const cleanEmail = authUser.email.trim().toLowerCase();
      const displayName =
        authUser.user_metadata?.full_name ||
        authUser.user_metadata?.name ||
        cleanEmail.split('@')[0];
      const avatarUrl =
        authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || null;

      setGoogleLoading(true);
      try {
        let user = await apiRegister(displayName, cleanEmail);
        if (avatarUrl && !user.avatar_url) {
          user = await apiUpdateProfile(user.id, { avatar_url: avatarUrl });
        }
        await ensureUserIdentityKey(user.id).catch(() => {});
        await SecureStore.setItemAsync('couple_app_user', JSON.stringify(user));
        registerForPushNotificationsAsync(user.id).catch(() => {});
        notifySessionUpdated();

        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.history.replaceState({}, '', '/auth');
        }

        setUserId(user.id);
        setMyCode(user.pairing_code);
        showToast('Signed in with Google', 'success');

        if (user.partner_id) {
          router.replace('/(tabs)/home' as any);
        } else {
          setStep('pair');
        }
      } catch (err: any) {
        completingRef.current = false;
        reportError('Google Sign-In Error', err);
      } finally {
        setGoogleLoading(false);
      }
    },
    [reportError]
  );

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const errDesc =
        searchParams.get('error_description') ||
        hashParams.get('error_description') ||
        searchParams.get('error') ||
        hashParams.get('error');

      if (errDesc) {
        const decoded = decodeURIComponent(errDesc.replace(/\+/g, ' '));
        showToast(formatAppError(decoded, 'auth'), 'error', 4000);
        window.history.replaceState({}, '', '/auth');
      }
    }

    const checkUser = async () => {
      const stored = await SecureStore.getItemAsync('couple_app_user');
      if (stored) {
        let user: any = null;
        try {
          user = JSON.parse(stored);
        } catch {
          user = null;
        }

        if (!user || user.id === 'demo-user-1') {
          await SecureStore.deleteItemAsync('couple_app_user').catch(() => {});
        } else {
          setUserId(user.id);
          setMyCode(user.pairing_code);
          if (params.step === 'pair') {
            setStep('pair');
          } else if (user.partner_id) {
            router.replace('/(tabs)/home' as any);
          } else {
            setStep('pair');
          }
          return;
        }
      }

      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        await completeOAuthSession(data.session);
      }
    };
    checkUser();

    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session?.user) {
        completeOAuthSession(session);
      }
    });

    return () => {
      authSub.subscription.unsubscribe();
    };
  }, [params.step, completeOAuthSession]);

  const handleOAuthCallbackUrl = useCallback(
    async (callbackUrl: string) => {
      if (handlingUrlRef.current || completingRef.current) return;
      handlingUrlRef.current = true;
      try {
        const parsedUrl = new URL(callbackUrl);
        const hashParams = new URLSearchParams(parsedUrl.hash.replace(/^#/, ''));
        const errDesc =
          parsedUrl.searchParams.get('error_description') ||
          hashParams.get('error_description') ||
          parsedUrl.searchParams.get('error') ||
          hashParams.get('error');

        if (errDesc) {
          throw new Error(decodeURIComponent(errDesc.replace(/\+/g, ' ')));
        }

        const code = parsedUrl.searchParams.get('code');
        const access_token =
          hashParams.get('access_token') || parsedUrl.searchParams.get('access_token');
        const refresh_token =
          hashParams.get('refresh_token') || parsedUrl.searchParams.get('refresh_token');

        if (code) {
          const { data: sessionData, error: exErr } =
            await supabase.auth.exchangeCodeForSession(code);
          if (exErr) throw exErr;
          if (sessionData.session) {
            await completeOAuthSession(sessionData.session);
          }
        } else if (access_token && refresh_token) {
          const { data: sessionData, error: sessErr } = await supabase.auth.setSession({
            access_token,
            refresh_token,
          });
          if (sessErr) throw sessErr;
          if (sessionData.session) {
            await completeOAuthSession(sessionData.session);
          }
        }
      } catch (err: any) {
        reportError('Sign-In Error', err);
      } finally {
        handlingUrlRef.current = false;
      }
    },
    [completeOAuthSession, reportError]
  );

  useEffect(() => {
    if (Platform.OS === 'web') return;

    WebBrowser.warmUpAsync().catch(() => {});

    Linking.getInitialURL().then((initialUrl) => {
      if (
        initialUrl &&
        (initialUrl.includes('access_token=') ||
          initialUrl.includes('code=') ||
          initialUrl.includes('error='))
      ) {
        handleOAuthCallbackUrl(initialUrl);
      }
    });

    const sub = Linking.addEventListener('url', ({ url }) => {
      if (
        url &&
        (url.includes('access_token=') ||
          url.includes('code=') ||
          url.includes('error='))
      ) {
        handleOAuthCallbackUrl(url);
      }
    });

    return () => {
      sub.remove();
      WebBrowser.coolDownAsync().catch(() => {});
    };
  }, [handleOAuthCallbackUrl]);

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    try {
      if (Platform.OS === 'web') {
        const redirectTo =
          typeof window !== 'undefined' ? `${window.location.origin}/auth` : undefined;
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo,
            queryParams: { prompt: 'select_account' },
          },
        });
        if (error) throw error;
        return;
      }

      const isExpoGo =
        Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
      const redirectTo = isExpoGo ? Linking.createURL('auth') : 'boundless://auth';

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: true,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) throw error;
      if (!data?.url) throw new Error('Could not initialize Google Sign-In.');

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type === 'success' && result.url) {
        await handleOAuthCallbackUrl(result.url);
      } else if (result.type === 'cancel' || result.type === 'dismiss') {
        showToast('Sign-in cancelled', 'info');
      }
    } catch (error: any) {
      reportError('Google Sign-In', error);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleRegister = async () => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName) {
      showToast('Please enter your first name.', 'info');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          shouldCreateUser: true,
        },
      });

      if (error) {
        reportError('Verification Error', error);
        return;
      }

      router.push({
        pathname: '/verify' as any,
        params: { email: cleanEmail, name: cleanName },
      });
    } catch (error: any) {
      reportError('Registration Error', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePair = async () => {
    if (!pairingCodeInput.trim()) {
      showToast("Enter your partner's pairing code first.", 'info');
      return;
    }
    if (!userId) {
      showToast('Please sign in before pairing.', 'info');
      setStep('register');
      return;
    }

    setLoading(true);
    try {
      const updatedMe = await apiPair(userId, pairingCodeInput.trim());
      await SecureStore.setItemAsync('couple_app_user', JSON.stringify(updatedMe));
      notifySessionUpdated();
      showToast('Connected with partner', 'success');
      router.replace('/(tabs)/home' as any);
    } catch (error: any) {
      reportError('Pairing Error', error);
    } finally {
      setLoading(false);
    }
  };

  const copyMyCode = async () => {
    if (!myCode) return;
    await Clipboard.setStringAsync(myCode);
    setCopied(true);
    showToast('Pairing code copied', 'info');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRotateCode = async () => {
    if (!userId || rotating) return;
    setRotating(true);
    try {
      const { pairing_code } = await apiRotatePairingCode(userId);
      setMyCode(pairing_code);
      const stored = await SecureStore.getItemAsync('couple_app_user');
      if (stored) {
        const parsed = JSON.parse(stored);
        await SecureStore.setItemAsync(
          'couple_app_user',
          JSON.stringify({ ...parsed, pairing_code })
        );
      }
      showToast('New pairing code generated', 'info');
    } catch (err: any) {
      reportError('Code Rotation Failed', err);
    } finally {
      setRotating(false);
    }
  };

  const skipPairingForNow = () => {
    router.replace('/(tabs)/home' as any);
  };

  return (
    <KeyboardAvoidingAnimatedView style={styles.screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: insets.top + 32,
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 28,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={styles.brandHalo}>
            <LinearGradient
              colors={THEME.gradients.velvet}
              style={styles.brandMark}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Heart size={22} color="#FFFFFF" fill="#FFFFFF" strokeWidth={1.8} />
            </LinearGradient>
          </View>
          <Text style={styles.appTitle}>Boundless</Text>
          <Text style={styles.appTagline}>A quiet, private place built for two</Text>
        </View>

        {step === 'register' && (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>Sign in</Text>
            <Text style={styles.formSubtitle}>
              Continue with Google or verify with your email address.
            </Text>

            <TouchableOpacity
              style={styles.googleButton}
              onPress={handleGoogleSignIn}
              disabled={googleLoading || loading}
              activeOpacity={0.85}
            >
              {googleLoading ? (
                <ActivityIndicator color={THEME.colors.ink} />
              ) : (
                <View style={styles.btnRow}>
                  <GoogleLogo size={18} />
                  <Text style={styles.googleButtonText}>Continue with Google</Text>
                </View>
              )}
            </TouchableOpacity>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.dividerLine} />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>NAME</Text>
              <TextInput
                style={styles.input}
                placeholder="Your first name"
                placeholderTextColor={THEME.colors.inkMuted}
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>EMAIL</Text>
              <TextInput
                style={styles.input}
                placeholder="name@example.com"
                placeholderTextColor={THEME.colors.inkMuted}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleRegister}
              disabled={loading || googleLoading}
              activeOpacity={0.88}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <View style={styles.btnRow}>
                  <Text style={styles.primaryButtonText}>Continue</Text>
                  <ArrowRight size={17} color="#FFFFFF" />
                </View>
              )}
            </TouchableOpacity>

            <View style={styles.securityNote}>
              <UserCheck size={13} color={THEME.colors.inkMuted} />
              <Text style={styles.securityNoteText}>
                Verified by 6-digit email code
              </Text>
            </View>

            <View style={styles.legalFooter}>
              <Text style={styles.legalText}>By continuing, you agree to our </Text>
              <TouchableOpacity
                onPress={() => router.push('/terms' as any)}
                activeOpacity={0.7}
              >
                <Text style={styles.legalLink}>Terms</Text>
              </TouchableOpacity>
              <Text style={styles.legalText}> and </Text>
              <TouchableOpacity
                onPress={() => router.push('/privacy' as any)}
                activeOpacity={0.7}
              >
                <Text style={styles.legalLink}>Privacy Policy</Text>
              </TouchableOpacity>
              <Text style={styles.legalText}>.</Text>
            </View>
          </View>
        )}

        {step === 'pair' && (
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>Connect with your partner</Text>
            <Text style={styles.formSubtitle}>
              Share your code or enter theirs to link your accounts.
            </Text>

            <View style={styles.codeBox}>
              <Text style={styles.codeBoxLabel}>YOUR CODE</Text>
              <Text style={styles.codeText}>{myCode || '--------'}</Text>
              <View style={styles.codeActionsRow}>
                <TouchableOpacity
                  style={styles.copyButton}
                  onPress={copyMyCode}
                  activeOpacity={0.7}
                >
                  {copied ? (
                    <>
                      <Check size={14} color={THEME.colors.ink} />
                      <Text style={styles.copyButtonText}>Copied</Text>
                    </>
                  ) : (
                    <>
                      <Copy size={14} color={THEME.colors.ink} />
                      <Text style={styles.copyButtonText}>Copy code</Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.copyButton}
                  onPress={handleRotateCode}
                  disabled={rotating}
                  activeOpacity={0.7}
                >
                  {rotating ? (
                    <ActivityIndicator size="small" color={THEME.colors.ink} />
                  ) : (
                    <>
                      <RefreshCw size={13} color={THEME.colors.ink} />
                      <Text style={styles.copyButtonText}>Rotate</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.securityNote}>
              <ShieldCheck size={13} color={THEME.colors.inkMuted} />
              <Text style={styles.securityNoteText}>
                One-time cryptographic code · X25519 end-to-end encrypted
              </Text>
            </View>

            <View style={[styles.inputGroup, { marginTop: 18 }]}>
              <Text style={styles.label}>PARTNER CODE</Text>
              <TextInput
                style={[styles.input, styles.codeInput]}
                placeholder="XXXX-XXXX"
                placeholderTextColor={THEME.colors.inkMuted}
                value={pairingCodeInput}
                onChangeText={(t) => setPairingCodeInput(t.toUpperCase())}
                autoCapitalize="characters"
                maxLength={9}
              />
            </View>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handlePair}
              disabled={loading}
              activeOpacity={0.88}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>Connect</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={skipPairingForNow}
              activeOpacity={0.7}
            >
              <Text style={styles.secondaryButtonText}>Skip for now</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingAnimatedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: THEME.colors.bg,
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  brandHalo: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: THEME.colors.accentSoft,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  brandMark: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 28,
    fontWeight: '600',
    color: THEME.colors.ink,
    letterSpacing: -0.4,
  },
  appTagline: {
    fontSize: 13.5,
    color: THEME.colors.inkSecondary,
    marginTop: 4,
    textAlign: 'center',
    fontWeight: '500',
  },
  formCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 22,
    ...THEME.shadow.card,
  },
  formTitle: {
    fontSize: 19,
    fontWeight: '600',
    color: THEME.colors.ink,
    letterSpacing: -0.2,
  },
  formSubtitle: {
    fontSize: 13,
    color: THEME.colors.inkSecondary,
    marginTop: 4,
    marginBottom: 18,
    lineHeight: 19,
  },
  inputGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '600',
    color: THEME.colors.inkMuted,
    letterSpacing: 0.9,
    marginBottom: 6,
  },
  input: {
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14.5,
    color: THEME.colors.ink,
  },
  codeInput: {
    fontFamily: THEME.fonts.mono,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 3,
    textAlign: 'center',
  },
  codeBox: {
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.inner,
    padding: 18,
    alignItems: 'center',
  },
  codeBoxLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: THEME.colors.inkMuted,
    letterSpacing: 1,
  },
  codeText: {
    fontFamily: THEME.fonts.mono,
    fontSize: 24,
    fontWeight: '700',
    color: THEME.colors.ink,
    letterSpacing: 3,
    marginVertical: 8,
  },
  codeActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 7,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.pill,
  },
  copyButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginLeft: 6,
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  primaryButton: {
    backgroundColor: THEME.colors.brand,
    borderRadius: THEME.radii.pill,
    paddingVertical: 13.5,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '600',
  },
  googleButton: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.pill,
    paddingVertical: 12.5,
    alignItems: 'center',
  },
  googleButtonText: {
    color: THEME.colors.ink,
    fontSize: 14.5,
    fontWeight: '600',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 18,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: THEME.colors.border,
  },
  dividerText: {
    marginHorizontal: 12,
    fontSize: 12,
    color: THEME.colors.inkMuted,
    fontWeight: '500',
  },
  secondaryButton: {
    alignItems: 'center',
    paddingVertical: 13,
    marginTop: 4,
  },
  secondaryButtonText: {
    color: THEME.colors.inkSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 15,
    justifyContent: 'center',
  },
  securityNoteText: {
    fontSize: 11.5,
    color: THEME.colors.inkMuted,
  },
  legalFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
    paddingHorizontal: 8,
  },
  legalText: {
    fontSize: 11,
    color: THEME.colors.inkMuted,
    lineHeight: 16,
  },
  legalLink: {
    fontSize: 11,
    color: THEME.colors.ink,
    fontWeight: '600',
    textDecorationLine: 'underline',
    lineHeight: 16,
  },
});
