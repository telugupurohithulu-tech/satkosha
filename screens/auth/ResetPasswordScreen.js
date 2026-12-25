import React, { useState } from 'react'
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../../lib/supabase'

export default function ResetPasswordScreen({ onComplete }) {
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState(null) // { type: 'error' | 'success', text: string }

  const handleUpdate = async () => {
    setFeedback(null)
    if (newPassword.length < 6) {
      setFeedback({ type: 'error', text: 'Password must be at least 6 characters.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'error', text: 'Passwords do not match.' })
      return
    }

    setLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error

      // Clean recovery hash from the browser URL so refreshing doesn't reopen this screen
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState({}, document.title, window.location.pathname)
      }

      setFeedback({ type: 'success', text: 'Password updated! Taking you into Satkosha...' })
      setTimeout(() => onComplete?.(), 900)
    } catch (error) {
      setFeedback({ type: 'error', text: error?.message || 'Could not update password.' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.brandSection}>
          <View style={styles.logoCircle}>
            <Ionicons name="key-outline" size={34} color="#F7F1E8" />
          </View>
          <Text style={styles.heading}>Set New Password</Text>
          <Text style={styles.subheading}>Choose a new password for your Satkosha account</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>New Password</Text>
          <View style={styles.inputBox}>
            <Ionicons name="lock-closed-outline" size={18} color="#999" style={{ marginRight: 10 }} />
            <TextInput
              placeholder="Minimum 6 characters"
              placeholderTextColor="#B0A294"
              style={styles.input}
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
              <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color="#999" />
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Confirm Password</Text>
          <View style={styles.inputBox}>
            <Ionicons name="lock-closed-outline" size={18} color="#999" style={{ marginRight: 10 }} />
            <TextInput
              placeholder="Re-enter new password"
              placeholderTextColor="#B0A294"
              style={styles.input}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
            />
          </View>

          {feedback ? (
            <View
              style={[
                styles.feedbackBox,
                feedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError,
              ]}
            >
              <Ionicons
                name={feedback.type === 'success' ? 'checkmark-circle' : 'alert-circle'}
                size={18}
                color={feedback.type === 'success' ? '#2E6B4F' : '#C0392B'}
              />
              <Text
                style={[
                  styles.feedbackText,
                  feedback.type === 'success' ? styles.feedbackTextSuccess : styles.feedbackTextError,
                ]}
              >
                {feedback.text}
              </Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.btn, loading && { opacity: 0.7 }]}
            onPress={handleUpdate}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.btnText}>Update Password</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancelBtn} onPress={() => onComplete?.()}>
            <Text style={styles.cancelText}>Skip for now</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F1E8' },
  container: { flexGrow: 1, padding: 24, justifyContent: 'center' },
  brandSection: { alignItems: 'center', marginBottom: 28 },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#B85C2E',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  heading: { fontSize: 24, fontWeight: '800', color: '#2E2E2E' },
  subheading: { fontSize: 14, color: '#7A6E5D', marginTop: 6, textAlign: 'center' },
  card: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E8D5BC',
    padding: 22,
  },
  label: { fontSize: 13, fontWeight: '600', color: '#463C34', marginBottom: 6 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F1E8',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E8D5BC',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  input: { flex: 1, fontSize: 15, color: '#2E2E2E' },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
    borderWidth: 1,
  },
  feedbackError: { backgroundColor: '#FFF2F0', borderColor: '#EFCBBB' },
  feedbackSuccess: { backgroundColor: '#EAF4EE', borderColor: '#C5DFD0' },
  feedbackText: { flex: 1, fontSize: 13, fontWeight: '600' },
  feedbackTextError: { color: '#C0392B' },
  feedbackTextSuccess: { color: '#2E6B4F' },
  btn: {
    backgroundColor: '#B85C2E',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 4,
  },
  btnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  cancelBtn: { alignItems: 'center', marginTop: 12, paddingVertical: 6 },
  cancelText: { fontSize: 13, fontWeight: '600', color: '#8B6D50' },
})
