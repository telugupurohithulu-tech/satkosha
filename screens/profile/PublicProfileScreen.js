import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../../lib/supabase'
import { showAlert } from '../../lib/alert'

const COLUMNS =
  'id, full_name, surname, first_name, title, designation, avatar_url, gotra, phone, role, shakha, bio, experience_years, is_verified, availability'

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

export default function PublicProfileScreen({ route, navigation }) {
  const { profileId } = route.params
  const [viewerId, setViewerId] = useState(null)
  const [profile, setProfile] = useState(null)
  const [posts, setPosts] = useState([])
  const [postedEvents, setPostedEvents] = useState([])
  const [activeTab, setActiveTab] = useState('feed') // 'feed' | 'events'
  const [followersCount, setFollowersCount] = useState(0)
  const [followingCount, setFollowingCount] = useState(0)
  const [isFollowing, setIsFollowing] = useState(false)
  const [followBusy, setFollowBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const loadData = useCallback(async (isRefresh = false) => {
    if (!isRefresh) setLoading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const uid = user?.id || null
      setViewerId(uid)

      const [
        { data: prof },
        { data: postsData },
        { data: eventsData },
        { count: fCount },
        { count: ingCount },
        followCheck,
      ] = await Promise.all([
        supabase.from('profiles').select(COLUMNS).eq('id', profileId).maybeSingle(),
        supabase
          .from('profile_posts')
          .select('id, body, image_url, created_at')
          .eq('author_id', profileId)
          .order('created_at', { ascending: false }),
        supabase
          .from('ritvik_events')
          .select('*')
          .eq('brahma_id', profileId)
          .order('created_at', { ascending: false }),
        supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('following_id', profileId),
        supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('follower_id', profileId),
        uid && uid !== profileId
          ? supabase
              .from('follows')
              .select('id')
              .eq('follower_id', uid)
              .eq('following_id', profileId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ])

      setProfile(prof || null)
      setFollowersCount(fCount || 0)
      setFollowingCount(ingCount || 0)
      setIsFollowing(Boolean(followCheck?.data))
      setPosts(postsData || [])
      setPostedEvents(eventsData || [])
    } catch (e) {
      console.log('PublicProfile load error:', e?.message)
    } finally {
      if (!isRefresh) setLoading(false)
    }
  }, [profileId])

  useEffect(() => {
    loadData(false)
  }, [loadData])

  const onRefresh = async () => {
    setRefreshing(true)
    await loadData(true)
    setRefreshing(false)
  }

  const handleToggleFollow = async () => {
    if (!viewerId || viewerId === profileId) return
    setFollowBusy(true)
    try {
      const { data: myProf } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', viewerId)
        .maybeSingle()
      if (!myProf) {
        showAlert('Create profile first', 'Save your own profile before following others.')
        return
      }

      if (isFollowing) {
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', viewerId)
          .eq('following_id', profileId)
        if (error) throw error
        setIsFollowing(false)
        setFollowersCount((c) => Math.max(0, c - 1))
      } else {
        const { error } = await supabase
          .from('follows')
          .insert({ follower_id: viewerId, following_id: profileId })
        if (error) throw error
        setIsFollowing(true)
        setFollowersCount((c) => c + 1)
      }
    } catch (e) {
      showAlert('Could not update follow', e?.message || 'Please try again.')
    } finally {
      setFollowBusy(false)
    }
  }

  const openCall = async (phone) => {
    const cleaned = String(phone || '').replace(/[^\d+]/g, '')
    if (cleaned) await Linking.openURL(`tel:${cleaned}`)
  }

  const openWhatsApp = async (phone, name) => {
    let digits = String(phone || '').replace(/\D/g, '')
    if (!digits) return
    if (digits.length === 10) digits = `91${digits}`
    await Linking.openURL(`https://wa.me/${digits}?text=${encodeURIComponent(`Namaskaram ${name || ''}, contacting you via Satkosha.`)}`)
  }

  const displayName = formatDisplayName(profile)

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Ionicons name="arrow-back" size={24} color="#2E2E2E" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{displayName}</Text>
        <View style={{ width: 24 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#B85C2E" />
        </View>
      ) : !profile ? (
        <View style={styles.center}>
          <Text style={styles.muted}>Profile not found.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#B85C2E']} />}
        >
          <View style={styles.hero}>
            {profile.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatar}>
                <Ionicons name="person" size={42} color="#B85C2E" />
              </View>
            )}
            <View style={styles.nameRow}>
              <Text style={styles.name}>{displayName}</Text>
              {profile.is_verified ? <Ionicons name="checkmark-circle" size={19} color="#B85C2E" /> : null}
            </View>
            {profile.designation ? (
              <Text style={styles.designation}>{profile.designation}</Text>
            ) : null}
            {profile.shakha || profile.experience_years > 0 ? (
              <Text style={styles.meta}>
                {[
                  profile.shakha,
                  profile.experience_years > 0 ? `${profile.experience_years} yrs experience` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            ) : null}
            {profile.gotra ? <Text style={styles.meta}>Gotra: {profile.gotra}</Text> : null}

            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{posts.length}</Text>
                <Text style={styles.statLbl}>Posts</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{postedEvents.length}</Text>
                <Text style={styles.statLbl}>Events</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{followersCount}</Text>
                <Text style={styles.statLbl}>Followers</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{followingCount}</Text>
                <Text style={styles.statLbl}>Following</Text>
              </View>
            </View>

            {viewerId && viewerId !== profileId ? (
              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={[styles.followBtn, isFollowing && styles.unfollowBtn]}
                  onPress={handleToggleFollow}
                  disabled={followBusy}
                >
                  {followBusy ? (
                    <ActivityIndicator size="small" color={isFollowing ? '#B85C2E' : '#FFF'} />
                  ) : (
                    <>
                      <Ionicons
                        name={isFollowing ? 'person-remove-outline' : 'person-add-outline'}
                        size={16}
                        color={isFollowing ? '#B85C2E' : '#FFF'}
                      />
                      <Text style={[styles.followBtnText, isFollowing && styles.unfollowBtnText]}>
                        {isFollowing ? 'Unfollow' : 'Follow'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                {profile.phone ? (
                  <>
                    <TouchableOpacity style={styles.iconBtn} onPress={() => openCall(profile.phone)}>
                      <Ionicons name="call-outline" size={18} color="#7A4E2D" />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.iconBtn} onPress={() => openWhatsApp(profile.phone, displayName)}>
                      <Ionicons name="logo-whatsapp" size={18} color="#2E6B4F" />
                    </TouchableOpacity>
                  </>
                ) : null}
              </View>
            ) : null}
          </View>

          {profile.bio ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>About</Text>
              <Text style={styles.body}>{profile.bio}</Text>
            </View>
          ) : null}

          <View style={styles.subTabs}>
            <TouchableOpacity
              style={[styles.subTab, activeTab === 'feed' && styles.subTabActive]}
              onPress={() => setActiveTab('feed')}
            >
              <Text style={[styles.subTabText, activeTab === 'feed' && styles.subTabTextActive]}>
                Posts ({posts.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.subTab, activeTab === 'events' && styles.subTabActive]}
              onPress={() => setActiveTab('events')}
            >
              <Text style={[styles.subTabText, activeTab === 'events' && styles.subTabTextActive]}>
                Posted Events ({postedEvents.length})
              </Text>
            </TouchableOpacity>
          </View>

          {activeTab === 'feed' ? (
            posts.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.muted}>No posts shared yet.</Text>
              </View>
            ) : (
              posts.map((item) => (
                <View key={item.id} style={styles.card}>
                  <View style={styles.feedTop}>
                    <Text style={styles.feedAuthor}>{displayName}</Text>
                    <Text style={styles.feedTime}>{timeAgo(item.created_at)}</Text>
                  </View>
                  {item.body ? <Text style={styles.body}>{item.body}</Text> : null}
                  {item.image_url ? (
                    <Image source={{ uri: item.image_url }} style={styles.feedImg} />
                  ) : null}
                </View>
              ))
            )
          ) : postedEvents.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>No events posted yet.</Text>
            </View>
          ) : (
            postedEvents.map((ev) => (
              <TouchableOpacity
                key={ev.id}
                style={styles.card}
                onPress={() => navigation.navigate('EventDetail', { event: ev })}
              >
                <View style={styles.feedTop}>
                  <View style={styles.eventPill}>
                    <Ionicons name="calendar-outline" size={13} color="#B85C2E" />
                    <Text style={styles.eventPillText}>{(ev.status || 'open').toUpperCase()}</Text>
                  </View>
                  <Text style={styles.feedTime}>{timeAgo(ev.created_at || ev.event_date)}</Text>
                </View>
                <Text style={styles.eventTitle}>{ev.title}</Text>
                {ev.location_name ? <Text style={styles.meta}>{ev.location_name}</Text> : null}
                <Text style={styles.linkText}>View Event →</Text>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F1E8' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#E8D5BC',
  },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: '#2E2E2E', textAlign: 'center', marginHorizontal: 10 },
  content: { padding: 16, paddingBottom: 36 },
  hero: { backgroundColor: '#FFF', borderRadius: 18, borderWidth: 1, borderColor: '#E8D5BC', padding: 20, alignItems: 'center', marginBottom: 14 },
  avatar: { width: 92, height: 92, borderRadius: 46, backgroundColor: '#F5E6D3', alignItems: 'center', justifyContent: 'center' },
  avatarImg: { width: 92, height: 92, borderRadius: 46, backgroundColor: '#F5E6D3' },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', gap: 5, marginTop: 12 },
  name: { fontSize: 20, fontWeight: '800', color: '#2E2E2E', textAlign: 'center' },
  designation: { fontSize: 14, fontWeight: '700', color: '#B85C2E', marginTop: 4 },
  meta: { fontSize: 12, color: '#76685A', marginTop: 3 },
  statsRow: { flexDirection: 'row', width: '100%', borderTopWidth: 1, borderTopColor: '#F3EAE0', marginTop: 14, paddingTop: 10 },
  statBox: { flex: 1, alignItems: 'center' },
  statNum: { fontSize: 19, fontWeight: '800', color: '#B85C2E' },
  statLbl: { fontSize: 11, color: '#76685A', marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 8, width: '100%', marginTop: 14 },
  followBtn: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: '#B85C2E', borderRadius: 10, paddingVertical: 11 },
  unfollowBtn: { backgroundColor: '#FFF', borderWidth: 1.5, borderColor: '#B85C2E' },
  followBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  unfollowBtnText: { color: '#B85C2E' },
  iconBtn: { width: 44, borderRadius: 10, backgroundColor: '#FDFAF6', borderWidth: 1, borderColor: '#E8D5BC', alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: '#FFF', borderRadius: 14, borderWidth: 1, borderColor: '#E8D5BC', padding: 14, marginBottom: 12 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#2E2E2E', marginBottom: 6 },
  body: { fontSize: 14, color: '#3E362F', lineHeight: 20 },
  muted: { fontSize: 13, color: '#8B7F74' },
  subTabs: { flexDirection: 'row', backgroundColor: '#EDD9C0', borderRadius: 10, padding: 4, marginBottom: 12 },
  subTab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  subTabActive: { backgroundColor: '#FFF' },
  subTabText: { fontSize: 13, fontWeight: '600', color: '#76685A' },
  subTabTextActive: { color: '#B85C2E', fontWeight: '700' },
  feedTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  feedAuthor: { fontSize: 14, fontWeight: '700', color: '#2E2E2E' },
  feedTime: { fontSize: 11, color: '#8B7F74' },
  feedImg: { width: '100%', height: 220, borderRadius: 10, backgroundColor: '#F5E6D3', marginTop: 8 },
  eventPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F5E6D3', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  eventPillText: { fontSize: 11, fontWeight: '700', color: '#B85C2E' },
  eventTitle: { fontSize: 16, fontWeight: '700', color: '#2E2E2E', marginBottom: 4 },
  linkText: { fontSize: 13, fontWeight: '700', color: '#B85C2E', marginTop: 6 },
})
