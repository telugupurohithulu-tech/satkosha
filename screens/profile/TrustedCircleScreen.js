import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Linking,
  RefreshControl,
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
import { showAlert, showConfirm } from '../../lib/alert'

const sanitizePhone = (phone) => String(phone || '').replace(/[^\d+]/g, '')

const openCall = async (phone) => {
  const cleaned = sanitizePhone(phone)
  if (!cleaned) return
  try {
    await Linking.openURL(`tel:${cleaned}`)
  } catch (e) {
    showAlert('Could not open dialer', e?.message || 'Unable to start call.')
  }
}

const openWhatsApp = async (phone, name) => {
  let digits = String(phone || '').replace(/\D/g, '')
  if (!digits) return
  if (digits.length === 10) digits = `91${digits}`
  const url = `https://wa.me/${digits}?text=${encodeURIComponent(`Namaskaram ${name || ''}, contacting you via Satkosha.`)}`
  try {
    await Linking.openURL(url)
  } catch (e) {
    showAlert('Could not open WhatsApp', e?.message || 'Unable to open WhatsApp.')
  }
}

export default function TrustedCircleScreen({ navigation }) {
  const [userId, setUserId] = useState(null)
  const [members, setMembers] = useState([])
  const [searchText, setSearchText] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [addingId, setAddingId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const loadCircle = useCallback(async (isRefresh = false) => {
    try {
      if (!isRefresh) setLoading(true)
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      setUserId(user.id)

      const { data, error } = await supabase
        .from('trusted_circle')
        .select('id, rutwik_id, created_at, profiles:rutwik_id(id, full_name, shakha, experience_years, phone, gotra, is_verified)')
        .eq('brahma_id', user.id)
        .order('created_at', { ascending: false })
      if (error) throw error
      setMembers(data || [])
    } catch (e) {
      console.log('TrustedCircle load error:', e.message)
    } finally {
      if (!isRefresh) setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCircle(false)
  }, [loadCircle])

  const onRefresh = async () => {
    setRefreshing(true)
    await loadCircle(true)
    setRefreshing(false)
  }

  const handleSearch = async () => {
    const q = searchText.trim().replace(/[%_]/g, '')
    if (q.length < 2) {
      setSearchResults([])
      return
    }
    setSearching(true)
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, shakha, experience_years, phone, gotra, is_verified')
        .or(`full_name.ilike.%${q}%,phone.ilike.%${q}%`)
        .limit(10)
      if (error) throw error
      const memberIds = new Set(members.map((m) => m.rutwik_id))
      const filtered = (data || []).filter((p) => p.id !== userId && !memberIds.has(p.id))
      setSearchResults(filtered)
    } catch (e) {
      showAlert('Search failed', e?.message || 'Could not search profiles.')
    } finally {
      setSearching(false)
    }
  }

  const addMember = async (profile) => {
    if (!userId) return
    setAddingId(profile.id)
    try {
      const { data: myProfile } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', userId)
        .maybeSingle()

      if (!myProfile) {
        showAlert('Profile required', 'Please save your Purohit profile before adding members.')
        return
      }

      const { data, error } = await supabase
        .from('trusted_circle')
        .insert({ brahma_id: userId, rutwik_id: profile.id })
        .select('id, rutwik_id, created_at, profiles:rutwik_id(id, full_name, shakha, experience_years, phone, gotra, is_verified)')
        .single()
      if (error) throw error

      setMembers((prev) => [data, ...prev])
      setSearchResults((prev) => prev.filter((p) => p.id !== profile.id))
    } catch (e) {
      showAlert('Could not add member', e?.message || 'Please try again.')
    } finally {
      setAddingId(null)
    }
  }

  const removeMember = (item) => {
    const name = item.profiles?.full_name || 'this Rutwik'
    showConfirm('Remove from Close Circle', `Remove ${name}?`, async () => {
      const { error } = await supabase
        .from('trusted_circle')
        .delete()
        .eq('id', item.id)
      if (error) {
        showAlert('Could not remove', error.message)
        return
      }
      setMembers((prev) => prev.filter((m) => m.id !== item.id))
    }, 'Remove')
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={24} color="#2E2E2E" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Close Circle</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#B85C2E']} />
        }
      >
        <Text style={styles.intro}>
          Events sent to your Close Circle are shown to these Rutwiks first — regardless of distance — before opening publicly to nearby priests.
        </Text>

        {/* Search & add Rutwiks by name or phone */}
        <View style={styles.searchCard}>
          <Text style={styles.sectionLabel}>Add Rutwik to Close Circle</Text>
          <View style={styles.searchRow}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search by name or phone..."
              placeholderTextColor="#A89B89"
              value={searchText}
              onChangeText={setSearchText}
              onSubmitEditing={handleSearch}
              returnKeyType="search"
            />
            <TouchableOpacity style={styles.searchBtn} onPress={handleSearch} disabled={searching}>
              {searching ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Ionicons name="search" size={18} color="#FFF" />
              )}
            </TouchableOpacity>
          </View>

          {searchResults.map((p) => (
            <View key={p.id} style={styles.resultRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.resultName}>{p.full_name || 'Rutwik'}</Text>
                <Text style={styles.meta}>
                  {[p.shakha, p.phone].filter(Boolean).join(' · ') || 'Purohit'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.addBtn}
                onPress={() => addMember(p)}
                disabled={addingId === p.id}
              >
                {addingId === p.id ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.addBtnText}>Add</Text>
                )}
              </TouchableOpacity>
            </View>
          ))}
        </View>

        <Text style={styles.listHeading}>Your Close Circle ({members.length})</Text>

        {loading ? (
          <ActivityIndicator size="large" color="#B85C2E" style={{ marginTop: 24 }} />
        ) : members.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="star-outline" size={44} color="#C9AE8C" />
            <Text style={styles.emptyTitle}>No saved Rutwiks yet</Text>
            <Text style={styles.emptyText}>
              Search above by name or phone, or tap the star icon next to any applicant on your events.
            </Text>
          </View>
        ) : (
          members.map((item) => {
            const p = item.profiles || {}
            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <TouchableOpacity
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}
                    onPress={() => navigation.navigate('PublicProfile', { profileId: item.rutwik_id })}
                  >
                    <View style={styles.avatar}>
                      <Ionicons name="person" size={22} color="#B85C2E" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.nameRow}>
                        <Text style={styles.name}>{p.full_name || 'Rutwik'}</Text>
                        {p.is_verified ? (
                          <Ionicons name="checkmark-circle" size={16} color="#B85C2E" />
                        ) : null}
                      </View>
                      <Text style={styles.meta}>
                        {p.shakha || 'Shakha N/A'}
                        {p.experience_years ? ` · ${p.experience_years} yrs exp` : ''}
                      </Text>
                      {p.gotra ? <Text style={styles.meta}>Gotra: {p.gotra}</Text> : null}
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => removeMember(item)}>
                    <Ionicons name="trash-outline" size={20} color="#C0392B" />
                  </TouchableOpacity>
                </View>

                {p.phone ? (
                  <View style={styles.actions}>
                    <TouchableOpacity style={styles.actionBtn} onPress={() => openCall(p.phone)}>
                      <Ionicons name="call-outline" size={16} color="#7A4E2D" />
                      <Text style={styles.actionText}>Call</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => openWhatsApp(p.phone, p.full_name)}
                    >
                      <Ionicons name="logo-whatsapp" size={16} color="#2E6B4F" />
                      <Text style={[styles.actionText, { color: '#2E6B4F' }]}>WhatsApp</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            )
          })
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F1E8' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: '#E8D5BC',
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#2E2E2E' },
  content: { padding: 16, paddingBottom: 32, flexGrow: 1 },
  intro: { fontSize: 13, color: '#76685A', lineHeight: 19, marginBottom: 14 },
  searchCard: {
    backgroundColor: '#FFF', borderRadius: 14, borderWidth: 1, borderColor: '#E8D5BC',
    padding: 14, marginBottom: 18,
  },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#463C34', marginBottom: 8 },
  searchRow: { flexDirection: 'row', gap: 8 },
  searchInput: {
    flex: 1, backgroundColor: '#FDFAF6', borderWidth: 1, borderColor: '#E0CDB9',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#2E2E2E',
  },
  searchBtn: {
    width: 44, borderRadius: 10, backgroundColor: '#B85C2E',
    alignItems: 'center', justifyContent: 'center',
  },
  resultRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingTop: 12, marginTop: 12, borderTopWidth: 1, borderTopColor: '#F5EAE0',
  },
  resultName: { fontSize: 14, fontWeight: '700', color: '#2E2E2E' },
  addBtn: {
    backgroundColor: '#2E6B4F', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8,
  },
  addBtnText: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  listHeading: { fontSize: 15, fontWeight: '700', color: '#2E2E2E', marginBottom: 10 },
  emptyBox: { alignItems: 'center', paddingTop: 40, paddingHorizontal: 28 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: '#2E2E2E', marginTop: 12 },
  emptyText: { fontSize: 13, color: '#76685A', textAlign: 'center', lineHeight: 20, marginTop: 6 },
  card: {
    backgroundColor: '#FFF', borderRadius: 14, borderWidth: 1, borderColor: '#E8D5BC',
    padding: 15, marginBottom: 12,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  avatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: '#F5E6D3',
    justifyContent: 'center', alignItems: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { fontSize: 16, fontWeight: '700', color: '#2E2E2E' },
  meta: { fontSize: 12, color: '#76685A', marginTop: 2 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  actionBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 9, borderRadius: 9, backgroundColor: '#FDFAF6',
    borderWidth: 1, borderColor: '#E8D5BC',
  },
  actionText: { fontSize: 13, fontWeight: '700', color: '#7A4E2D' },
})
