import React, { useState } from 'react'
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { LANGUAGES, getStrings } from '../../lib/i18n'

export default function LanguageScreen({ navigation, route, currentLanguage, onSelectLanguage }) {
  const initialLang = currentLanguage || 'en'
  const [selected, setSelected] = useState(initialLang)
  const isChanging = route?.params?.mode === 'change'
  const t = getStrings(selected)

  const handleContinue = async () => {
    await onSelectLanguage(selected)
    if (isChanging) {
      navigation.goBack()
    } else {
      navigation.replace('SignUp')
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />

      {isChanging ? (
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="arrow-back" size={24} color="#2E2E2E" />
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>{t.changeLanguage}</Text>
          <View style={{ width: 24 }} />
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brandSection}>
          <View style={styles.logoCircle}>
            <Ionicons name="flame" size={38} color="#F7F1E8" />
          </View>
          <Text style={styles.brandName}>Satkosha</Text>
          <Text style={styles.heading}>{t.chooseLanguage}</Text>
          <Text style={styles.subheading}>{t.chooseLanguageSub}</Text>
        </View>

        <View style={styles.list}>
          {LANGUAGES.map((lang) => {
            const active = selected === lang.code
            return (
              <TouchableOpacity
                key={lang.code}
                style={[styles.card, active && styles.cardActive]}
                onPress={() => setSelected(lang.code)}
                activeOpacity={0.85}
              >
                <View style={styles.cardLeft}>
                  <Text style={[styles.nativeLabel, active && styles.nativeLabelActive]}>
                    {lang.nativeLabel}
                  </Text>
                  {lang.englishLabel !== lang.nativeLabel ? (
                    <Text style={styles.englishLabel}>{lang.englishLabel}</Text>
                  ) : null}
                </View>

                <Ionicons
                  name={active ? 'checkmark-circle' : 'ellipse-outline'}
                  size={24}
                  color={active ? '#B85C2E' : '#C9B8A3'}
                />
              </TouchableOpacity>
            )
          })}
        </View>

        <TouchableOpacity style={styles.continueBtn} onPress={handleContinue}>
          <Text style={styles.continueBtnText}>{t.continue}</Text>
          <Ionicons name="arrow-forward" size={18} color="#FFF" />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F1E8' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  topBarTitle: { fontSize: 17, fontWeight: '700', color: '#2E2E2E' },
  container: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 32,
    justifyContent: 'center',
  },
  brandSection: { alignItems: 'center', marginBottom: 32 },
  logoCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#B85C2E',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    shadowColor: '#B85C2E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
  },
  brandName: { fontSize: 18, fontWeight: '700', color: '#B85C2E', marginBottom: 14 },
  heading: { fontSize: 24, fontWeight: '800', color: '#2E2E2E', textAlign: 'center' },
  subheading: {
    fontSize: 14,
    color: '#7A6E5D',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  list: { gap: 12, marginBottom: 28 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF',
    borderWidth: 1.5,
    borderColor: '#E8D5BC',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  cardActive: {
    backgroundColor: '#FFF8F0',
    borderColor: '#B85C2E',
  },
  cardLeft: { flex: 1 },
  nativeLabel: { fontSize: 20, fontWeight: '700', color: '#2E2E2E' },
  nativeLabelActive: { color: '#B85C2E' },
  englishLabel: { fontSize: 13, color: '#7A6E5D', marginTop: 2 },
  continueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#B85C2E',
    paddingVertical: 16,
    borderRadius: 14,
    shadowColor: '#B85C2E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  continueBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
})
