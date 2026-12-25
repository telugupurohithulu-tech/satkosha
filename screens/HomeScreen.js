import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Image,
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
import { supabase } from '../lib/supabase'

const DAILY_QUOTES = [
  {
    sanskrit: 'सत्यं वद । धर्मं चर ।',
    meaning: 'Speak the truth. Walk the path of dharma.',
    source: 'Taittiriya Upanishad',
  },
  {
    sanskrit: 'विद्या ददाति विनयं विनयाद्याति पात्रताम् ।',
    meaning: 'Knowledge brings humility; from humility comes worthiness.',
    source: 'Hitopadesha',
  },
  {
    sanskrit: 'आचार्यो ब्रह्मणो मूर्तिः ।',
    meaning: 'The teacher is the living embodiment of divine wisdom.',
    source: 'Vedic Tradition',
  },
  {
    sanskrit: 'श्रद्धावान् लभते ज्ञानम् ।',
    meaning: 'One who has faith and devotion attains true knowledge.',
    source: 'Bhagavad Gita 4.39',
  },
  {
    sanskrit: 'धर्मो रक्षति रक्षितः ।',
    meaning: 'Dharma protects those who uphold and protect it.',
    source: 'Manusmriti',
  },
  {
    sanskrit: 'कर्मण्येवाधिकारस्ते मा फलेषु कदाचन ।',
    meaning: 'Your right is to perform your duty sincerely, never to cling to its fruits.',
    source: 'Bhagavad Gita 2.47',
  },
  {
    sanskrit: 'सर्वे भवन्तु सुखिनः सर्वे सन्तु निरामयाः ।',
    meaning: 'May all beings be happy; may all be free from illness.',
    source: 'Brihadaranyaka Tradition',
  },
]

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

const formatDisplayName = (p) => {
  if (!p) return 'Purohit'
  const built = [p.surname, p.first_name, p.title].filter(Boolean).join(' ').trim()
  return built || p.full_name || 'Purohit'
}

const shortDate = (timestamp) => {
  if (!timestamp) return { day: '--', month: '---' }
  const d = new Date(timestamp)
  return { day: String(d.getDate()), month: MONTHS[d.getMonth()] }
}

const timeAgo = (timestamp) => {
  if (!timestamp) return ''
  const diff = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000)
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

const getTodayQuote = () => {
  const now = new Date()
  const start = new Date(now.getFullYear(), 0, 0)
  const dayOfYear = Math.floor((now - start) / 86400000)
  return DAILY_QUOTES[dayOfYear % DAILY_QUOTES.length]
}

