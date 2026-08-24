import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { describeError } from '@/services/database';
import { supabase } from '../../lib/supabase';

export default function AuthScreen() {
  const router = useRouter();
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit() {
    if (!email.trim() || password.length < 6) {
      setMessage('Enter an email and a password with at least 6 characters.');
      return;
    }

    setBusy(true);
    setMessage('');
    const result = isSignUp
      ? await supabase.auth.signUp({ email: email.trim(), password })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);

    if (result.error) {
      setMessage(describeError(result.error));
      return;
    }
    if (isSignUp && !result.data.session) {
      setMessage('Check your email to confirm your account, then sign in.');
      return;
    }
    router.replace('/');
  }

  return (
    <Screen scroll={false}>
      <View style={styles.container}>
        <View style={styles.heading}>
          <ThemedText type="title">Fearless Falcons</ThemedText>
          <ThemedText themeColor="textSecondary">Sign in to score and sync matches.</ThemedText>
        </View>

        <ThemedView type="backgroundElement" style={styles.form}>
          <ThemedText type="subtitle">{isSignUp ? 'Create account' : 'Welcome back'}</ThemedText>
          <TextInput
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="Email"
            placeholderTextColor={theme.textSecondary}
            style={[styles.input, { color: theme.text, borderColor: theme.border }]}
            value={email}
          />
          <TextInput
            autoCapitalize="none"
            autoComplete="password"
            onChangeText={setPassword}
            placeholder="Password"
            placeholderTextColor={theme.textSecondary}
            secureTextEntry
            style={[styles.input, { color: theme.text, borderColor: theme.border }]}
            value={password}
          />
          {message ? <ThemedText themeColor="textSecondary">{message}</ThemedText> : null}
          <Pressable
            disabled={busy}
            onPress={() => void submit()}
            style={[styles.primaryButton, { backgroundColor: theme.primary }, busy && styles.disabled]}>
            <ThemedText style={styles.buttonText}>{busy ? 'Please wait...' : isSignUp ? 'Create account' : 'Sign in'}</ThemedText>
          </Pressable>
          <Pressable onPress={() => setIsSignUp((value) => !value)}>
            <ThemedText themeColor="primary" style={styles.switchText}>
              {isSignUp ? 'Already have an account? Sign in' : 'New to ScorePad? Create an account'}
            </ThemedText>
          </Pressable>
        </ThemedView>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    paddingVertical: Spacing.four,
  },
  heading: {
    gap: Spacing.one,
    marginBottom: Spacing.four,
  },
  form: {
    gap: Spacing.three,
    padding: Spacing.four,
    borderRadius: 12,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    minHeight: 48,
    paddingHorizontal: Spacing.three,
  },
  primaryButton: {
    alignItems: 'center',
    borderRadius: 8,
    minHeight: 48,
    justifyContent: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  switchText: {
    textAlign: 'center',
  },
  disabled: {
    opacity: 0.6,
  },
});