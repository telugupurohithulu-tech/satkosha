import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  Modal,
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
import { TITLES, getLanguageLabel, getStrings } from '../../lib/i18n'
import { pickImage, uploadProfileMedia } from '../../lib/media'
import { showAlert, showConfirm } from '../../lib/alert'

const COLUMNS =
  'id, full_name, surname, first_name, title, designation, avatar_url, gotra, address, phone, preferred_language, role, shakha, bio, languages, skills, experience_years, participation_count, is_verified, availability'

const ROLES = [
  { value: 'brahma', label: 'Brahma' },
  { value: 'rutwik', label: 'Rutwik' },
  { value: 'scholar', label: 'Scholar' },
]

const titleFor = (role) => ({ brahma: 'Brahma', rutwik: 'Rutwik', scholar: 'Vedic Scholar' }[role] || 'Purohit')

const formatDisplayName = (p) => {
  if (!p) return 'Purohit'
  const built = [p.surname, p.first_name, p.title].filter(Boolean).join(' ').trim()
  return built || p.full_name || 'Purohit'
}

const timeAgo = (timestamp) => {
  if (!timestamp) return ''
  const diff = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000)
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

export default function ProfileScreen({ navigation, language }) {
  const t = getStrings(language)
  const [profile, setProfile] = useState(null)
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [editing, setEditing] = useState(false)
  const [activeTab, setActiveTab] = useState('feed') // 'feed' | 'about'
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  // Feed + stats
  const [feedItems, setFeedItems] = useState([])
  const [postCount, setPostCount] = useState(0)
  const [followersCount, setFollowersCount] = useState(0)
  const [followingCount, setFollowingCount] = useState(0)

  // New post composer
  const [postBody, setPostBody] = useState('')
  const [postImageAsset, setPostImageAsset] = useState(null)
  const [posting, setPosting] = useState(false)

  // Find people modal
  const [showFindModal, setShowFindModal] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [findResults, setFindResults] = useState([])
  const [finding, setFinding] = useState(false)

  // Edit profile form
  const [showTitleModal, setShowTitleModal] = useState(false)
  const [form, setForm] = useState({
    surname: '',
    first_name: '',
    title: '',
    designation: '',
    role: 'rutwik',
    shakha: '',
    gotra: '',
    phone: '',
    address: '',
    bio: '',
    languages: '',
    skills: '',
    experience_years: '',
    availability: 'available',
  })

  const loadProfile = useCallback(async (isRefresh = false) => {
    if (!isRefresh) setLoading(true)
    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser()
      setUser(currentUser)
      if (!currentUser) return

      const [
        { data: profData, error: profErr },
        { data: postsData },
        { data: eventsData },
        { count: fCount },
        { count: ingCount },
      ] = await Promise.all([
        supabase.from('profiles').select(COLUMNS).eq('id', currentUser.id).maybeSingle(),
        supabase
          .from('profile_posts')
          .select('id, body, image_url, created_at')
          .eq('author_id', currentUser.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('ritvik_events')
          .select('*')
          .eq('brahma_id', currentUser.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('following_id', currentUser.id),
        supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('follower_id', currentUser.id),
      ])

      if (profErr) console.log('Profile error:', profErr.message)
      setProfile(profData || null)
      setFollowersCount(fCount || 0)
      setFollowingCount(ingCount || 0)

      const postsList = (postsData || []).map((item) => ({
        kind: 'post',
        id: `post-${item.id}`,
        rawId: item.id,
        created_at: item.created_at,
        body: item.body,
        image_url: item.image_url,
      }))
      const eventsList = (eventsData || []).map((ev) => ({
        kind: 'event',
        id: `event-${ev.id}`,
        rawId: ev.id,
        created_at: ev.created_at || ev.event_date,
        event: ev,
      }))
      const merged = [...postsList, ...eventsList].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      setFeedItems(merged)
      setPostCount(postsList.length + eventsList.length)

      if (profData) {
        setForm({
          surname: profData.surname || '',
          first_name: profData.first_name || '',
          title: profData.title || '',
          designation: profData.designation || '',
          role: profData.role || 'rutwik',
          shakha: profData.shakha || '',
          gotra: profData.gotra || '',
          phone: profData.phone || '',
          address: profData.address || '',
          bio: profData.bio || '',
          languages: (Array.isArray(profData.languages) ? profData.languages : []).join(', '),
          skills: (Array.isArray(profData.skills) ? profData.skills : []).join(', '),
          experience_years: profData.experience_years ? String(profData.experience_years) : '',
          availability: profData.availability || 'available',
        })
      }
    } catch (e) {
      console.log('Load profile error:', e?.message)
    } finally {
      if (!isRefresh) setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadProfile(false)
  }, [loadProfile])

  const onRefresh = async () => {
    setRefreshing(true)
    await loadProfile(true)
    setRefreshing(false)
  }

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const makeList = (value) => value.split(',').map((item) => item.trim()).filter(Boolean)

  const handleUploadAvatar = async () => {
    if (!user?.id || !profile) {
      showAlert('Save profile first', 'Please save your profile details before uploading a photo.')
      return
    }
    const asset = await pickImage({ aspect: [1, 1], allowsEditing: true, quality: 0.75 })
    if (!asset) return

    setUploadingAvatar(true)
    try {
      const publicUrl = await uploadProfileMedia(user.id, asset, 'avatars')
      const { error } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', user.id)
      if (error) throw error
      setProfile((prev) => (prev ? { ...prev, avatar_url: publicUrl } : prev))
    } catch (e) {
      showAlert('Could not upload photo', e?.message || 'Please try again.')
    } finally {
      setUploadingAvatar(false)
    }
  }

  const handlePickPostImage = async () => {
    const asset = await pickImage({ aspect: [4, 3], allowsEditing: true, quality: 0.75 })
    if (asset) setPostImageAsset(asset)
  }

  const handleCreatePost = async () => {
    if (!user?.id || !profile) {
      showAlert('Save profile first', 'Please create your profile before posting.')
      return
    }
    if (!postBody.trim() && !postImageAsset) {
      showAlert('Empty post', 'Write something or attach a photo to post.')
      return
    }
    setPosting(true)
    try {
      let imageUrl = null
      if (postImageAsset) {
        imageUrl = await uploadProfileMedia(user.id, postImageAsset, 'posts')
      }
      const { error } = await supabase.from('profile_posts').insert({
        author_id: user.id,
        body: postBody.trim() || null,
        image_url: imageUrl,
      })
      if (error) throw error
      setPostBody('')
      setPostImageAsset(null)
      await loadProfile(true)
    } catch (e) {
      showAlert('Could not post', e?.message || 'Please try again.')
    } finally {
      setPosting(false)
    }
  }

  const handleDeletePost = (rawId) => {
    showConfirm('Delete post', 'Remove this post from your feed?', async () => {
      const { error } = await supabase.from('profile_posts').delete().eq('id', rawId)
      if (error) {
        showAlert('Could not delete post', error.message)
        return
      }
      await loadProfile(true)
    }, 'Delete')
  }

  const handleFindPeople = async () => {
    const q = findQuery.trim().replace(/[%_]/g, '')
    if (q.length < 2) {
      setFindResults([])
      return
    }
    setFinding(true)
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, surname, first_name, title, designation, avatar_url, shakha, is_verified')
        .or(`full_name.ilike.%${q}%,first_name.ilike.%${q}%,surname.ilike.%${q}%,designation.ilike.%${q}%,phone.ilike.%${q}%`)
        .limit(15)
      if (error) throw error
      setFindResults((data || []).filter((p) => p.id !== user?.id))
    } catch (e) {
      showAlert('Search failed', e?.message || 'Could not search profiles.')
    } finally {
      setFinding(false)
    }
  }

  const save = async () => {
    if (!form.first_name.trim()) {
      showAlert('Name required', 'Please add your name.')
      return
    }
    if (form.first_name.trim().length > 15) {
      showAlert('Name too long', 'Name (excluding surname and title) must be 15 letters or fewer.')
      return
    }

    const builtFullName = [form.surname.trim(), form.first_name.trim(), form.title]
      .filter(Boolean)
      .join(' ')

    try {
      const { error } = await supabase.from('profiles').upsert(
        {
          id: user.id,
          surname: form.surname.trim() || null,
          first_name: form.first_name.trim(),
          title: form.title || null,
          full_name: builtFullName || form.first_name.trim(),
          designation: form.designation.trim() || null,
          role: form.role,
          shakha: form.shakha.trim() || null,
          gotra: form.gotra.trim() || null,
          phone: form.phone.trim() || null,
          address: form.address.trim() || null,
          bio: form.bio.trim() || null,
          languages: makeList(form.languages),
          skills: makeList(form.skills),
          experience_years: Number(form.experience_years) || 0,
          availability: form.availability,
        },
        { onConflict: 'id' }
      )
      if (error) throw error
      setEditing(false)
      loadProfile(false)
    } catch (error) {
      showAlert('Could not save profile', error.message)
    }
  }

  const handleSignOut = () => {
    showConfirm('Sign out', 'Are you sure you want to sign out of Satkosha?', async () => {
      const { error } = await supabase.auth.signOut()
      if (error) showAlert('Could not sign out', error.message)
    }, 'Sign Out')
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.center} edges={['top']}>
        <ActivityIndicator size="large" color="#B85C2E" />
      </SafeAreaView>
    )
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.center} edges={['top']}>
        <Ionicons name="lock-closed-outline" size={38} color="#B85C2E" />
        <Text style={styles.emptyTitle}>Sign in to build your Purohit profile</Text>
        <Text style={styles.emptyText}>Your professional profile is linked securely to your Satkosha account.</Text>
      </SafeAreaView>
    )
  }

  if (editing || !profile) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.header}>{profile ? 'Edit Purohit profile' : 'Create your Purohit profile'}</Text>
          <Text style={styles.intro}>Your professional profile and feed in Satkosha.</Text>

          <Field
            label="Surname"
            value={form.surname}
            onChangeText={(v) => update('surname', v)}
            placeholder="e.g. Kothapalli"
          />

          <View style={styles.labelRow}>
            <Text style={styles.label}>Name * (max 15 letters)</Text>
            <Text style={styles.charCount}>{form.first_name.length}/15</Text>
          </View>
          <TextInput
            style={styles.input}
            value={form.first_name}
            onChangeText={(v) => update('first_name', v.slice(0, 15))}
            placeholder="e.g. Ramesh"
            placeholderTextColor="#A79A8F"
            maxLength={15}
          />
          <Text style={[styles.help, { marginTop: -12, marginBottom: 14 }]}>
            Limit applies only to your name (apart from surname and title).
          </Text>

          <Text style={styles.label}>Title (Sharma / Shastry / Acharya)</Text>
          <TouchableOpacity style={styles.dropdown} onPress={() => setShowTitleModal(true)}>
            <Text style={form.title ? styles.dropdownText : styles.dropdownPlaceholder}>
              {TITLES.find((i) => i.value === form.title)?.label || 'Select title'}
            </Text>
            <Ionicons name="chevron-down" size={20} color="#8B6D50" />
          </TouchableOpacity>

          <Field
            label="Designation"
            value={form.designation}
            onChangeText={(v) => update('designation', v)}
            placeholder="e.g. Veda Pandit, Smartha, Purohit"
          />

          <Text style={styles.label}>Professional role</Text>
          <View style={styles.options}>
            {ROLES.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                active={form.role === option.value}
                onPress={() => update('role', option.value)}
              />
            ))}
          </View>

          <Field label="Shakha / tradition" value={form.shakha} onChangeText={(v) => update('shakha', v)} placeholder="e.g. Taittiriya Krishna Yajurveda" />
          <Field label="Gotra" value={form.gotra} onChangeText={(v) => update('gotra', v)} placeholder="e.g. Bharadwaja" />
          <Field label="Phone number" value={form.phone} onChangeText={(v) => update('phone', v)} placeholder="e.g. 9876543210" keyboardType="phone-pad" />
          <Field label="Address" value={form.address} onChangeText={(v) => update('address', v)} placeholder="Street, area, city, state" multiline />
          <Field label="About your practice" value={form.bio} onChangeText={(v) => update('bio', v)} placeholder="Describe the pujas, samskaras, and traditions you serve." multiline />
          <Field label="Languages" value={form.languages} onChangeText={(v) => update('languages', v)} placeholder="Sanskrit, Telugu, English" help="Separate languages with commas." />
          <Field label="Ceremonies and specialties" value={form.skills} onChangeText={(v) => update('skills', v)} placeholder="Vivaham, Griha Pravesh, Upanayanam" help="Separate specialties with commas." />
          <Field label="Years of experience" value={form.experience_years} onChangeText={(v) => update('experience_years', v)} placeholder="e.g. 12" keyboardType="number-pad" />

          <Text style={styles.label}>Availability</Text>
          <View style={styles.options}>
            <Chip label="Available" active={form.availability === 'available'} onPress={() => update('availability', 'available')} />
            <Chip label="Unavailable" active={form.availability === 'busy'} onPress={() => update('availability', 'busy')} />
          </View>

          <TouchableOpacity style={styles.saveButton} onPress={save}>
            <Text style={styles.saveText}>Save professional profile</Text>
          </TouchableOpacity>
          {profile ? (
            <TouchableOpacity style={styles.cancelButton} onPress={() => { setEditing(false); loadProfile(false) }}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
            <Ionicons name="log-out-outline" size={18} color="#C0392B" />
            <Text style={styles.signOutText}>{t.signOut}</Text>
          </TouchableOpacity>
        </ScrollView>

        <Modal visible={showTitleModal} transparent animationType="slide" onRequestClose={() => setShowTitleModal(false)}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowTitleModal(false)}>
            <View style={styles.modalBox}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Select Title</Text>
                <TouchableOpacity onPress={() => setShowTitleModal(false)}>
                  <Ionicons name="close" size={24} color="#2E2E2E" />
                </TouchableOpacity>
              </View>
              {TITLES.map((item) => (
                <TouchableOpacity
                  key={item.value || 'none'}
                  style={[styles.modalOption, form.title === item.value && styles.modalOptionActive]}
                  onPress={() => { update('title', item.value); setShowTitleModal(false) }}
                >
                  <Text style={[styles.modalOptionText, form.title === item.value && styles.modalOptionTextActive]}>
                    {item.label}
                  </Text>
                  {form.title === item.value ? <Ionicons name="checkmark" size={20} color="#B85C2E" /> : null}
                </TouchableOpacity>
              ))}
            </View>
          </TouchableOpacity>
        </Modal>
      </SafeAreaView>
    )
  }

  const displayName = formatDisplayName(profile)

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#B85C2E']} />}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.top}>
          <Text style={styles.header}>My Profile</Text>
          <View style={styles.topActions}>
            <TouchableOpacity onPress={() => setShowFindModal(true)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="search-outline" size={23} color="#B85C2E" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setEditing(true)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="create-outline" size={24} color="#B85C2E" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Profile Hero */}
        <View style={styles.hero}>
          <TouchableOpacity style={styles.avatarWrap} onPress={handleUploadAvatar} disabled={uploadingAvatar}>
            {profile.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatar}>
                <Ionicons name="person" size={42} color="#B85C2E" />
              </View>
            )}
            <View style={styles.cameraBadge}>
              {uploadingAvatar ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Ionicons name="camera" size={14} color="#FFF" />
              )}
            </View>
          </TouchableOpacity>

          <View style={styles.nameRow}>
            <Text style={styles.name}>{displayName}</Text>
            {profile.is_verified ? <Ionicons name="checkmark-circle" size={19} color="#B85C2E" /> : null}
          </View>

          <Text style={styles.designationText}>
            {profile.designation || titleFor(profile.role)}
          </Text>
          {profile.shakha ? <Text style={styles.role}>{profile.shakha}</Text> : null}

          <Text style={profile.availability === 'available' ? styles.available : styles.unavailable}>
            {profile.availability === 'available' ? '● Available for ceremonies' : '● Currently unavailable'}
          </Text>

          <View style={styles.socialStats}>
            <Stat value={postCount} label="Posts" />
            <Stat value={followersCount} label="Followers" />
            <Stat value={followingCount} label="Following" />
          </View>

          <View style={styles.heroBtns}>
            <TouchableOpacity style={[styles.editButton, { flex: 1 }]} onPress={() => setEditing(true)}>
              <Text style={styles.editText}>Edit Profile</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.findButton, { flex: 1 }]} onPress={() => setShowFindModal(true)}>
              <Ionicons name="people-outline" size={16} color="#FFF" />
              <Text style={styles.findButtonText}>Find Purohits</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Sub Tabs: Feed | About & Settings */}
        <View style={styles.subTabs}>
          <TouchableOpacity
            style={[styles.subTab, activeTab === 'feed' && styles.subTabActive]}
            onPress={() => setActiveTab('feed')}
          >
            <Text style={[styles.subTabText, activeTab === 'feed' && styles.subTabTextActive]}>
              Feed ({postCount})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.subTab, activeTab === 'about' && styles.subTabActive]}
            onPress={() => setActiveTab('about')}
          >
            <Text style={[styles.subTabText, activeTab === 'about' && styles.subTabTextActive]}>
              About & Settings
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'feed' ? (
          <>
            {/* New Post Composer */}
            <View style={styles.composerCard}>
              <TextInput
                style={styles.composerInput}
                placeholder="Share an update, thought, or photo..."
                placeholderTextColor="#A79A8F"
                value={postBody}
                onChangeText={setPostBody}
                multiline
              />
              {postImageAsset?.uri ? (
                <View style={styles.previewImgWrap}>
                  <Image source={{ uri: postImageAsset.uri }} style={styles.previewImg} />
                  <TouchableOpacity
                    style={styles.removeImgBtn}
                    onPress={() => setPostImageAsset(null)}
                  >
                    <Ionicons name="close" size={16} color="#FFF" />
                  </TouchableOpacity>
                </View>
              ) : null}
              <View style={styles.composerActions}>
                <TouchableOpacity style={styles.photoBtn} onPress={handlePickPostImage}>
                  <Ionicons name="image-outline" size={18} color="#B85C2E" />
                  <Text style={styles.photoBtnText}>Photo</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.postBtn, posting && { opacity: 0.65 }]}
                  onPress={handleCreatePost}
                  disabled={posting}
                >
                  {posting ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={styles.postBtnText}>Post</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* Unified Feed: Posts + Posted Events */}
            {feedItems.length === 0 ? (
              <View style={styles.section}>
                <Text style={styles.muted}>No posts or events yet. Share your first update above!</Text>
              </View>
            ) : (
              feedItems.map((item) => {
                if (item.kind === 'event') {
                  const ev = item.event
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={styles.feedCard}
                      onPress={() => navigation.navigate('EventDetail', { event: ev })}
                      activeOpacity={0.85}
                    >
                      <View style={styles.feedHeader}>
                        <View style={styles.eventPill}>
                          <Ionicons name="calendar-outline" size={13} color="#B85C2E" />
                          <Text style={styles.eventPillText}>Posted Event</Text>
                        </View>
                        <Text style={styles.feedTime}>{timeAgo(item.created_at)}</Text>
                      </View>
                      <Text style={styles.eventFeedTitle}>{ev.title}</Text>
                      <Text style={styles.eventFeedMeta}>
                        {[ev.location_name, ev.shakha_required ? `Shakha: ${ev.shakha_required}` : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                      {ev.description ? (
                        <Text style={styles.feedBody} numberOfLines={3}>{ev.description}</Text>
                      ) : null}
                      <Text style={styles.viewEventLink}>View Event Details →</Text>
                    </TouchableOpacity>
                  )
                }

                return (
                  <View key={item.id} style={styles.feedCard}>
                    <View style={styles.feedHeader}>
                      <Text style={styles.feedAuthor}>{displayName}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Text style={styles.feedTime}>{timeAgo(item.created_at)}</Text>
                        <TouchableOpacity onPress={() => handleDeletePost(item.rawId)}>
                          <Ionicons name="trash-outline" size={16} color="#C0392B" />
                        </TouchableOpacity>
                      </View>
                    </View>
                    {item.body ? <Text style={styles.feedBody}>{item.body}</Text> : null}
                    {item.image_url ? (
                      <Image source={{ uri: item.image_url }} style={styles.feedImage} />
                    ) : null}
                  </View>
                )
              })
            )}
          </>
        ) : (
          <>
            {profile.bio ? (
              <Section title="About">
                <Text style={styles.body}>{profile.bio}</Text>
              </Section>
            ) : null}
            <View style={styles.stats}>
              <Stat value={profile.experience_years || 0} label="Years experience" />
              <Stat value={profile.participation_count || 0} label="Ceremonies" />
            </View>
            <Section title="Ceremonies and specialties">
              <Tags values={profile.skills} empty="Add the ceremonies and traditions you serve." />
            </Section>
            <Section title="Languages">
              <Tags values={profile.languages} empty="Add the languages you speak." />
            </Section>
            {(profile.gotra || profile.phone || profile.address || profile.preferred_language) ? (
              <Section title="Personal details">
                {profile.gotra ? <Text style={styles.body}>Gotra: {profile.gotra}</Text> : null}
                {profile.phone ? <Text style={styles.body}>Phone: {profile.phone}</Text> : null}
                {profile.address ? <Text style={styles.body}>Address: {profile.address}</Text> : null}
                {profile.preferred_language ? (
                  <Text style={styles.body}>App language: {getLanguageLabel(language || profile.preferred_language)}</Text>
                ) : null}
              </Section>
            ) : null}
            <Section title="Tools & Settings">
              <MenuRow icon="star-outline" label={t.trustedCircle} onPress={() => navigation.navigate('TrustedCircle')} />
              <MenuRow icon="notifications-outline" label={t.eventAlerts} onPress={() => navigation.navigate('NotificationPreferences')} />
              <MenuRow icon="language-outline" label={`${t.changeLanguage} (${getLanguageLabel(language || profile.preferred_language)})`} onPress={() => navigation.navigate('Language', { mode: 'change' })} isLast />
            </Section>
            <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
              <Ionicons name="log-out-outline" size={18} color="#C0392B" />
              <Text style={styles.signOutText}>{t.signOut}</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      {/* Find Purohits Modal */}
      <Modal visible={showFindModal} animationType="slide" onRequestClose={() => setShowFindModal(false)}>
        <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowFindModal(false)}>
              <Ionicons name="close" size={26} color="#2E2E2E" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Find Purohits</Text>
            <View style={{ width: 26 }} />
          </View>
          <View style={styles.searchBar}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search name, surname, designation, or phone..."
              placeholderTextColor="#A79A8F"
              value={findQuery}
              onChangeText={setFindQuery}
              onSubmitEditing={handleFindPeople}
              returnKeyType="search"
            />
            <TouchableOpacity style={styles.searchBtn} onPress={handleFindPeople} disabled={finding}>
              {finding ? <ActivityIndicator size="small" color="#FFF" /> : <Ionicons name="search" size={18} color="#FFF" />}
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16 }}>
            {findResults.length === 0 ? (
              <Text style={styles.muted}>Type at least 2 letters and tap search to find Purohits to follow.</Text>
            ) : (
              findResults.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={styles.personRow}
                  onPress={() => {
                    setShowFindModal(false)
                    navigation.navigate('PublicProfile', { profileId: p.id })
                  }}
                >
                  {p.avatar_url ? (
                    <Image source={{ uri: p.avatar_url }} style={styles.personAvatar} />
                  ) : (
                    <View style={[styles.personAvatar, styles.personAvatarFallback]}>
                      <Ionicons name="person" size={20} color="#B85C2E" />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.personName}>{formatDisplayName(p)}</Text>
                    <Text style={styles.personMeta}>
                      {[p.designation, p.shakha].filter(Boolean).join(' · ') || 'Purohit'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#B8A899" />
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  )
}

function Field({ label, help, multiline, ...props }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.multiline]}
        placeholderTextColor="#A79A8F"
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        {...props}
      />
      {help ? <Text style={styles.help}>{help}</Text> : null}
    </View>
  )
}
function Chip({ label, active, onPress }) {
  return (
    <TouchableOpacity style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  )
}
function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  )
}
function Tags({ values, empty }) {
  const list = Array.isArray(values) ? values : []
  return list.length ? (
    <View style={styles.tags}>
      {list.map((value, idx) => (
        <Text key={`${value}-${idx}`} style={styles.tag}>{value}</Text>
      ))}
    </View>
  ) : (
    <Text style={styles.muted}>{empty}</Text>
  )
}
function Stat({ value, label }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  )
}
function MenuRow({ icon, label, onPress, isLast }) {
  return (
    <TouchableOpacity style={[styles.menuRow, isLast && { borderBottomWidth: 0 }]} onPress={onPress}>
      <Ionicons name={icon} size={20} color="#B85C2E" />
      <Text style={styles.menuRowText}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color="#B8A899" />
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F1E8' },
  center: { alignItems: 'center', backgroundColor: '#F7F1E8', flex: 1, justifyContent: 'center', padding: 32 },
  content: { padding: 18, paddingBottom: 40 },
  header: { color: '#2E2E2E', fontSize: 22, fontWeight: '700' },
  top: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  intro: { color: '#76685A', fontSize: 14, lineHeight: 21, marginBottom: 18, marginTop: 6 },
  field: { marginBottom: 14 },
  label: { color: '#463C34', fontSize: 13, fontWeight: '700', marginBottom: 6 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  charCount: { fontSize: 11, color: '#8B6D50', fontWeight: '600', marginBottom: 6 },
  input: { backgroundColor: '#FFF', borderColor: '#E0CDB9', borderRadius: 11, borderWidth: 1, color: '#2E2E2E', fontSize: 15, minHeight: 46, paddingHorizontal: 13, paddingVertical: 10, marginBottom: 14 },
  multiline: { height: 96 },
  dropdown: { alignItems: 'center', backgroundColor: '#FFF', borderColor: '#E0CDB9', borderRadius: 11, borderWidth: 1, flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14, paddingHorizontal: 13, paddingVertical: 12 },
  dropdownText: { color: '#2E2E2E', fontSize: 15, fontWeight: '600' },
  dropdownPlaceholder: { color: '#A79A8F', fontSize: 15 },
  help: { color: '#8B7F74', fontSize: 11, marginTop: 4 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: { backgroundColor: '#FFF', borderColor: '#E0CDB9', borderRadius: 20, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 8 },
  chipActive: { backgroundColor: '#B85C2E', borderColor: '#B85C2E' },
  chipText: { color: '#66584C', fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: '#FFF' },
  saveButton: { alignItems: 'center', backgroundColor: '#B85C2E', borderRadius: 12, marginTop: 6, padding: 15 },
  saveText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  cancelButton: { alignItems: 'center', padding: 14 },
  cancelText: { color: '#B85C2E', fontWeight: '700' },
  hero: { alignItems: 'center', backgroundColor: '#FFF', borderColor: '#E8D5BC', borderRadius: 18, borderWidth: 1, padding: 20 },
  avatarWrap: { position: 'relative' },
  avatar: { alignItems: 'center', backgroundColor: '#F5E6D3', borderRadius: 46, height: 92, justifyContent: 'center', width: 92 },
  avatarImg: { borderRadius: 46, height: 92, width: 92, backgroundColor: '#F5E6D3' },
  cameraBadge: { position: 'absolute', bottom: 0, right: 0, width: 28, height: 28, borderRadius: 14, backgroundColor: '#B85C2E', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFF' },
  nameRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 5, marginTop: 12 },
  name: { color: '#2E2E2E', fontSize: 20, fontWeight: '800', textAlign: 'center' },
  designationText: { color: '#B85C2E', fontSize: 14, fontWeight: '700', marginTop: 4 },
  role: { color: '#76685A', fontSize: 13, marginTop: 2 },
  available: { color: '#456B45', fontSize: 12, fontWeight: '700', marginTop: 8 },
  unavailable: { color: '#9A5D42', fontSize: 12, fontWeight: '700', marginTop: 8 },
  socialStats: { flexDirection: 'row', width: '100%', borderTopWidth: 1, borderTopColor: '#F3EAE0', marginTop: 14, paddingTop: 10 },
  heroBtns: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 12 },
  editButton: { alignItems: 'center', borderColor: '#B85C2E', borderRadius: 10, borderWidth: 1, paddingVertical: 10 },
  editText: { color: '#B85C2E', fontSize: 13, fontWeight: '700' },
  findButton: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: '#B85C2E', borderRadius: 10, paddingVertical: 10 },
  findButtonText: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  subTabs: { flexDirection: 'row', backgroundColor: '#EDD9C0', borderRadius: 10, padding: 4, marginTop: 14, marginBottom: 14 },
  subTab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  subTabActive: { backgroundColor: '#FFF' },
  subTabText: { fontSize: 13, fontWeight: '600', color: '#76685A' },
  subTabTextActive: { color: '#B85C2E', fontWeight: '700' },
  composerCard: { backgroundColor: '#FFF', borderColor: '#E8D5BC', borderRadius: 14, borderWidth: 1, padding: 14, marginBottom: 14 },
  composerInput: { color: '#2E2E2E', fontSize: 14, minHeight: 60, textAlignVertical: 'top' },
  previewImgWrap: { position: 'relative', marginTop: 10 },
  previewImg: { width: '100%', height: 190, borderRadius: 10, backgroundColor: '#F5E6D3' },
  removeImgBtn: { position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  composerActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, borderTopWidth: 1, borderTopColor: '#F5EAE0', paddingTop: 10 },
  photoBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, backgroundColor: '#FBF3E7' },
  photoBtnText: { fontSize: 13, fontWeight: '700', color: '#B85C2E' },
  postBtn: { backgroundColor: '#B85C2E', paddingHorizontal: 22, paddingVertical: 9, borderRadius: 8, minWidth: 74, alignItems: 'center' },
  postBtnText: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  feedCard: { backgroundColor: '#FFF', borderColor: '#E8D5BC', borderRadius: 14, borderWidth: 1, padding: 14, marginBottom: 12 },
  feedHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  feedAuthor: { fontSize: 14, fontWeight: '700', color: '#2E2E2E' },
  feedTime: { fontSize: 11, color: '#8B7F74' },
  feedBody: { fontSize: 14, color: '#3E362F', lineHeight: 20, marginBottom: 8 },
  feedImage: { width: '100%', height: 220, borderRadius: 10, backgroundColor: '#F5E6D3', marginTop: 4 },
  eventPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F5E6D3', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  eventPillText: { fontSize: 11, fontWeight: '700', color: '#B85C2E' },
  eventFeedTitle: { fontSize: 16, fontWeight: '700', color: '#2E2E2E', marginBottom: 4 },
  eventFeedMeta: { fontSize: 12, color: '#76685A', marginBottom: 6 },
  viewEventLink: { fontSize: 13, fontWeight: '700', color: '#B85C2E', marginTop: 4 },
  section: { backgroundColor: '#FFF', borderColor: '#E8D5BC', borderRadius: 14, borderWidth: 1, marginBottom: 12, padding: 16 },
  sectionTitle: { color: '#2E2E2E', fontSize: 16, fontWeight: '700', marginBottom: 10 },
  body: { color: '#544B43', fontSize: 14, lineHeight: 21 },
  muted: { color: '#8B7F74', fontSize: 13 },
  stats: { backgroundColor: '#FFF', borderColor: '#E8D5BC', borderRadius: 14, borderWidth: 1, flexDirection: 'row', marginBottom: 12 },
  stat: { alignItems: 'center', flex: 1, paddingVertical: 8 },
  statValue: { color: '#B85C2E', fontSize: 20, fontWeight: '800' },
  statLabel: { color: '#76685A', fontSize: 11, marginTop: 2, textAlign: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  tag: { backgroundColor: '#F5E6D3', borderRadius: 16, color: '#754323', fontSize: 13, paddingHorizontal: 10, paddingVertical: 6 },
  menuRow: { alignItems: 'center', borderBottomColor: '#F5EAE0', borderBottomWidth: 1, flexDirection: 'row', gap: 12, paddingVertical: 13 },
  menuRowText: { color: '#2E2E2E', flex: 1, fontSize: 14, fontWeight: '600' },
  signOutButton: { alignItems: 'center', backgroundColor: '#FFF', borderColor: '#EFCBBB', borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, justifyContent: 'center', marginTop: 10, paddingVertical: 14 },
  signOutText: { color: '#C0392B', fontSize: 14, fontWeight: '700' },
  emptyTitle: { color: '#2E2E2E', fontSize: 20, fontWeight: '700', marginTop: 15, textAlign: 'center' },
  emptyText: { color: '#76685A', fontSize: 14, lineHeight: 21, marginTop: 8, textAlign: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingBottom: 24 },
  modalScreen: { flex: 1, backgroundColor: '#F7F1E8' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#E8D5BC' },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#2E2E2E' },
  modalOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#F5EAE0' },
  modalOptionActive: { backgroundColor: '#FFF8F0' },
  modalOptionText: { fontSize: 16, color: '#2E2E2E' },
  modalOptionTextActive: { color: '#B85C2E', fontWeight: '700' },
  searchBar: { flexDirection: 'row', gap: 8, padding: 16, paddingBottom: 6 },
  searchInput: { flex: 1, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E0CDB9', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#2E2E2E' },
  searchBtn: { width: 44, borderRadius: 10, backgroundColor: '#B85C2E', alignItems: 'center', justifyContent: 'center' },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E8D5BC', borderRadius: 12, padding: 12, marginBottom: 10 },
  personAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#F5E6D3' },
  personAvatarFallback: { alignItems: 'center', justifyContent: 'center' },
  personName: { fontSize: 15, fontWeight: '700', color: '#2E2E2E' },
  personMeta: { fontSize: 12, color: '#76685A', marginTop: 2 },
})
