import React, { useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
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
import { TITLES, getLanguageLabel, getStrings } from '../../lib/i18n'
import { showAlert } from '../../lib/alert'

export default function SignUpScreen({ navigation, language }) {
  const t = getStrings(language)

  const [surname, setSurname] = useState('')
  const [firstName, setFirstName] = useState('')
  const [title, setTitle] = useState('')
  const [showTitleModal, setShowTitleModal] = useState(false)
  const [designation, setDesignation] = useState('')
  const [gotra, setGotra] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState(null) // { type: 'error' | 'success', text: string }

  const fullNamePreview = [surname.trim(), firstName.trim(), title]
    .filter(Boolean)
    .join(' ')

  const selectedTitleLabel =
    TITLES.find((item) => item.value === title)?.label || t.selectTitle

  const handleSignUp = async () => {
    setFeedback(null)
    if (!surname.trim() || !firstName.trim()) {
      setFeedback({ type: 'error', text: 'Please enter both your surname and name.' })
      return
    }
    if (firstName.trim().length > 15) {
      setFeedback({ type: 'error', text: 'Name (without surname/title) must be 15 letters or fewer.' })
      return
    }
    if (!title) {
      setFeedback({ type: 'error', text: 'Please select a title (Sharma, Shastry, or Acharya).' })
      return
    }
    if (!phone.trim()) {
      setFeedback({ type: 'error', text: 'Please enter your phone number.' })
      return
    }
    if (!email.trim() || !password.trim()) {
      setFeedback({ type: 'error', text: 'Please enter your email and password.' })
      return
    }
    if (password.length < 6) {
      setFeedback({ type: 'error', text: 'Password must be at least 6 characters.' })
      return
    }

    const profileDetails = {
      surname: surname.trim(),
      first_name: firstName.trim(),
      title: title || null,
      full_name: fullNamePreview || firstName.trim(),
      designation: designation.trim() || null,
      gotra: gotra.trim() || null,
      phone: phone.trim(),
      address: address.trim() || null,
      preferred_language: language || 'en',
    }

    setLoading(true)
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: profileDetails,
        },
      })
      if (error) throw error

      // Supabase returns 200 with an empty identities array when the email
      // is already registered (with email confirmation enabled).
      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setFeedback({
          type: 'error',
          text: 'An account with this email already exists. Please sign in instead.',
        })
        return
      }

      // If email confirmation is disabled, we get an active session immediately
      // and can write the profiles row right away. If confirmation is enabled,
      // AppNavigator will automatically copy these details into profiles after login.
      if (data?.session?.user) {
        const { error: profileError } = await supabase
          .from('profiles')
          .upsert(
            {
              id: data.session.user.id,
              role: 'rutwik',
              ...profileDetails,
            },
            { onConflict: 'id' }
          )
        if (profileError) {
          console.log('Initial profile save error:', profileError.message)
        }
      } else {
        setFeedback({
          type: 'success',
          text: 'Account created! Please check your email to confirm your account, then sign in.',
        })
        showAlert(
          'Account created!',
          'Please check your email to confirm your account, then sign in.',
          () => navigation.navigate('Login')
        )
      }
    } catch (error) {
      const msg = error?.message || 'Could not create account.'
      const friendly = msg.toLowerCase().includes('phone')
        ? 'That phone number is already linked to another account.'
        : msg
      setFeedback({ type: 'error', text: friendly })
    } finally {
      setLoading(false)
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
          {/* Top bar with quick language switcher */}
          <View style={styles.topRow}>
            <Text style={styles.brand}>Satkosha</Text>
            <TouchableOpacity
              style={styles.langPill}
              onPress={() => navigation.navigate('Language', { mode: 'change' })}
            >
              <Ionicons name="language-outline" size={16} color="#B85C2E" />
              <Text style={styles.langPillText}>{getLanguageLabel(language)}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t.createAccount}</Text>
            <Text style={styles.cardSub}>{t.createAccountSub}</Text>

            {/* Surname */}
            <Text style={styles.label}>{t.surname} *</Text>
            <TextInput
              placeholder={t.surnamePlaceholder}
              placeholderTextColor="#B0A294"
              style={styles.input}
              value={surname}
              onChangeText={setSurname}
            />

            {/* Name (max 15 letters, excluding surname & title) */}
            <View style={styles.labelRow}>
              <Text style={styles.label}>{t.name} *</Text>
              <Text style={styles.charCount}>{firstName.length}/15</Text>
            </View>
            <TextInput
              placeholder={t.namePlaceholder}
              placeholderTextColor="#B0A294"
              style={styles.input}
              value={firstName}
              onChangeText={(v) => setFirstName(v.slice(0, 15))}
              maxLength={15}
            />
            <Text style={styles.helperText}>{t.nameLimitHint}</Text>

            {/* Title Dropdown: Sharma / Shastry / Acharya (required) */}
            <Text style={styles.label}>{t.title} *</Text>
            <TouchableOpacity
              style={styles.dropdown}
              onPress={() => setShowTitleModal(true)}
            >
              <Text style={title ? styles.dropdownText : styles.dropdownPlaceholder}>
                {selectedTitleLabel}
              </Text>
              <Ionicons name="chevron-down" size={20} color="#8B6D50" />
            </TouchableOpacity>

            {/* Live full name preview */}
            {fullNamePreview ? (
              <View style={styles.previewBox}>
                <Text style={styles.previewLabel}>{t.fullNamePreview}</Text>
                <Text style={styles.previewValue}>{fullNamePreview}</Text>
              </View>
            ) : null}

            {/* Designation */}
            <Text style={styles.label}>{t.designation}</Text>
            <TextInput
              placeholder={t.designationPlaceholder}
              placeholderTextColor="#B0A294"
              style={styles.input}
              value={designation}
              onChangeText={setDesignation}
            />

            {/* Gotra */}
            <Text style={styles.label}>{t.gotra}</Text>
            <TextInput
              placeholder={t.gotraPlaceholder}
              placeholderTextColor="#B0A294"
              style={styles.input}
              value={gotra}
              onChangeText={setGotra}
            />

            {/* Phone Number */}
            <Text style={styles.label}>{t.phone} *</Text>
            <TextInput
              placeholder={t.phonePlaceholder}
              placeholderTextColor="#B0A294"
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />

            {/* Address */}
            <Text style={styles.label}>{t.address}</Text>
            <TextInput
              placeholder={t.addressPlaceholder}
              placeholderTextColor="#B0A294"
              style={[styles.input, styles.multiline]}
              value={address}
              onChangeText={setAddress}
              multiline
              textAlignVertical="top"
            />

            <View style={styles.divider} />

            {/* Email */}
            <Text style={styles.label}>{t.email} *</Text>
            <View style={styles.iconInputBox}>
              <Ionicons name="mail-outline" size={18} color="#999" style={styles.inputIcon} />
              <TextInput
                placeholder={t.emailPlaceholder}
                placeholderTextColor="#B0A294"
                style={styles.iconInput}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {/* Password */}
            <Text style={styles.label}>{t.password} *</Text>
            <View style={styles.iconInputBox}>
              <Ionicons name="lock-closed-outline" size={18} color="#999" style={styles.inputIcon} />
              <TextInput
                placeholder={t.passwordPlaceholder}
                placeholderTextColor="#B0A294"
                style={styles.iconInput}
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

            {feedback ? (
              <View style={[styles.feedbackBox, feedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError]}>
                <Ionicons
                  name={feedback.type === 'success' ? 'checkmark-circle' : 'alert-circle'}
                  size={18}
                  color={feedback.type === 'success' ? '#2E6B4F' : '#C0392B'}
                />
                <Text style={[styles.feedbackText, feedback.type === 'success' ? styles.feedbackTextSuccess : styles.feedbackTextError]}>
                  {feedback.text}
                </Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[styles.submitBtn, loading && { opacity: 0.7 }]}
              onPress={handleSignUp}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.submitBtnText}>{t.signUp}</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.toggleBtn}
              onPress={() => navigation.navigate('Login')}
            >
              <Text style={styles.toggleText}>
                {t.alreadyHaveAccount}
                <Text style={styles.toggleLink}>{t.signIn}</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Title Dropdown Modal */}
      <Modal
        visible={showTitleModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowTitleModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowTitleModal(false)}
        >
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t.selectTitle}</Text>
              <TouchableOpacity onPress={() => setShowTitleModal(false)}>
                <Ionicons name="close" size={24} color="#2E2E2E" />
              </TouchableOpacity>
            </View>

            {TITLES.map((item) => {
              const active = title === item.value
              return (
                <TouchableOpacity
                  key={item.value || 'none'}
                  style={[styles.modalOption, active && styles.modalOptionActive]}
                  onPress={() => {
                    setTitle(item.value)
                    setShowTitleModal(false)
                  }}
                >
                  <Text style={[styles.modalOptionText, active && styles.modalOptionTextActive]}>
                    {item.label}
                  </Text>
                  {active ? <Ionicons name="checkmark" size={20} color="#B85C2E" /> : null}
                </TouchableOpacity>
              )
            })}
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F1E8' },
  container: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 36,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  brand: { fontSize: 22, fontWeight: '800', color: '#B85C2E' },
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
  card: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: '#E8D5BC',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  cardTitle: { fontSize: 22, fontWeight: '700', color: '#2E2E2E', marginBottom: 4 },
  cardSub: { fontSize: 14, color: '#7A6E5D', marginBottom: 20 },
  label: { fontSize: 13, fontWeight: '600', color: '#463C34', marginBottom: 6 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  charCount: { fontSize: 11, color: '#8B6D50', fontWeight: '600', marginBottom: 6 },
  helperText: { fontSize: 11, color: '#8B7F74', marginTop: -10, marginBottom: 12 },
  input: {
    backgroundColor: '#F7F1E8',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E8D5BC',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#2E2E2E',
    marginBottom: 14,
  },
  multiline: { minHeight: 78 },
  dropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F7F1E8',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E8D5BC',
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 14,
  },
  dropdownText: { fontSize: 15, color: '#2E2E2E', fontWeight: '600' },
  dropdownPlaceholder: { fontSize: 15, color: '#B0A294' },
  previewBox: {
    backgroundColor: '#FFF8F0',
    borderWidth: 1,
    borderColor: '#E8D5BC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: -6,
    marginBottom: 14,
  },
  previewLabel: { fontSize: 11, color: '#8B6D50', fontWeight: '600' },
  previewValue: { fontSize: 15, color: '#2E2E2E', fontWeight: '700', marginTop: 2 },
  divider: { height: 1, backgroundColor: '#F0E4D4', marginVertical: 10 },
  iconInputBox: {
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
  inputIcon: { marginRight: 10 },
  iconInput: { flex: 1, fontSize: 15, color: '#2E2E2E' },
  eyeBtn: { padding: 4 },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
    borderWidth: 1,
  },
  feedbackError: { backgroundColor: '#FFF2F0', borderColor: '#EFCBBB' },
  feedbackSuccess: { backgroundColor: '#EAF4EE', borderColor: '#C5DFD0' },
  feedbackText: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  feedbackTextError: { color: '#C0392B' },
  feedbackTextSuccess: { color: '#2E6B4F' },
  submitBtn: {
    backgroundColor: '#B85C2E',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    marginBottom: 14,
    shadowColor: '#B85C2E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  submitBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  toggleBtn: { alignItems: 'center', paddingVertical: 4 },
  toggleText: { fontSize: 14, color: '#7A6E5D' },
  toggleLink: { color: '#B85C2E', fontWeight: '700' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalBox: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingBottom: 28,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F0E4D4',
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#2E2E2E' },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F5EAE0',
  },
  modalOptionActive: { backgroundColor: '#FFF8F0' },
  modalOptionText: { fontSize: 16, color: '#2E2E2E' },
  modalOptionTextActive: { color: '#B85C2E', fontWeight: '700' },
})
