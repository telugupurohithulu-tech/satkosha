import React, { useState, useEffect, useRef } from 'react'
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  StatusBar, TextInput, Modal, KeyboardAvoidingView,
  Platform, ActivityIndicator, RefreshControl, Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../../lib/supabase'

const TABS = ['All', 'Questions', 'Discussions']

export default function CommunityScreen({ navigation }) {
  const [activeTab, setActiveTab] = useState('All')
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [modalVisible, setModalVisible] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newBody, setNewBody] = useState('')
  const [newTags, setNewTags] = useState('')
  const [upvoted, setUpvoted] = useState([])
  const [similarPosts, setSimilarPosts] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [answerCounts, setAnswerCounts] = useState({})
  const [authorName, setAuthorName] = useState('Scholar')
  const searchTimer = useRef(null)

  useEffect(() => {
    fetchPosts()
    loadAuthorName()
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current)
    }
  }, [])

  const loadAuthorName = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', user.id)
      .maybeSingle()
    const fallback = user.email ? user.email.split('@')[0] : 'Scholar'
    setAuthorName(profile?.full_name?.trim() || fallback)
  }

  const fetchPosts = async (isRefresh = false) => {
    try {
      if (!isRefresh) setLoading(true)
      const { data, error } = await supabase
        .from('posts')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      setPosts(data || [])
      fetchAnswerCounts(data || [])
    } catch (error) {
      console.log('Error fetching posts:', error.message)
    } finally {
      if (!isRefresh) setLoading(false)
    }
  }

  const fetchAnswerCounts = async (postList) => {
    if (!postList.length) { setAnswerCounts({}); return }
    const ids = postList.map((p) => p.id)
    const { data, error } = await supabase
      .from('answers')
      .select('post_id')
      .in('post_id', ids)
    if (error) return
    const counts = {}
    for (const row of data || []) {
      counts[row.post_id] = (counts[row.post_id] || 0) + 1
    }
    setAnswerCounts(counts)
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await fetchPosts(true)
    setRefreshing(false)
  }

  const searchSimilar = (text) => {
    setNewTitle(text)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    if (text.trim().length < 10) { setSimilarPosts([]); return }
    searchTimer.current = setTimeout(async () => {
      const words = text.trim().split(/\s+/).slice(0, 3).join(' ').replace(/[%_]/g, '')
      if (!words) return
      const { data, error } = await supabase
        .from('posts')
        .select('*')
        .ilike('title', `%${words}%`)
        .limit(3)
      if (!error) setSimilarPosts(data || [])
    }, 400)
  }

  const handleAsk = async () => {
    if (!newTitle.trim()) return
    setSubmitting(true)
    try {
      const { error } = await supabase
        .from('posts')
        .insert({ title: newTitle.trim(), body: newBody.trim(), author_name: authorName, tags: newTags.trim(), upvotes: 0 })
      if (error) throw error
      setNewTitle(''); setNewBody(''); setNewTags('')
      setSimilarPosts([])
      setModalVisible(false)
      fetchPosts(false)
    } catch (error) {
      Alert.alert('Could not post', error.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleUpvote = async (id, currentUpvotes) => {
    if (upvoted.includes(id)) return
    setUpvoted([...upvoted, id])
    setPosts(posts.map((p) => p.id === id ? { ...p, upvotes: p.upvotes + 1 } : p))
    await supabase.from('posts').update({ upvotes: currentUpvotes + 1 }).eq('id', id)
  }

  const getFilteredPosts = () => {
    if (activeTab === 'All') return posts
    if (activeTab === 'Questions') return posts.filter(p => p.title.includes('?'))
    if (activeTab === 'Discussions') return posts.filter(p => !p.title.includes('?'))
    return posts
  }

  const timeAgo = (timestamp) => {
    const now = new Date()
    const then = new Date(timestamp)
    const diff = Math.floor((now - then) / 1000)
    if (diff < 60) return 'just now'
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
    return `${Math.floor(diff / 86400)}d ago`
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Community</Text>
        <TouchableOpacity onPress={() => fetchPosts(false)}>
          <Ionicons name="refresh" size={22} color="#2E2E2E" />
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll} contentContainerStyle={styles.tabsContainer}
      >
        {TABS.map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.tabActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>{tab}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <TouchableOpacity style={styles.askBtn} onPress={() => setModalVisible(true)}>
        <Ionicons name="add" size={20} color="#FFF" style={{ marginRight: 6 }} />
        <Text style={styles.askBtnText}>Ask a Question</Text>
      </TouchableOpacity>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color="#B85C2E" />
          <Text style={styles.loadingText}>Loading posts...</Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#B85C2E']} />}
        >
          {getFilteredPosts().length === 0 && (
            <View style={styles.emptyState}>
              <Ionicons name="chatbubbles-outline" size={48} color="#DDD" />
              <Text style={styles.emptyText}>No posts yet. Be the first!</Text>
            </View>
          )}
          {getFilteredPosts().map((post) => (
            <TouchableOpacity
              key={post.id}
              style={styles.card}
              onPress={() => navigation.navigate('PostDetail', { post })}
            >
              <View style={styles.cardHeader}>
                <View style={styles.avatar}>
                  <Ionicons name="person" size={18} color="#B85C2E" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.authorName}>{post.author_name}</Text>
                  <Text style={styles.timeAgoText}>{timeAgo(post.created_at)}</Text>
                </View>
              </View>

              <Text style={styles.postTitle}>{post.title}</Text>
              {post.body ? <Text style={styles.postBody} numberOfLines={2}>{post.body}</Text> : null}

              {post.tags ? (
                <View style={styles.tagsRow}>
                  {post.tags.split(/\s+/).filter(Boolean).map((tag, idx) => (
                    <Text key={`${tag}-${idx}`} style={styles.tag}>{tag}</Text>
                  ))}
                </View>
              ) : null}

              <View style={styles.cardActions}>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={(e) => { e.stopPropagation(); handleUpvote(post.id, post.upvotes) }}
                >
                  <Ionicons
                    name={upvoted.includes(post.id) ? 'arrow-up-circle' : 'arrow-up-circle-outline'}
                    size={20}
                    color={upvoted.includes(post.id) ? '#B85C2E' : '#888'}
                  />
                  <Text style={[styles.actionText, upvoted.includes(post.id) && { color: '#B85C2E' }]}>
                    {post.upvotes}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => navigation.navigate('PostDetail', { post })}
                >
                  <Ionicons name="chatbubble-outline" size={20} color="#888" />
                  <Text style={styles.actionText}>
                    {answerCounts[post.id] || 0} answers
                  </Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          ))}
          <View style={{ height: 20 }} />
        </ScrollView>
      )}

      <Modal visible={modalVisible} animationType="slide" transparent>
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

            <TextInput
              placeholder="Type your question..."
              placeholderTextColor="#AAA"
              style={styles.modalInput}
              value={newTitle}
              onChangeText={searchSimilar}
            />

            {similarPosts.length > 0 && (
              <View style={styles.similarBox}>
                <Text style={styles.similarTitle}>⚠️ Similar questions already exist:</Text>
                {similarPosts.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    style={styles.similarRow}
                    onPress={() => { setModalVisible(false); setSimilarPosts([]); navigation.navigate('PostDetail', { post: p }) }}
                  >
                    <Text style={styles.similarText}>{p.title}</Text>
                    <Text style={styles.similarMeta}>{p.upvotes} upvotes</Text>
                  </TouchableOpacity>
                ))}
                <Text style={styles.similarHint}>Still different? Continue below 👇</Text>
              </View>
            )}

            <TextInput
              placeholder="Describe your question (optional)..."
              placeholderTextColor="#AAA"
              style={[styles.modalInput, { height: 80, textAlignVertical: 'top' }]}
              multiline value={newBody} onChangeText={setNewBody}
            />
            <TextInput
              placeholder="Tags: #karma #vedas (optional)"
              placeholderTextColor="#AAA"
              style={styles.modalInput}
              value={newTags} onChangeText={setNewTags}
            />

            <TouchableOpacity
              style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
              onPress={handleAsk} disabled={submitting}
            >
              <Text style={styles.submitBtnText}>{submitting ? 'Posting...' : 'Post Question'}</Text>
            </TouchableOpacity>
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
    alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14,
  },
  headerTitle: { fontSize: 22, fontWeight: '700', color: '#2E2E2E' },
  tabsScroll: { maxHeight: 48 },
  tabsContainer: { paddingHorizontal: 16, paddingVertical: 8 },
  tab: {
    paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20,
    backgroundColor: '#EDD9C0', marginRight: 8,
  },
  tabActive: { backgroundColor: '#B85C2E' },
  tabText: { fontSize: 13, color: '#666', fontWeight: '500' },
  tabTextActive: { color: '#FFF', fontWeight: '600' },
  askBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#B85C2E', marginHorizontal: 20, marginVertical: 12,
    paddingVertical: 13, borderRadius: 10,
  },
  askBtnText: { color: '#FFF', fontSize: 15, fontWeight: '600' },
  loadingBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 12, color: '#888', fontSize: 14 },
  scroll: { flex: 1, paddingHorizontal: 16 },
  scrollContent: { paddingBottom: 100 },
  emptyState: { alignItems: 'center', paddingTop: 80 },
  emptyText: { color: '#BBB', fontSize: 16, marginTop: 12 },
  card: {
    backgroundColor: '#FFF', borderRadius: 12, padding: 16, marginBottom: 12,
    borderWidth: 1, borderColor: '#E8D5BC',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04, shadowRadius: 3, elevation: 1,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  avatar: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: '#F5E6D3',
    justifyContent: 'center', alignItems: 'center', marginRight: 10,
  },
  authorName: { fontSize: 14, fontWeight: '600', color: '#2E2E2E' },
  timeAgoText: { fontSize: 12, color: '#999' },
  postTitle: { fontSize: 16, fontWeight: '700', color: '#2E2E2E', marginBottom: 6 },
  postBody: { fontSize: 14, color: '#555', marginBottom: 8, lineHeight: 20 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 },
  tag: {
    fontSize: 12, color: '#B85C2E', backgroundColor: '#FDEEDE',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, marginRight: 6, marginBottom: 4,
  },
  cardActions: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', marginRight: 20 },
  actionText: { fontSize: 13, color: '#888', marginLeft: 4 },
  modalOverlay: {
    flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)',
  },
  modalBox: {
    backgroundColor: '#FFF', borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 20, paddingBottom: 36,
  },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 16,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#2E2E2E' },
  modalInput: {
    borderWidth: 1, borderColor: '#E0D0BB', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 14,
    color: '#2E2E2E', backgroundColor: '#FDFAF6', marginBottom: 12,
  },
  similarBox: {
    backgroundColor: '#FFF8F0', borderWidth: 1, borderColor: '#F0D8B8',
    borderRadius: 10, padding: 12, marginBottom: 12,
  },
  similarTitle: { fontSize: 13, fontWeight: '600', color: '#B85C2E', marginBottom: 8 },
  similarRow: {
    paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F0E0CC',
  },
  similarText: { fontSize: 14, color: '#2E2E2E', marginBottom: 2 },
  similarMeta: { fontSize: 12, color: '#999' },
  similarHint: { fontSize: 12, color: '#888', marginTop: 8, fontStyle: 'italic' },
  submitBtn: {
    backgroundColor: '#B85C2E', paddingVertical: 14,
    borderRadius: 10, alignItems: 'center', marginTop: 4,
  },
  submitBtnText: { color: '#FFF', fontSize: 15, fontWeight: '600' },
})