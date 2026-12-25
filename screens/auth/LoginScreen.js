import React, { useState } from 'react'
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  StatusBar, Alert, KeyboardAvoidingView,
  Platform, ScrollView,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../../lib/supabase'
import { getLanguageLabel, getStrings } from '../../lib/i18n'

export default function LoginScreen({ navigation, language }) {
  const t = getStrings(language)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [resetting, setResetting] = useState(false)

  const handleAuth = async () => {
    setErrorMsg('')
    setSuccessMsg('')
    if (!email.trim() || !password.trim()) {
      setErrorMsg('Please enter email and password.')
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw error
    } catch (error) {
      setErrorMsg(error.message || 'Could not sign in.')
    } finally {
      setLoading(false)
    }
  }

  const handleForgotPassword = async () => {
    setErrorMsg('')
    setSuccessMsg('')
    if (!email.trim()) {
      setErrorMsg('Please enter your email address first, then tap Forgot password.')
      return
    }
    setResetting(true)
    try {
      const options =
        Platform.OS === 'web' && typeof window !== 'undefined'
          ? { redirectTo: window.location.origin }
          : undefined
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), options)
      if (error) throw error
      setSuccessMsg('Password reset link sent! Please check your email inbox (and spam folder).')
    } catch (error) {
      setErrorMsg(error.message || 'Could not send reset email.')
    } finally {
      setResetting(false)
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.langRow}>
            <TouchableOpacity
              style={styles.langPill}
              onPress={() => navigation.navigate('Language', { mode: 'change' })}
            >
              <Ionicons name="language-outline" size={16} color="#B85C2E" />
              <Text style={styles.langPillText}>{getLanguageLabel(language)}</Text>
            </TouchableOpacity>
          </View>

          {/* Logo / Brand */}
          <View style={styles.brandSection}>
            <View style={styles.logoCircle}>
              <Ionicons name="flame" size={40} color="#F7F1E8" />
            </View>
            <Text style={styles.brandName}>సత్కోశం</Text>
            <Text style={styles.brandSub}>Satkosha</Text>
            <Text style={styles.brandTagline}>Knowledge for Vedic Scholars</Text>
          </View>

          {/* Card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t.welcomeBack}</Text>
            <Text style={styles.cardSub}>{t.signInSub}</Text>

            {/* Email */}
            <Text style={styles.label}>{t.email}</Text>
            <View style={styles.inputBox}>
              <Ionicons name="mail-outline" size={18} color="#999" style={styles.inputIcon} />
              <TextInput
                placeholder={t.emailPlaceholder}
                placeholderTextColor="#BBB"
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {/* Password */}
            <Text style={styles.label}>{t.password}</Text>
            <View style={styles.inputBox}>
              <Ionicons name="lock-closed-outline" size={18} color="#999" style={styles.inputIcon} />
              <TextInput
                placeholder={t.passwordPlaceholder}
                placeholderTextColor="#BBB"
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color="#999"
                />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.forgotBtn}
              onPress={handleForgotPassword}
              disabled={resetting}
            >
              <Text style={styles.forgotText}>
                {resetting ? t.pleaseWait : t.forgotPassword}
              </Text>
            </TouchableOpacity>

            {errorMsg ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={18} color="#C0392B" />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : null}

            {successMsg ? (
              <View style={styles.successBox}>
                <Ionicons name="checkmark-circle" size={18} color="#2E6B4F" />
                <Text style={styles.successText}>{successMsg}</Text>
              </View>
            ) : null}

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.authBtn, loading && { opacity: 0.7 }]}
              onPress={handleAuth}
              disabled={loading}
            >
              <Text style={styles.authBtnText}>
                {loading ? t.pleaseWait : t.signIn}
              </Text>
            </TouchableOpacity>

            {/* Go to Sign Up page */}
            <TouchableOpacity
              style={styles.toggleBtn}
              onPress={() => navigation.navigate('SignUp')}
            >
              <Text style={styles.toggleText}>
                {t.dontHaveAccount}
                <Text style={styles.toggleLink}>{t.signUp}</Text>
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.footer}>
            By continuing, you agree to our Terms of Service
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F1E8' },
  container: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 40,
    alignItems: 'center',
  },
  langRow: {
    width: '100%',
    alignItems: 'flex-end',
    marginBottom: 12,
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E8D5BC',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  langPillText: { fontSize: 13, fontWeight: '600', color: '#2E2E2E' },
  brandSection: { alignItems: 'center', marginBottom: 36 },
  logoCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#B85C2E',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#B85C2E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  brandName: { fontSize: 28, fontWeight: '800', color: '#2E2E2E', letterSpacing: 1 },
  brandSub: { fontSize: 16, fontWeight: '600', color: '#B85C2E', marginTop: 2 },
  brandTagline: { fontSize: 13, color: '#888', marginTop: 6 },
  card: {
    width: '100%',
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#E8D5BC',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
    marginBottom: 20,
  },
  cardTitle: { fontSize: 22, fontWeight: '700', color: '#2E2E2E', marginBottom: 4 },
  cardSub: { fontSize: 14, color: '#888', marginBottom: 24 },
  label: { fontSize: 13, fontWeight: '600', color: '#555', marginBottom: 6 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F1E8',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E8D5BC',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, fontSize: 15, color: '#2E2E2E' },
  eyeBtn: { padding: 4 },
  forgotBtn: { alignSelf: 'flex-end', marginTop: -8, marginBottom: 14, paddingVertical: 4 },
  forgotText: { fontSize: 13, fontWeight: '600', color: '#B85C2E' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF2F0',
    borderWidth: 1,
    borderColor: '#EFCBBB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  errorText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#C0392B' },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EAF4EE',
    borderWidth: 1,
    borderColor: '#C5DFD0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  successText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#2E6B4F' },
  authBtn: {
    backgroundColor: '#B85C2E',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 16,
    shadowColor: '#B85C2E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  authBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  toggleBtn: { alignItems: 'center', paddingVertical: 4 },
  toggleText: { fontSize: 14, color: '#888' },
  toggleLink: { color: '#B85C2E', fontWeight: '700' },
  footer: { fontSize: 12, color: '#BBB', textAlign: 'center' },
})