import React, { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../../lib/supabase'
import { getLanguageLabel } from '../../lib/i18n'

const COLUMNS = 'id, full_name, surname, first_name, title, gotra, address, phone, preferred_language, role, shakha, bio, languages, skills, experience_years, participation_count, is_verified, availability'
const ROLES = [{ value: 'brahma', label: 'Brahma' }, { value: 'rutwik', label: 'Rutwik' }, { value: 'scholar', label: 'Scholar' }]
const titleFor = (role) => ({ brahma: 'Brahma', rutwik: 'Rutwik', scholar: 'Vedic Scholar' }[role] || 'Purohit')

export default function ProfileScreen() {
  const [profile, setProfile] = useState(null)
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ full_name: '', role: 'rutwik', shakha: '', bio: '', languages: '', skills: '', experience_years: '', availability: 'available' })

  const loadProfile = useCallback(async () => {
    setLoading(true)
    const { data: { user: currentUser } } = await supabase.auth.getUser()
    setUser(currentUser)
    if (!currentUser) { setLoading(false); return }
    const { data, error } = await supabase.from('profiles').select(COLUMNS).eq('id', currentUser.id).maybeSingle()
    if (error) console.log('Profile error:', error.message)
    setProfile(data || null)
    if (data) setForm({ full_name: data.full_name || '', role: data.role || 'rutwik', shakha: data.shakha || '', bio: data.bio || '', languages: (data.languages || []).join(', '), skills: (data.skills || []).join(', '), experience_years: String(data.experience_years || ''), availability: data.availability || 'available' })
    setLoading(false)
  }, [])

  useEffect(() => { loadProfile() }, [loadProfile])
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const makeList = (value) => value.split(',').map((item) => item.trim()).filter(Boolean)

  const save = async () => {
    if (!form.full_name.trim()) { Alert.alert('Name required', 'Please add your full name.'); return }
    try {
      const { error } = await supabase.from('profiles').upsert({ id: user.id, full_name: form.full_name.trim(), role: form.role, shakha: form.shakha.trim() || null, bio: form.bio.trim() || null, languages: makeList(form.languages), skills: makeList(form.skills), experience_years: Number(form.experience_years) || 0, availability: form.availability }, { onConflict: 'id' })
      if (error) throw error
      setEditing(false); loadProfile()
    } catch (error) { Alert.alert('Could not save profile', error.message) }
  }

  const handleSignOut = () => {
    Alert.alert('Sign out', 'Are you sure you want to sign out of Satkosha?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.auth.signOut()
          if (error) Alert.alert('Could not sign out', error.message)
        },
      },
    ])
  }

  if (loading) return <SafeAreaView style={styles.center} edges={['top']}><ActivityIndicator size="large" color="#B85C2E" /></SafeAreaView>
  if (!user) return <SafeAreaView style={styles.center} edges={['top']}><Ionicons name="lock-closed-outline" size={38} color="#B85C2E" /><Text style={styles.emptyTitle}>Sign in to build your Purohit profile</Text><Text style={styles.emptyText}>Your professional profile is linked securely to your Satkosha account.</Text></SafeAreaView>
  if (editing || !profile) return <SafeAreaView style={styles.screen} edges={['top']}><StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" /><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"><Text style={styles.header}>{profile ? 'Edit Purohit profile' : 'Create your Purohit profile'}</Text><Text style={styles.intro}>This is your professional presence in Satkosha—like a LinkedIn profile for Vedic professionals.</Text><Field label="Full name" value={form.full_name} onChangeText={(v) => update('full_name', v)} placeholder="Your name" /><Text style={styles.label}>Professional role</Text><View style={styles.options}>{ROLES.map((option) => <Chip key={option.value} label={option.label} active={form.role === option.value} onPress={() => update('role', option.value)} />)}</View><Field label="Shakha / tradition" value={form.shakha} onChangeText={(v) => update('shakha', v)} placeholder="e.g. Taittiriya Krishna Yajurveda" /><Field label="About your practice" value={form.bio} onChangeText={(v) => update('bio', v)} placeholder="Describe the pujas, samskaras, and traditions you serve." multiline /><Field label="Languages" value={form.languages} onChangeText={(v) => update('languages', v)} placeholder="Sanskrit, Telugu, English" help="Separate languages with commas." /><Field label="Ceremonies and specialties" value={form.skills} onChangeText={(v) => update('skills', v)} placeholder="Vivaham, Griha Pravesh, Upanayanam" help="Separate specialties with commas." /><Field label="Years of experience" value={form.experience_years} onChangeText={(v) => update('experience_years', v)} placeholder="e.g. 12" keyboardType="number-pad" /><Text style={styles.label}>Availability</Text><View style={styles.options}><Chip label="Available" active={form.availability === 'available'} onPress={() => update('availability', 'available')} /><Chip label="Unavailable" active={form.availability === 'busy'} onPress={() => update('availability', 'busy')} /></View><TouchableOpacity style={styles.saveButton} onPress={save}><Text style={styles.saveText}>Save professional profile</Text></TouchableOpacity>{profile ? <TouchableOpacity style={styles.cancelButton} onPress={() => { setEditing(false); loadProfile() }}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity> : null}<TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}><Ionicons name="log-out-outline" size={18} color="#C0392B" /><Text style={styles.signOutText}>Sign Out</Text></TouchableOpacity></ScrollView></SafeAreaView>

  return <SafeAreaView style={styles.screen} edges={['top']}><StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" /><ScrollView contentContainerStyle={styles.content}><View style={styles.top}><Text style={styles.header}>My Purohit Profile</Text><TouchableOpacity onPress={() => setEditing(true)}><Ionicons name="create-outline" size={24} color="#B85C2E" /></TouchableOpacity></View><View style={styles.hero}><View style={styles.avatar}><Ionicons name="person" size={40} color="#B85C2E" /></View><View style={styles.nameRow}><Text style={styles.name}>{profile.full_name}</Text>{profile.is_verified ? <Ionicons name="checkmark-circle" size={20} color="#B85C2E" /> : null}</View><Text style={styles.role}>{titleFor(profile.role)}{profile.shakha ? ` · ${profile.shakha}` : ''}</Text><Text style={profile.availability === 'available' ? styles.available : styles.unavailable}>{profile.availability === 'available' ? '● Available for ceremonies' : '● Currently unavailable'}</Text><TouchableOpacity style={styles.editButton} onPress={() => setEditing(true)}><Text style={styles.editText}>Edit professional profile</Text></TouchableOpacity></View>{profile.bio ? <Section title="About"><Text style={styles.body}>{profile.bio}</Text></Section> : null}<View style={styles.stats}><Stat value={profile.experience_years || 0} label="Years experience" /><Stat value={profile.participation_count || 0} label="Ceremonies" /></View><Section title="Ceremonies and specialties"><Tags values={profile.skills} empty="Add the ceremonies and traditions you serve." /></Section><Section title="Languages"><Tags values={profile.languages} empty="Add the languages you speak." /></Section>{(profile.gotra || profile.phone || profile.address || profile.preferred_language) ? <Section title="Personal details">{profile.gotra ? <Text style={styles.body}>Gotra: {profile.gotra}</Text> : null}{profile.phone ? <Text style={styles.body}>Phone: {profile.phone}</Text> : null}{profile.address ? <Text style={styles.body}>Address: {profile.address}</Text> : null}{profile.preferred_language ? <Text style={styles.body}>App language: {getLanguageLabel(profile.preferred_language)}</Text> : null}</Section> : null}<TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}><Ionicons name="log-out-outline" size={18} color="#C0392B" /><Text style={styles.signOutText}>Sign Out</Text></TouchableOpacity></ScrollView></SafeAreaView>
}

