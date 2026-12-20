import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import * as SecureStore from '../utils/storage';
import { Mail, ArrowLeft, RotateCcw, CheckCircle2 } from 'lucide-react-native';
import { supabase } from '../lib/supabase/client';
import { apiRegister } from '../lib/supabase/api';
import { formatAppError } from '../lib/errors';
import {
  notifySessionUpdated,
  registerForPushNotificationsAsync,
} from '../lib/notifications';
import { THEME } from '../constants/theme';
import { showToast } from '../components/ui/Toast';

function isNetworkFailure(err: any): boolean {
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('network request failed') ||
    msg.includes('unable to resolve host') ||
    msg.includes('enotfound') ||
    msg.includes('getaddrinfo') ||
    msg.includes('network error') ||
    msg.includes('fetch failed')
  );
}

export default function VerifyScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ email: string; name?: string }>();
  const email = (params.email || '').trim().toLowerCase();
  const name = (params.name || '').trim();

  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [timer, setTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    let interval: any = null;
    if (timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => prev - 1);
      }, 1000);
    } else {
      setCanResend(true);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [timer]);

  const verifyWithFallback = async (token: string) => {
    const types: Array<'email' | 'signup' | 'magiclink'> = [
      'email',
      'signup',
      'magiclink',
    ];
    let lastError: any = null;

    for (const otpType of types) {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token,
        type: otpType,
      });

      if (!error && (data?.user || data?.session)) {
        return data;
      }

      lastError = error;
      if (error && isNetworkFailure(error)) {
        throw error;
      }
    }

    throw (
      lastError ||
      new Error('Invalid or expired 6-digit verification code.')
    );
  };

  const handleVerifyOtp = async (codeToVerify?: string) => {
    const token = (codeToVerify || otp).trim();
    if (token.length !== 6) {
      showToast('Enter the 6-digit verification code.', 'error');
      return;
    }
    if (!email) {
      showToast('No email found. Please sign in again.', 'error');
      router.replace('/auth' as any);
      return;
    }

    setLoading(true);
    try {
      await verifyWithFallback(token);

      const user = await apiRegister(name || email.split('@')[0], email);
      await SecureStore.setItemAsync('couple_app_user', JSON.stringify(user));

      registerForPushNotificationsAsync(user.id).catch(() => {});
      notifySessionUpdated();
      showToast('Email verified', 'success');

      if (user.partner_id) {
        router.replace('/(tabs)/home' as any);
      } else {
        router.replace({ pathname: '/auth' as any, params: { step: 'pair' } });
      }
    } catch (err: any) {
      showToast(formatAppError(err, 'auth'), 'error', 4000);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!canResend || resending) return;
    if (!email) {
      showToast('Missing email address.', 'error');
      return;
    }

    setResending(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: true,
        },
      });

      if (error) {
        throw error;
      }

      setTimer(60);
      setCanResend(false);
      setOtp('');
      showToast(`Code sent to ${email}`, 'info');
    } catch (err: any) {
      showToast(formatAppError(err, 'auth'), 'error', 4000);
    } finally {
      setResending(false);
    }
  };

  const handleOtpChange = (text: string) => {
    const cleaned = text.replace(/[^0-9]/g, '').slice(0, 6);
    setOtp(cleaned);
    if (cleaned.length === 6) {
      handleVerifyOtp(cleaned);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View
        style={[
          styles.container,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <TouchableOpacity
          style={[styles.backBtn, { top: insets.top + 14 }]}
          onPress={() => router.back()}
          activeOpacity={0.75}
        >
          <ArrowLeft size={19} color={THEME.colors.ink} />
        </TouchableOpacity>

        <View style={styles.header}>
          <View style={styles.iconBox}>
            <Mail size={22} color={THEME.colors.ink} strokeWidth={1.85} />
          </View>
          <Text style={styles.title}>Check your email</Text>
          <Text style={styles.subtitle}>
            Enter the 6-digit code sent to{'\n'}
            <Text style={styles.emailHighlight}>{email || 'your email'}</Text>
          </Text>
        </View>

        <View style={styles.card}>
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => inputRef.current?.focus()}
            style={styles.otpBoxesContainer}
          >
            {[0, 1, 2, 3, 4, 5].map((index) => {
              const digit = otp[index] || '';
              const isCurrent = otp.length === index;
              return (
                <View
                  key={index}
                  style={[
                    styles.otpBox,
                    digit ? styles.otpBoxFilled : null,
                    isCurrent ? styles.otpBoxFocused : null,
                  ]}
                >
                  <Text style={styles.otpText}>{digit}</Text>
                </View>
              );
            })}
          </TouchableOpacity>

          <TextInput
            ref={inputRef}
            value={otp}
            onChangeText={handleOtpChange}
            keyboardType="number-pad"
            maxLength={6}
            autoFocus
            style={styles.hiddenInput}
          />

          <TouchableOpacity
            style={[
              styles.verifyButton,
              (otp.length < 6 || loading) && styles.verifyButtonDisabled,
            ]}
            onPress={() => handleVerifyOtp()}
            disabled={otp.length < 6 || loading}
            activeOpacity={0.88}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <View style={styles.btnRow}>
                <CheckCircle2 size={16} color="#FFFFFF" />
                <Text style={styles.verifyButtonText}>Verify & continue</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.resendSection}>
          {canResend ? (
            <TouchableOpacity
              style={styles.resendBtn}
              onPress={handleResendOtp}
              disabled={resending}
              activeOpacity={0.7}
            >
              {resending ? (
                <ActivityIndicator size="small" color={THEME.colors.ink} />
              ) : (
                <View style={styles.resendRow}>
                  <RotateCcw size={14} color={THEME.colors.ink} />
                  <Text style={styles.resendText}>Resend code</Text>
                </View>
              )}
            </TouchableOpacity>
          ) : (
            <Text style={styles.cooldownText}>
              Resend available in <Text style={styles.timerBold}>{timer}s</Text>
            </Text>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: THEME.colors.bg,
  },
  container: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  backBtn: {
    position: 'absolute',
    left: 18,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontFamily: THEME.fonts.serif,
    fontSize: 25,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13.5,
    color: THEME.colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  emailHighlight: {
    color: THEME.colors.ink,
    fontWeight: '600',
  },
  card: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 20,
    ...THEME.shadow.card,
  },
  otpBoxesContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
    gap: 8,
  },
  otpBox: {
    flex: 1,
    height: 52,
    borderRadius: THEME.radii.control,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpBoxFilled: {
    borderColor: THEME.colors.ink,
    backgroundColor: THEME.colors.surface,
  },
  otpBoxFocused: {
    borderColor: THEME.colors.ink,
    borderWidth: 1.5,
  },
  otpText: {
    fontFamily: THEME.fonts.mono,
    fontSize: 21,
    fontWeight: '700',
    color: THEME.colors.ink,
  },
  hiddenInput: {
    position: 'absolute',
    opacity: 0,
    width: 1,
    height: 1,
  },
  verifyButton: {
    backgroundColor: THEME.colors.brand,
    borderRadius: THEME.radii.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  verifyButtonDisabled: {
    opacity: 0.45,
  },
  verifyButtonText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '600',
    marginLeft: 7,
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  resendSection: {
    marginTop: 22,
    alignItems: 'center',
  },
  resendBtn: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resendText: {
    color: THEME.colors.ink,
    fontSize: 13,
    fontWeight: '600',
  },
  cooldownText: {
    color: THEME.colors.inkMuted,
    fontSize: 13.5,
  },
  timerBold: {
    color: THEME.colors.ink,
    fontWeight: '600',
  },
});
