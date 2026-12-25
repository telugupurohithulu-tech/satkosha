import React, { useState, useEffect, useRef, useCallback } from 'react'
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image,
  StatusBar, TextInput, Modal, KeyboardAvoidingView, Share,
  Platform, ActivityIndicator, RefreshControl,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../../lib/supabase'
import { showAlert, showConfirm } from '../../lib/alert'

const TABS = ['All', 'Questions', 'Unanswered', 'Saved']
const CATEGORIES = ['Doubt', 'Shastra', 'Muhurtam', 'Prayoga', 'Temple', 'General']
const SORTS = [
  { key: 'latest', label: 'Latest' },
  { key: 'top', label: 'Most Upvoted' },
]

const formatDisplayName = (p, fallback) => {
  if (p) {
    const built = [p.surname, p.first_name, p.title].filter(Boolean).join(' ').trim()
    if (built) return built
    if (p.full_name) return p.full_name
  }
  return fallback || 'Scholar'
}

const timeAgo = (timestamp) => {
  if (!timestamp) return ''
  const diff = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000)
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

export default function CommunityScreen({ navigation }) {
  const [activeTab, setActiveTab] = useState('All')
  const [activeCategory, setActiveCategory] = useState('All')
  const [sortBy, setSortBy] = useState('latest')
  const [searchQuery, setSearchQuery] = useState('')

  const [posts, setPosts] = useState([])
  const [answerCounts, setAnswerCounts] = useState({})
  const [upvotedIds, setUpvotedIds] = useState(new Set())
  const [savedIds, setSavedIds] = useState(new Set())

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [userId, setUserId] = useState(null)
  const [hasProfile, setHasProfile] = useState(false)
  const [authorName, setAuthorName] = useState('Scholar')

  // Ask modal
  const [modalVisible, setModalVisible] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newBody, setNewBody] = useState('')
  const [newTags, setNewTags] = useState('')
  const [newCategory, setNewCategory] = useState('Doubt')
  const [similarPosts, setSimilarPosts] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const searchTimer = useRef(null)

  const fetchCommunity = useCallback(async (isRefresh = false) => {
    try {
      if (!isRefresh) setLoading(true)

      const [{ data: { user } }, { data: postsData, error }] = await Promise.all([
        supabase.auth.getUser(),
        supabase
          .from('posts')
          .select('*, profiles:author_id(id, full_name, surname, first_name, title, designation, avatar_url, is_verified)')
          .order('created_at', { ascending: false }),
      ])
      if (error) throw error

      const list = postsData || []
      setPosts(list)

      const postIds = list.map((p) => p.id)

      const promises = []
      if (postIds.length > 0) {
        promises.push(
          supabase.from('answers').select('post_id').in('post_id', postIds)
        )
      } else {
        promises.push(Promise.resolve({ data: [] }))
      }

      if (user) {
        setUserId(user.id)
        promises.push(
          supabase.from('profiles').select('id, full_name, first_name').eq('id', user.id).maybeSingle(),
          supabase.from('post_upvotes').select('post_id').eq('user_id', user.id),
          supabase.from('saved_posts').select('post_id').eq('user_id', user.id),
        )
      }

      const [answersRes, profileRes, upvotesRes, savedRes] = await Promise.all(promises)

      const counts = {}
      for (const row of answersRes?.data || []) {
        counts[row.post_id] = (counts[row.post_id] || 0) + 1
      }
      setAnswerCounts(counts)

      if (user) {
        setHasProfile(Boolean(profileRes?.data))
        const fallback = user.email ? user.email.split('@')[0] : 'Scholar'
        setAuthorName(profileRes?.data?.full_name?.trim() || profileRes?.data?.first_name?.trim() || fallback)
        setUpvotedIds(new Set((upvotesRes?.data || []).map((r) => r.post_id)))
        setSavedIds(new Set((savedRes?.data || []).map((r) => r.post_id)))
      }
    } catch (e) {
      console.log('Community fetch error:', e?.message)
    } finally {
      if (!isRefresh) setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchCommunity(false)
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current)
    }
  }, [fetchCommunity])

  const onRefresh = async () => {
    setRefreshing(true)
    await fetchCommunity(true)
    setRefreshing(false)
  }

  const searchSimilar = (text) => {
    setNewTitle(text)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    if (text.trim().length < 8) {
      setSimilarPosts([])
      return
    }
    searchTimer.current = setTimeout(async () => {
      const words = text.trim().split(/\s+/).slice(0, 3).join(' ').replace(/[%_]/g, '')
      if (!words) return
      const { data, error } = await supabase
        .from('posts')
        .select('id, title, upvotes, category, author_name, body, tags, created_at, author_id, accepted_answer_id')
        .ilike('title', `%${words}%`)
        .limit(3)
      if (!error) setSimilarPosts(data || [])
    }, 350)
  }

  const handleAsk = async () => {
    if (!newTitle.trim()) {
      showAlert('Title required', 'Please enter your question or topic.')
      return
    }
    setSubmitting(true)
    try {
      const { error } = await supabase.from('posts').insert({
        title: newTitle.trim(),
        body: newBody.trim() || null,
        tags: newTags.trim() || null,
        category: newCategory,
        author_name: authorName,
        author_id: hasProfile ? userId : null,
        upvotes: 0,
      })
      if (error) throw error
      setNewTitle('')
      setNewBody('')
      setNewTags('')
      setNewCategory('Doubt')
      setSimilarPosts([])
      setModalVisible(false)
      fetchCommunity(true)
    } catch (e) {
      showAlert('Could not post', e?.message || 'Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleUpvote = async (post) => {
    if (!userId) return
    const already = upvotedIds.has(post.id)

    // Optimistic update
    setUpvotedIds((prev) => {
      const next = new Set(prev)
      if (already) next.delete(post.id)
      else next.add(post.id)
      return next
    })
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? { ...p, upvotes: Math.max(0, (p.upvotes || 0) + (already ? -1 : 1)) }
          : p
      )
    )

    try {
      if (already) {
        const { error } = await supabase
          .from('post_upvotes')
          .delete()
          .eq('post_id', post.id)
          .eq('user_id', userId)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('post_upvotes')
          .insert({ post_id: post.id, user_id: userId })
        if (error) throw error
      }
    } catch (e) {
      showAlert('Could not update upvote', e?.message)
      fetchCommunity(true)
    }
  }

  const handleToggleSave = async (postId) => {
    if (!userId) return
    const already = savedIds.has(postId)
    setSavedIds((prev) => {
      const next = new Set(prev)
      if (already) next.delete(postId)
      else next.add(postId)
      return next
    })
    try {
      if (already) {
        const { error } = await supabase
          .from('saved_posts')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', userId)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('saved_posts')
          .insert({ post_id: postId, user_id: userId })
        if (error) throw error
      }
    } catch (e) {
      showAlert('Could not update bookmark', e?.message)
      fetchCommunity(true)
    }
  }

  const handleDeletePost = (postId) => {
    showConfirm('Delete post', 'Delete this question and all its answers?', async () => {
      const { error } = await supabase.from('posts').delete().eq('id', postId)
      if (error) {
        showAlert('Could not delete', error.message)
        return
      }
      setPosts((prev) => prev.filter((p) => p.id !== postId))
    }, 'Delete')
  }

  const handleSharePost = async (post) => {
    try {
      await Share.share({
        message: `${post.title}\n${post.body ? `\n${post.body}\n` : ''}\n— Shared from Satkosha Community`,
      })
    } catch (e) {
      console.log('Share error:', e?.message)
    }
  }

  const openAuthorProfile = (post) => {
    if (!post.author_id) return
    if (post.author_id === userId) {
      navigation.navigate('Profile')
    } else {
      navigation.navigate('PublicProfile', { profileId: post.author_id })
    }
  }

  const filteredPosts = posts
    .filter((p) => {
      if (activeTab === 'Questions' && !(p.title || '').includes('?') && p.category !== 'Doubt') return false
      if (activeTab === 'Unanswered' && (answerCounts[p.id] || 0) > 0) return false
      if (activeTab === 'Saved' && !savedIds.has(p.id)) return false
      if (activeCategory !== 'All' && (p.category || 'Doubt') !== activeCategory) return false

      const q = searchQuery.trim().toLowerCase()
      if (!q) return true
      return (
        (p.title || '').toLowerCase().includes(q) ||
        (p.body || '').toLowerCase().includes(q) ||
        (p.tags || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      )
    })
    .sort((a, b) => {
      if (sortBy === 'top') return (b.upvotes || 0) - (a.upvotes || 0)
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Community</Text>
          <Text style={styles.headerSub}>Ask doubts, share Shastra & rulings</Text>
        </View>
        <TouchableOpacity onPress={() => fetchCommunity(false)}>
          <Ionicons name="refresh" size={22} color="#2E2E2E" />
        </TouchableOpacity>
      </View>

      {/* Search + Sort */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color="#8B6D50" />
          <TextInput
            placeholder="Search doubts, tags, topics..."
            placeholderTextColor="#A89B89"
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={17} color="#B8A899" />
            </TouchableOpacity>
          ) : null}
        </View>
        <TouchableOpacity
          style={styles.sortPill}
          onPress={() => setSortBy((curr) => (curr === 'latest' ? 'top' : 'latest'))}
        >
          <Ionicons name={sortBy === 'top' ? 'flame' : 'time-outline'} size={15} color="#B85C2E" />
          <Text style={styles.sortText}>
            {SORTS.find((s) => s.key === sortBy)?.label}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Main Tabs */}
      <View style={styles.tabBar}>
        {TABS.map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.mainTab, activeTab === tab && styles.mainTabActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.mainTabText, activeTab === tab && styles.mainTabTextActive]}>
              {tab}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Category Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chipsContainer}
      >
        {['All', ...CATEGORIES].map((cat) => (
          <TouchableOpacity
            key={cat}
            style={[styles.catChip, activeCategory === cat && styles.catChipActive]}
            onPress={() => setActiveCategory(cat)}
          >
            <Text style={[styles.catChipText, activeCategory === cat && styles.catChipTextActive]}>
              {cat}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Ask CTA */}
      <TouchableOpacity style={styles.askBtn} onPress={() => setModalVisible(true)}>
        <Ionicons name="add-circle-outline" size={20} color="#FFF" />
        <Text style={styles.askBtnText}>Ask a Question / Start Discussion</Text>
      </TouchableOpacity>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color="#B85C2E" />
          <Text style={styles.loadingText}>Loading discussions...</Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#B85C2E']} />
          }
        >
          {filteredPosts.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="chatbubbles-outline" size={50} color="#D5C5B3" />
              <Text style={styles.emptyTitle}>
                {activeTab === 'Saved' ? 'No saved discussions yet' : 'No discussions found'}
              </Text>
              <Text style={styles.emptyText}>
                {activeTab === 'Saved'
                  ? 'Tap the bookmark icon on any discussion to save it here.'
                  : 'Be the first scholar to ask a question or share a ruling!'}
              </Text>
            </View>
          ) : (
            filteredPosts.map((post) => {
              const p = post.profiles
              const displayName = formatDisplayName(p, post.author_name)
              const isUpvoted = upvotedIds.has(post.id)
              const isSaved = savedIds.has(post.id)
              const isSolved = Boolean(post.accepted_answer_id)
              const isMine = userId && post.author_id === userId

              return (
                <TouchableOpacity
                  key={post.id}
                  style={styles.card}
                  activeOpacity={0.9}
                  onPress={() => navigation.navigate('PostDetail', { post })}
                >
                  {/* Author Header */}
                  <View style={styles.cardHeader}>
                    <TouchableOpacity
                      style={styles.authorTap}
                      onPress={() => openAuthorProfile(post)}
                      disabled={!post.author_id}
                    >
                      {p?.avatar_url ? (
                        <Image source={{ uri: p.avatar_url }} style={styles.avatarImg} />
                      ) : (
                        <View style={styles.avatar}>
                          <Ionicons name="person" size={17} color="#B85C2E" />
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <View style={styles.nameRow}>
                          <Text style={styles.authorName} numberOfLines={1}>{displayName}</Text>
                          {p?.is_verified ? (
                            <Ionicons name="checkmark-circle" size={14} color="#B85C2E" />
                          ) : null}
                        </View>
                        <Text style={styles.timeAgoText}>
                          {[p?.designation, timeAgo(post.created_at)].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {isMine ? (
                      <TouchableOpacity
                        onPress={() => handleDeletePost(post.id)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="trash-outline" size={17} color="#C0392B" />
                      </TouchableOpacity>
                    ) : null}
                  </View>

                  {/* Category & Solved badges */}
                  <View style={styles.badgeRow}>
                    <View style={styles.categoryBadge}>
                      <Text style={styles.categoryBadgeText}>{post.category || 'Doubt'}</Text>
                    </View>
                    {isSolved ? (
                      <View style={styles.solvedBadge}>
                        <Ionicons name="checkmark-circle" size={12} color="#2E6B4F" />
                        <Text style={styles.solvedBadgeText}>Answered</Text>
                      </View>
                    ) : null}
                  </View>

                  <Text style={styles.postTitle}>{post.title}</Text>
                  {post.body ? (
                    <Text style={styles.postBody} numberOfLines={3}>{post.body}</Text>
                  ) : null}

                  {post.tags ? (
                    <View style={styles.tagsRow}>
                      {post.tags.split(/\s+/).filter(Boolean).map((tag, idx) => (
                        <Text key={`${tag}-${idx}`} style={styles.tag}>{tag}</Text>
                      ))}
                    </View>
                  ) : null}

                  {/* Action Bar */}
                  <View style={styles.cardActions}>
                    <TouchableOpacity
                      style={[styles.actionBtn, isUpvoted && styles.actionBtnActive]}
                      onPress={() => handleToggleUpvote(post)}
                    >
                      <Ionicons
                        name={isUpvoted ? 'arrow-up-circle' : 'arrow-up-circle-outline'}
                        size={19}
                        color={isUpvoted ? '#B85C2E' : '#7A6E5D'}
                      />
                      <Text style={[styles.actionText, isUpvoted && { color: '#B85C2E', fontWeight: '700' }]}>
                        {post.upvotes || 0}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => navigation.navigate('PostDetail', { post })}
                    >
                      <Ionicons name="chatbubble-outline" size={17} color="#7A6E5D" />
                      <Text style={styles.actionText}>
                        {answerCounts[post.id] || 0}
                      </Text>
                    </TouchableOpacity>

                    <View style={{ flex: 1 }} />

                    <TouchableOpacity
                      style={styles.iconOnlyBtn}
                      onPress={() => handleToggleSave(post.id)}
                    >
                      <Ionicons
                        name={isSaved ? 'bookmark' : 'bookmark-outline'}
                        size={18}
                        color={isSaved ? '#B85C2E' : '#7A6E5D'}
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.iconOnlyBtn}
                      onPress={() => handleSharePost(post)}
                    >
                      <Ionicons name="share-social-outline" size={18} color="#7A6E5D" />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              )
            })
          )}
        </ScrollView>
      )}

      {/* Ask Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Ask a Question</Text>
              <TouchableOpacity onPress={() => { setModalVisible(false); setSimilarPosts([]) }}>
                <Ionicons name="close" size={24} color="#2E2E2E" />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 500 }}>
              <Text style={styles.fieldLabel}>Category</Text>
              <View style={styles.modalChips}>
                {CATEGORIES.map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.catChip, newCategory === cat && styles.catChipActive]}
                    onPress={() => setNewCategory(cat)}
                  >
                    <Text style={[styles.catChipText, newCategory === cat && styles.catChipTextActive]}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Question / Title *</Text>
              <TextInput
                placeholder="Type your question clearly..."
                placeholderTextColor="#A89B89"
                style={styles.modalInput}
                value={newTitle}
                onChangeText={searchSimilar}
              />

              {similarPosts.length > 0 && (
                <View style={styles.similarBox}>
                  <Text style={styles.similarTitle}>Similar discussions already exist:</Text>
                  {similarPosts.map((p) => (
                    <TouchableOpacity
                      key={p.id}
                      style={styles.similarRow}
                      onPress={() => {
                        setModalVisible(false)
                        setSimilarPosts([])
                        navigation.navigate('PostDetail', { post: p })
                      }}
                    >
                      <Text style={styles.similarText}>{p.title}</Text>
                      <Text style={styles.similarMeta}>{p.upvotes || 0} upvotes</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <Text style={styles.fieldLabel}>Details (optional)</Text>
              <TextInput
                placeholder="Add context, Shastra reference, or situation..."
                placeholderTextColor="#A89B89"
                style={[styles.modalInput, { height: 90, textAlignVertical: 'top' }]}
                multiline
                value={newBody}
                onChangeText={setNewBody}
              />

              <Text style={styles.fieldLabel}>Tags (optional)</Text>
              <TextInput
                placeholder="#muhurtam #vedas #prayoga"
                placeholderTextColor="#A89B89"
                style={styles.modalInput}
                value={newTags}
                onChangeText={setNewTags}
              />

              <TouchableOpacity
                style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
                onPress={handleAsk}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text style={styles.submitBtnText}>Post to Community</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F1E8' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingHorizontal: 18, paddingTop: 12, paddingBottom: 10,
  },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#2E2E2E' },
  headerSub: { fontSize: 12, color: '#8B6D50', marginTop: 2 },
  searchRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 10 },
  searchBox: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E8D5BC',
    borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#2E2E2E', paddingVertical: 0 },
  sortPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E8D5BC',
    borderRadius: 12, paddingHorizontal: 10,
  },
  sortText: { fontSize: 12, fontWeight: '700', color: '#B85C2E' },
  tabBar: {
    flexDirection: 'row', marginHorizontal: 16, marginBottom: 8,
    backgroundColor: '#EDD9C0', borderRadius: 10, padding: 3,
  },
  mainTab: { flex: 1, paddingVertical: 7, alignItems: 'center', borderRadius: 8 },
  mainTabActive: { backgroundColor: '#FFF' },
  mainTabText: { fontSize: 12, fontWeight: '600', color: '#76685A' },
  mainTabTextActive: { color: '#B85C2E', fontWeight: '700' },
  chipsScroll: { maxHeight: 40 },
  chipsContainer: { paddingHorizontal: 16, gap: 7, alignItems: 'center' },
  catChip: {
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: 16,
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E8D5BC',
  },
  catChipActive: { backgroundColor: '#7A4E2D', borderColor: '#7A4E2D' },
  catChipText: { fontSize: 12, fontWeight: '600', color: '#66584C' },
  catChipTextActive: { color: '#FFF' },
  askBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    backgroundColor: '#B85C2E', marginHorizontal: 16, marginVertical: 10,
    paddingVertical: 12, borderRadius: 12,
  },
  askBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  loadingBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 12, color: '#888', fontSize: 14 },
  scroll: { flex: 1, paddingHorizontal: 16 },
  scrollContent: { paddingBottom: 100 },
  emptyState: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: '#7A6E5D', marginTop: 12 },
  emptyText: { color: '#999', fontSize: 13, marginTop: 6, textAlign: 'center', lineHeight: 19 },
  card: {
    backgroundColor: '#FFF', borderRadius: 14, padding: 15, marginBottom: 12,
    borderWidth: 1, borderColor: '#E8D5BC',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  authorTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, marginRight: 8 },
  avatar: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#F5E6D3',
    justifyContent: 'center', alignItems: 'center',
  },
  avatarImg: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F5E6D3' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  authorName: { fontSize: 14, fontWeight: '700', color: '#2E2E2E', flexShrink: 1 },
  timeAgoText: { fontSize: 11, color: '#8B7F74', marginTop: 1 },
  badgeRow: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  categoryBadge: { backgroundColor: '#F5E6D3', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  categoryBadgeText: { fontSize: 11, fontWeight: '700', color: '#7A4E2D' },
  solvedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: '#EAF4EE', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3,
  },
  solvedBadgeText: { fontSize: 11, fontWeight: '700', color: '#2E6B4F' },
  postTitle: { fontSize: 16, fontWeight: '700', color: '#2E2E2E', marginBottom: 5, lineHeight: 22 },
  postBody: { fontSize: 14, color: '#544B43', marginBottom: 8, lineHeight: 20 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  tag: {
    fontSize: 11, color: '#B85C2E', backgroundColor: '#FDEEDE',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, fontWeight: '600',
  },
  cardActions: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderTopWidth: 1, borderTopColor: '#F5EAE0', paddingTop: 10, marginTop: 4,
  },
  actionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, backgroundColor: '#FDFAF6',
  },
  actionBtnActive: { backgroundColor: '#FDEEDE' },
  actionText: { fontSize: 13, color: '#7A6E5D', fontWeight: '600' },
  iconOnlyBtn: { padding: 6 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  modalBox: {
    backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22,
    padding: 20, paddingBottom: 30,
  },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#2E2E2E' },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#463C34', marginBottom: 6 },
  modalChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 },
  modalInput: {
    borderWidth: 1, borderColor: '#E0D0BB', borderRadius: 10,
    paddingHorizontal: 13, paddingVertical: 10, fontSize: 14,
    color: '#2E2E2E', backgroundColor: '#FDFAF6', marginBottom: 12,
  },
  similarBox: {
    backgroundColor: '#FFF8F0', borderWidth: 1, borderColor: '#F0D8B8',
    borderRadius: 10, padding: 11, marginBottom: 12,
  },
  similarTitle: { fontSize: 12, fontWeight: '700', color: '#B85C2E', marginBottom: 6 },
  similarRow: { paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#F0E0CC' },
  similarText: { fontSize: 13, color: '#2E2E2E' },
  similarMeta: { fontSize: 11, color: '#999' },
  submitBtn: {
    backgroundColor: '#B85C2E', paddingVertical: 14,
    borderRadius: 10, alignItems: 'center', marginTop: 4,
  },
  submitBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
})