function Field({ label, help, multiline, ...props }) { return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput style={[styles.input, multiline && styles.multiline]} placeholderTextColor="#A79A8F" multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'} {...props} />{help ? <Text style={styles.help}>{help}</Text> : null}</View> }
function Chip({ label, active, onPress }) { return <TouchableOpacity style={[styles.chip, active && styles.chipActive]} onPress={onPress}><Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text></TouchableOpacity> }
function Section({ title, children }) { return <View style={styles.section}><Text style={styles.sectionTitle}>{title}</Text>{children}</View> }
function Tags({ values = [], empty }) { return values.length ? <View style={styles.tags}>{values.map((value) => <Text key={value} style={styles.tag}>{value}</Text>)}</View> : <Text style={styles.muted}>{empty}</Text> }
function Stat({ value, label }) { return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View> }
const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: '#F7F1E8' }, center: { alignItems: 'center', backgroundColor: '#F7F1E8', flex: 1, justifyContent: 'center', padding: 32 }, content: { padding: 20, paddingBottom: 36 }, header: { color: '#2E2E2E', fontSize: 22, fontWeight: '700' }, top: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 18 }, intro: { color: '#76685A', fontSize: 14, lineHeight: 21, marginBottom: 22, marginTop: 8 }, field: { marginBottom: 18 }, label: { color: '#463C34', fontSize: 13, fontWeight: '700', marginBottom: 7 }, input: { backgroundColor: '#FFF', borderColor: '#E0CDB9', borderRadius: 11, borderWidth: 1, color: '#2E2E2E', fontSize: 15, minHeight: 48, paddingHorizontal: 13, paddingVertical: 11 }, multiline: { height: 106 }, help: { color: '#8B7F74', fontSize: 11, marginTop: 5 }, options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 }, chip: { backgroundColor: '#FFF', borderColor: '#E0CDB9', borderRadius: 20, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 8 }, chipActive: { backgroundColor: '#B85C2E', borderColor: '#B85C2E' }, chipText: { color: '#66584C', fontSize: 13, fontWeight: '600' }, chipTextActive: { color: '#FFF' }, saveButton: { alignItems: 'center', backgroundColor: '#B85C2E', borderRadius: 12, marginTop: 6, padding: 15 }, saveText: { color: '#FFF', fontSize: 15, fontWeight: '700' }, cancelButton: { alignItems: 'center', padding: 14 }, cancelText: { color: '#B85C2E', fontWeight: '700' }, hero: { alignItems: 'center', backgroundColor: '#FFF', borderColor: '#E8D5BC', borderRadius: 18, borderWidth: 1, padding: 24 }, avatar: { alignItems: 'center', backgroundColor: '#F5E6D3', borderRadius: 42, height: 84, justifyContent: 'center', width: 84 }, nameRow: { alignItems: 'center', flexDirection: 'row', gap: 5, marginTop: 13 }, name: { color: '#2E2E2E', fontSize: 22, fontWeight: '700' }, role: { color: '#76685A', fontSize: 14, marginTop: 5 }, available: { color: '#456B45', fontSize: 12, fontWeight: '700', marginTop: 12 }, unavailable: { color: '#9A5D42', fontSize: 12, fontWeight: '700', marginTop: 12 }, editButton: { borderColor: '#B85C2E', borderRadius: 10, borderWidth: 1, marginTop: 18, paddingHorizontal: 16, paddingVertical: 10 }, editText: { color: '#B85C2E', fontSize: 14, fontWeight: '700' }, section: { backgroundColor: '#FFF', borderColor: '#E8D5BC', borderRadius: 14, borderWidth: 1, marginTop: 14, padding: 16 }, sectionTitle: { color: '#2E2E2E', fontSize: 16, fontWeight: '700', marginBottom: 10 }, body: { color: '#544B43', fontSize: 14, lineHeight: 21 }, muted: { color: '#8B7F74', fontSize: 13 }, stats: { backgroundColor: '#FFF', borderColor: '#E8D5BC', borderRadius: 14, borderWidth: 1, flexDirection: 'row', marginTop: 14 }, stat: { alignItems: 'center', flex: 1, padding: 17 }, statValue: { color: '#B85C2E', fontSize: 22, fontWeight: '800' }, statLabel: { color: '#76685A', fontSize: 11, marginTop: 4, textAlign: 'center' }, tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, tag: { backgroundColor: '#F5E6D3', borderRadius: 16, color: '#754323', fontSize: 13, paddingHorizontal: 10, paddingVertical: 6 }, emptyTitle: { color: '#2E2E2E', fontSize: 21, fontWeight: '700', marginTop: 15, textAlign: 'center' }, emptyText: { color: '#76685A', fontSize: 14, lineHeight: 21, marginTop: 8, textAlign: 'center' }, signOutButton: { alignItems: 'center', backgroundColor: '#FFF', borderColor: '#EFCBBB', borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, justifyContent: 'center', marginTop: 22, paddingVertical: 14 }, signOutText: { color: '#C0392B', fontSize: 14, fontWeight: '700' } })