export default function HomeScreen({ navigation }) {
  const [me, setMe] = useState(null)
  const [news, setNews] = useState([])
  const [upcomingEvents, setUpcomingEvents] = useState([])
  const [communityPosts, setCommunityPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // People search
  const [searchText, setSearchText] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  const quote = getTodayQuote()

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (!isRefresh) setLoading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()

      const [
        meRes,
        newsRes,
        eventsRes,
        postsRes,
      ] = await Promise.all([
        user
          ? supabase
              .from('profiles')
              .select('id, first_name, full_name, avatar_url, designation')
              .eq('id', user.id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        supabase
          .from('news')
          .select('*')
          .order('published_at', { ascending: false })
          .limit(8),
        supabase
          .from('ritvik_events')
          .select('*')
          .eq('status', 'open')
          .order('event_date', { ascending: true })
          .limit(6),
        supabase
          .from('profile_posts')
          .select('id, author_id, body, image_url, created_at, profiles:author_id(id, full_name, surname, first_name, title, designation, avatar_url, is_verified)')
          .order('created_at', { ascending: false })
          .limit(6),
      ])

      if (meRes?.data) setMe(meRes.data)
      setNews(newsRes?.data || [])
      setUpcomingEvents(eventsRes?.data || [])
      setCommunityPosts(postsRes?.data || [])
    } catch (e) {
      console.log('Home load error:', e?.message)
    } finally {
      if (!isRefresh) setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadDashboard(false)
  }, [loadDashboard])

  const handleRefresh = () => {
    setRefreshing(true)
    loadDashboard(true)
  }

  const handlePeopleSearch = async () => {
    const q = searchText.trim().replace(/[%_]/g, '')
    if (q.length < 2) {
      setSearchResults([])
      setHasSearched(false)
      return
    }
    setSearching(true)
    setHasSearched(true)
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, surname, first_name, title, designation, avatar_url, shakha, is_verified')
        .or(`full_name.ilike.%${q}%,first_name.ilike.%${q}%,surname.ilike.%${q}%,designation.ilike.%${q}%,phone.ilike.%${q}%`)
        .limit(8)
      if (!error) setSearchResults(data || [])
    } catch (e) {
      console.log('Home search error:', e?.message)
    } finally {
      setSearching(false)
    }
  }

  const clearSearch = () => {
    setSearchText('')
    setSearchResults([])
    setHasSearched(false)
  }

  const greetingName = me?.first_name || me?.full_name || 'Scholar'

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={['#B85C2E']} />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>Namaskaram, {greetingName}</Text>
            <Text style={styles.subtitle}>Satkosha · Daily Hub</Text>
          </View>
          <TouchableOpacity
            style={styles.avatarBtn}
            onPress={() => navigation.navigate('Profile')}
          >
            {me?.avatar_url ? (
              <Image source={{ uri: me.avatar_url }} style={styles.avatarImg} />
            ) : (
              <Ionicons name="person" size={20} color="#B85C2E" />
            )}
          </TouchableOpacity>
        </View>

        {/* People Search */}
        <View style={styles.searchCard}>
          <Ionicons name="search" size={18} color="#8B6D50" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search Purohits by name, designation, or phone..."
            placeholderTextColor="#A89B89"
            value={searchText}
            onChangeText={(val) => {
              setSearchText(val)
              if (!val.trim()) clearSearch()
            }}
            onSubmitEditing={handlePeopleSearch}
            returnKeyType="search"
          />
          {searchText ? (
            <TouchableOpacity onPress={clearSearch} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close-circle" size={18} color="#B8A899" />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.searchGoBtn} onPress={handlePeopleSearch} disabled={searching}>
            {searching ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Ionicons name="arrow-forward" size={16} color="#FFF" />
            )}
          </TouchableOpacity>
        </View>

        {/* Search Results Dropdown */}
        {hasSearched ? (
          <View style={styles.resultsBox}>
            {searching ? (
              <ActivityIndicator size="small" color="#B85C2E" style={{ paddingVertical: 10 }} />
            ) : searchResults.length === 0 ? (
              <Text style={styles.emptyInline}>No matching Purohits found.</Text>
            ) : (
              searchResults.map((p, idx) => (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.resultRow, idx === searchResults.length - 1 && { borderBottomWidth: 0 }]}
                  onPress={() => {
                    clearSearch()
                    if (me?.id === p.id) {
                      navigation.navigate('Profile')
                    } else {
                      navigation.navigate('PublicProfile', { profileId: p.id })
                    }
                  }}
                >
                  {p.avatar_url ? (
                    <Image source={{ uri: p.avatar_url }} style={styles.resultAvatar} />
                  ) : (
                    <View style={[styles.resultAvatar, styles.resultAvatarFallback]}>
                      <Ionicons name="person" size={18} color="#B85C2E" />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.resultName}>{formatDisplayName(p)}</Text>
                    <Text style={styles.resultMeta}>
                      {[p.designation, p.shakha].filter(Boolean).join(' · ') || 'Purohit'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color="#B8A899" />
                </TouchableOpacity>
              ))
            )}
          </View>
        ) : null}

        {/* Daily Spiritual Verse Card */}
        <View style={styles.quoteCard}>
          <View style={styles.quoteTop}>
            <View style={styles.omBadge}>
              <Text style={styles.omText}>ॐ</Text>
            </View>
            <Text style={styles.quoteTag}>TODAY'S SUBHASHITAM</Text>
          </View>
          <Text style={styles.quoteSanskrit}>{quote.sanskrit}</Text>
          <Text style={styles.quoteMeaning}>{quote.meaning}</Text>
          <Text style={styles.quoteSource}>— {quote.source}</Text>
        </View>

        {/* Quick Shortcuts Grid */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Quick Shortcuts</Text>
        </View>
        <View style={styles.shortcutsGrid}>
          <ShortcutTile
            icon="add-circle"
            label="Post Event"
            bg="#B85C2E"
            color="#FFF"
            onPress={() => navigation.navigate('CreateEvent')}
          />
          <ShortcutTile
            icon="star"
            label="Close Circle"
            bg="#FFFDF9"
            color="#B8893C"
            bordered
            onPress={() => navigation.navigate('TrustedCircle')}
          />
          <ShortcutTile
            icon="notifications"
            label="Event Alerts"
            bg="#FFFDF9"
            color="#7A4E2D"
            bordered
            onPress={() => navigation.navigate('NotificationPreferences')}
          />
          <ShortcutTile
            icon="book"
            label="Sacred Library"
            bg="#FFFDF9"
            color="#2E6B4F"
            bordered
            onPress={() => navigation.navigate('Library')}
          />
        </View>

        {/* Upcoming Events Strip */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Upcoming Events</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Events')}>
            <Text style={styles.seeAll}>See all →</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="small" color="#B85C2E" />
          </View>
        ) : upcomingEvents.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="calendar-outline" size={28} color="#B89B7A" />
            <Text style={styles.emptyTitle}>No open events right now</Text>
            <Text style={styles.emptyText}>Tap Post Event above to create one.</Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hScroll}
          >
            {upcomingEvents.map((ev) => {
              const { day, month } = shortDate(ev.event_date)
              const isCircle =
                ev.visibility === 'circle_only' &&
                (!ev.circle_expires_at || new Date(ev.circle_expires_at) > new Date())
              return (
                <TouchableOpacity
                  key={ev.id}
                  style={styles.eventCard}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('EventDetail', { event: ev })}
                >
                  <View style={styles.eventTop}>
                    <View style={styles.datePill}>
                      <Text style={styles.dateDay}>{day}</Text>
                      <Text style={styles.dateMonth}>{month}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 5 }}>
                      {isCircle ? (
                        <View style={styles.circleTag}>
                          <Ionicons name="star" size={11} color="#8B5A00" />
                        </View>
                      ) : null}
                      {ev.is_emergency ? (
                        <View style={styles.emergencyTag}>
                          <Ionicons name="alert-circle" size={12} color="#C0392B" />
                        </View>
                      ) : null}
                    </View>
                  </View>
                  <Text style={styles.eventTitle} numberOfLines={2}>{ev.title}</Text>
                  <View style={styles.eventMetaRow}>
                    <Ionicons name="location-outline" size={13} color="#8B6D50" />
                    <Text style={styles.eventMeta} numberOfLines={1}>
                      {ev.location_name || 'Location TBD'}
                    </Text>
                  </View>
                  <Text style={styles.eventNeed}>
                    {ev.ritviks_required || 1} ritvik{(ev.ritviks_required || 1) > 1 ? 's' : ''} needed
                  </Text>
                </TouchableOpacity>
              )
            })}
          </ScrollView>
        )}

        {/* Recent Community / Profile Feed Updates */}
        <View style={[styles.sectionHeader, { marginTop: 24 }]}>
          <Text style={styles.sectionTitle}>Latest Updates</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Profile')}>
            <Text style={styles.seeAll}>Share update →</Text>
          </TouchableOpacity>
        </View>

        {communityPosts.length === 0 ? (
          <TouchableOpacity
            style={styles.emptyCard}
            onPress={() => navigation.navigate('Profile')}
          >
            <Ionicons name="sparkles-outline" size={28} color="#B89B7A" />
            <Text style={styles.emptyTitle}>No updates yet</Text>
            <Text style={styles.emptyText}>Share a sloka, event photo, or spiritual update from your Profile.</Text>
          </TouchableOpacity>
        ) : (
          communityPosts.map((post) => {
            const author = post.profiles || {}
            const authorName = formatDisplayName(author)
            return (
              <View key={post.id} style={styles.postCard}>
                <TouchableOpacity
                  style={styles.postHeader}
                  onPress={() => {
                    if (me?.id === post.author_id) {
                      navigation.navigate('Profile')
                    } else {
                      navigation.navigate('PublicProfile', { profileId: post.author_id })
                    }
                  }}
                >
                  {author.avatar_url ? (
                    <Image source={{ uri: author.avatar_url }} style={styles.postAvatar} />
                  ) : (
                    <View style={[styles.postAvatar, styles.resultAvatarFallback]}>
                      <Ionicons name="person" size={16} color="#B85C2E" />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Text style={styles.postAuthor}>{authorName}</Text>
                      {author.is_verified ? (
                        <Ionicons name="checkmark-circle" size={14} color="#B85C2E" />
                      ) : null}
                    </View>
                    <Text style={styles.postMeta}>
                      {[author.designation, timeAgo(post.created_at)].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </TouchableOpacity>
                {post.body ? <Text style={styles.postBody}>{post.body}</Text> : null}
                {post.image_url ? (
                  <Image source={{ uri: post.image_url }} style={styles.postImage} />
                ) : null}
              </View>
            )
          })
        )}

        {/* Job News & Spiritual Opportunities */}
        <View style={[styles.sectionHeader, { marginTop: 22 }]}>
          <Text style={styles.sectionTitle}>Job News & Opportunities</Text>
          <Text style={styles.sectionHint}>Swipe</Text>
        </View>

        {news.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="briefcase-outline" size={28} color="#B89B7A" />
            <Text style={styles.emptyTitle}>No job news yet</Text>
            <Text style={styles.emptyText}>New temple and scholar opportunities will appear here.</Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hScroll}
          >
            {news.map((article) => (
              <TouchableOpacity
                key={article.id}
                activeOpacity={0.85}
                style={styles.newsCard}
                onPress={() => navigation.navigate('NewsArticle', { article })}
              >
                <View style={styles.cardTopRow}>
                  <Text style={styles.category}>{article.category || 'Opportunity'}</Text>
                  <Ionicons name="arrow-forward" size={16} color="#B85C2E" />
                </View>
                <Text style={styles.articleTitle} numberOfLines={3}>{article.title}</Text>
                {article.summary ? (
                  <Text style={styles.articleSummary} numberOfLines={2}>{article.summary}</Text>
                ) : null}
                <View style={styles.cardFooter}>
                  <Ionicons name="location-outline" size={14} color="#8B6D50" />
                  <Text style={styles.location} numberOfLines={1}>
                    {article.location || 'View details'}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  )
}

function ShortcutTile({ icon, label, bg, color, bordered, onPress }) {
  return (
    <TouchableOpacity
      style={[
        styles.shortcutTile,
        { backgroundColor: bg },
        bordered && styles.shortcutBordered,
      ]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <Ionicons name={icon} size={22} color={color} />
      <Text style={[styles.shortcutLabel, { color: bordered ? '#2E2E2E' : '#FFF' }]}>
        {label}
      </Text>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F1E8' },
  content: { padding: 18, paddingBottom: 28 },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  greeting: { fontSize: 22, fontWeight: '800', color: '#2E2E2E' },
  subtitle: { fontSize: 13, color: '#8B6D50', marginTop: 2, fontWeight: '600' },
  avatarBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: '#F2E3D2',
    borderWidth: 1.5, borderColor: '#E8D5BC', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  avatarImg: { width: 44, height: 44, borderRadius: 22 },

  searchCard: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#FFF', borderRadius: 14, borderWidth: 1, borderColor: '#E8D5BC',
    paddingLeft: 12, paddingRight: 6, paddingVertical: 6, marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#2E2E2E', paddingVertical: 6 },
  searchGoBtn: {
    width: 34, height: 34, borderRadius: 10, backgroundColor: '#B85C2E',
    alignItems: 'center', justifyContent: 'center',
  },
  resultsBox: {
    backgroundColor: '#FFF', borderRadius: 14, borderWidth: 1, borderColor: '#E8D5BC',
    paddingHorizontal: 12, marginBottom: 14,
  },
  resultRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11,
    borderBottomWidth: 1, borderBottomColor: '#F4EAE0',
  },
  resultAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F5E6D3' },
  resultAvatarFallback: { alignItems: 'center', justifyContent: 'center' },
  resultName: { fontSize: 14, fontWeight: '700', color: '#2E2E2E' },
  resultMeta: { fontSize: 12, color: '#76685A', marginTop: 1 },
  emptyInline: { fontSize: 13, color: '#8B7F74', paddingVertical: 12, textAlign: 'center' },

  quoteCard: {
    backgroundColor: '#7A4E2D', borderRadius: 18, padding: 18, marginBottom: 22,
    shadowColor: '#7A4E2D', shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  quoteTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  omBadge: {
    width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,253,249,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  omText: { color: '#FDE8C4', fontSize: 15, fontWeight: '700' },
  quoteTag: { fontSize: 10, fontWeight: '700', color: '#F2D2A2', letterSpacing: 1 },
  quoteSanskrit: { fontSize: 18, fontWeight: '700', color: '#FFFDF9', lineHeight: 26 },
  quoteMeaning: { fontSize: 13, color: '#F7EBD9', lineHeight: 19, marginTop: 8 },
  quoteSource: { fontSize: 11, color: '#E2C397', marginTop: 8, fontWeight: '600' },

  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#2E2E2E' },
  sectionHint: { fontSize: 12, color: '#8B6D50' },
  seeAll: { fontSize: 13, fontWeight: '700', color: '#B85C2E' },

  shortcutsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 24 },
  shortcutTile: {
    width: '48.3%', flexDirection: 'row', alignItems: 'center', gap: 9,
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 14,
  },
  shortcutBordered: { borderWidth: 1, borderColor: '#E8D5BC' },
  shortcutLabel: { fontSize: 14, fontWeight: '700' },

  loadingBox: { paddingVertical: 20, alignItems: 'center' },
  hScroll: { gap: 12, paddingRight: 10 },

  eventCard: {
    width: 215, backgroundColor: '#FFF', borderRadius: 16,
    borderWidth: 1, borderColor: '#E8D5BC', padding: 14,
  },
  eventTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  datePill: {
    backgroundColor: '#F5E6D3', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center',
  },
  dateDay: { fontSize: 17, fontWeight: '900', color: '#B85C2E', lineHeight: 19 },
  dateMonth: { fontSize: 9, fontWeight: '700', color: '#7A4E2D', letterSpacing: 0.6 },
  circleTag: { backgroundColor: '#FFF3D6', borderRadius: 8, padding: 5, borderWidth: 1, borderColor: '#EAD096' },
  emergencyTag: { backgroundColor: '#FFE8E8', borderRadius: 8, padding: 5 },
  eventTitle: { fontSize: 15, fontWeight: '700', color: '#2E2E2E', marginBottom: 6 },
  eventMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  eventMeta: { flex: 1, fontSize: 12, color: '#76685A' },
  eventNeed: { fontSize: 11, fontWeight: '700', color: '#B85C2E', marginTop: 8 },

  postCard: {
    backgroundColor: '#FFF', borderRadius: 14, borderWidth: 1, borderColor: '#E8D5BC',
    padding: 14, marginBottom: 12,
  },
  postHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  postAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F5E6D3' },
  postAuthor: { fontSize: 14, fontWeight: '700', color: '#2E2E2E' },
  postMeta: { fontSize: 11, color: '#8B7F74', marginTop: 1 },
  postBody: { fontSize: 14, color: '#3E362F', lineHeight: 20 },
  postImage: { width: '100%', height: 200, borderRadius: 10, backgroundColor: '#F5E6D3', marginTop: 10 },

  emptyCard: {
    alignItems: 'center', backgroundColor: '#FFF', borderRadius: 14,
    borderWidth: 1, borderColor: '#E8D5BC', padding: 22,
  },
  emptyTitle: { fontSize: 14, fontWeight: '700', color: '#2E2E2E', marginTop: 8 },
  emptyText: { fontSize: 12, color: '#76685A', textAlign: 'center', marginTop: 4, lineHeight: 18 },

  newsCard: {
    width: 250, minHeight: 165, padding: 16, borderRadius: 16,
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E8D5BC', justifyContent: 'space-between',
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  category: { fontSize: 11, fontWeight: '700', color: '#B85C2E', textTransform: 'uppercase' },
  articleTitle: { fontSize: 16, fontWeight: '700', color: '#2E2E2E', lineHeight: 22, marginTop: 12 },
  articleSummary: { fontSize: 12, color: '#76685A', lineHeight: 18, marginTop: 6 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  location: { flex: 1, fontSize: 12, color: '#8B6D50', marginLeft: 5 },
})
