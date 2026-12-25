import React, { useState, useEffect, useCallback } from 'react'
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image,
  StatusBar, TextInput, KeyboardAvoidingView, Share,
  Platform, ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../../lib/supabase'
import { showAlert, showConfirm } from '../../lib/alert'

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

export default function PostDetailScreen({ route, navigation }) {
  const [post, setPost] = useState(route.params.post)
  const [answers, setAnswers] = useState([])
  const [answerUpvotes, setAnswerUpvotes] = useState(new Set())
  const [postUpvoted, setPostUpvoted] = useState(false)
  const [isSaved, setIsSaved] = useState(false)

  const [loading, setLoading] = useState(true)
  const [newAnswer, setNewAnswer] = useState('')
  const [replyTo, setReplyTo] = useState(null) // { id, name }
  const [submitting, setSubmitting] = useState(false)

  const [userId, setUserId] = useState(null)
  const [hasProfile, setHasProfile] = useState(false)
  const [authorName, setAuthorName] = useState('Scholar')

  const isPostOwner = Boolean(userId && post.author_id && post.author_id === userId)

  const loadThread = useCallback(async () => {
    setLoading(true)
    try {
      const [{ data: { user } }, { data: postFresh }, { data: answersData, error }] = await Promise.all([
        supabase.auth.getUser(),
        supabase
          .from('posts')
          .select('*, profiles:author_id(id, full_name, surname, first_name, title, designation, avatar_url, is_verified)')
          .eq('id', post.id)
          .maybeSingle(),
        supabase
          .from('answers')
          .select('*, profiles:author_id(id, full_name, surname, first_name, title, designation, avatar_url, is_verified)')
          .eq('post_id', post.id)
          .order('is_accepted', { ascending: false })
          .order('upvotes', { ascending: false })
          .order('created_at', { ascending: true }),
      ])
      if (error) throw error
      if (postFresh) setPost(postFresh)
      setAnswers(answersData || [])

      if (user) {
        setUserId(user.id)
        const [profRes, pUpRes, sRes, aUpRes] = await Promise.all([
          supabase.from('profiles').select('id, full_name, first_name').eq('id', user.id).maybeSingle(),
          supabase.from('post_upvotes').select('id').eq('post_id', post.id).eq('user_id', user.id).maybeSingle(),
          supabase.from('saved_posts').select('id').eq('post_id', post.id).eq('user_id', user.id).maybeSingle(),
          supabase.from('answer_upvotes').select('answer_id').eq('user_id', user.id),
        ])
        setHasProfile(Boolean(profRes?.data))
        const fallback = user.email ? user.email.split('@')[0] : 'Scholar'
        setAuthorName(profRes?.data?.full_name?.trim() || profRes?.data?.first_name?.trim() || fallback)
        setPostUpvoted(Boolean(pUpRes?.data))
        setIsSaved(Boolean(sRes?.data))
        setAnswerUpvotes(new Set((aUpRes?.data || []).map((r) => r.answer_id)))
      }
    } catch (e) {
      console.log('PostDetail load error:', e?.message)
    } finally {
      setLoading(false)
    }
  }, [post.id])

  useEffect(() => {
    loadThread()
  }, [loadThread])

  const openProfile = (authorId) => {
    if (!authorId) return
    if (authorId === userId) navigation.navigate('Profile')
    else navigation.navigate('PublicProfile', { profileId: authorId })
  }

  const handleTogglePostUpvote = async () => {
    if (!userId) return
    const next = !postUpvoted
    setPostUpvoted(next)
    setPost((p) => ({ ...p, upvotes: Math.max(0, (p.upvotes || 0) + (next ? 1 : -1)) }))
    try {
      if (next) {
        await supabase.from('post_upvotes').insert({ post_id: post.id, user_id: userId })
      } else {
        await supabase.from('post_upvotes').delete().eq('post_id', post.id).eq('user_id', userId)
      }
    } catch (e) {
      loadThread()
    }
  }

  const handleToggleSave = async () => {
    if (!userId) return
    const next = !isSaved
    setIsSaved(next)
    try {
      if (next) {
        await supabase.from('saved_posts').insert({ post_id: post.id, user_id: userId })
      } else {
        await supabase.from('saved_posts').delete().eq('post_id', post.id).eq('user_id', userId)
      }
    } catch (e) {
      loadThread()
    }
  }

  const handleShare = async () => {
    try {
      await Share.share({
        message: `${post.title}\n${post.body ? `\n${post.body}\n` : ''}\n(${answers.length} answers on Satkosha Community)`,
      })
    } catch (e) {
      console.log('Share error:', e?.message)
    }
  }

  const handleToggleAnswerUpvote = async (ans) => {
    if (!userId) return
    const already = answerUpvotes.has(ans.id)
    setAnswerUpvotes((prev) => {
      const next = new Set(prev)
      if (already) next.delete(ans.id)
      else next.add(ans.id)
      return next
    })
    setAnswers((prev) =>
      prev.map((a) =>
        a.id === ans.id ? { ...a, upvotes: Math.max(0, (a.upvotes || 0) + (already ? -1 : 1)) } : a
      )
    )
    try {
      if (already) {
        await supabase.from('answer_upvotes').delete().eq('answer_id', ans.id).eq('user_id', userId)
      } else {
        await supabase.from('answer_upvotes').insert({ answer_id: ans.id, user_id: userId })
      }
    } catch (e) {
      loadThread()
    }
  }

  const handleAcceptAnswer = async (ans) => {
    if (!isPostOwner) return
    try {
      const turningOff = ans.is_accepted
      await supabase.from('answers').update({ is_accepted: false }).eq('post_id', post.id)
      if (!turningOff) {
        await supabase.from('answers').update({ is_accepted: true }).eq('id', ans.id)
        await supabase.from('posts').update({ accepted_answer_id: ans.id }).eq('id', post.id)
      } else {
        await supabase.from('posts').update({ accepted_answer_id: null }).eq('id', post.id)
      }
      await loadThread()
    } catch (e) {
      showAlert('Could not mark best answer', e?.message)
    }
  }

  const handleDeleteAnswer = (ansId) => {
    showConfirm('Delete answer', 'Remove this reply?', async () => {
      const { error } = await supabase.from('answers').delete().eq('id', ansId)
      if (error) {
        showAlert('Could not delete', error.message)
        return
      }
      await loadThread()
    }, 'Delete')
  }

  const handleSubmitAnswer = async () => {
    if (!newAnswer.trim()) return
    setSubmitting(true)
    try {
      const { error } = await supabase.from('answers').insert({
        post_id: post.id,
        body: newAnswer.trim(),
        author_name: authorName,
        author_id: hasProfile ? userId : null,
        parent_answer_id: replyTo?.id || null,
      })
      if (error) throw error
      setNewAnswer('')
      setReplyTo(null)
      await loadThread()
    } catch (e) {
      showAlert('Could not submit answer', e?.message)
    } finally {
      setSubmitting(false)
    }
  }

  const topLevelAnswers = answers.filter((a) => !a.parent_answer_id)
  const repliesByParent = {}
  for (const ans of answers) {
    if (ans.parent_answer_id) {
      if (!repliesByParent[ans.parent_answer_id]) repliesByParent[ans.parent_answer_id] = []
      repliesByParent[ans.parent_answer_id].push(ans)
    }
  }

  const postAuthor = post.profiles
  const postAuthorName = formatDisplayName(postAuthor, post.author_name)

  const renderAnswer = (ans, isReply = false) => {
    const ap = ans.profiles
    const aName = formatDisplayName(ap, ans.author_name)
    const isUp = answerUpvotes.has(ans.id)
    const isMine = userId && ans.author_id === userId

    return (
      <View
        key={ans.id}
        style={[
          styles.answerCard,
          ans.is_accepted && styles.acceptedCard,
          isReply && styles.replyCard,
        ]}
      >
        {ans.is_accepted ? (
          <View style={styles.bestBanner}>
            <Ionicons name="checkmark-circle" size={14} color="#2E6B4F" />
            <Text style={styles.bestBannerText}>Best Answer</Text>
          </View>
        ) : null}

        <View style={styles.answerHeader}>
          <TouchableOpacity
            style={styles.authorRow}
            onPress={() => openProfile(ans.author_id)}
            disabled={!ans.author_id}
          >
            {ap?.avatar_url ? (
              <Image source={{ uri: ap.avatar_url }} style={styles.answerAvatarImg} />
            ) : (
              <View style={styles.answerAvatar}>
                <Ionicons name="person" size={14} color="#B85C2E" />
              </View>
            )}
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={styles.answerAuthor}>{aName}</Text>
                {ap?.is_verified ? <Ionicons name="checkmark-circle" size={13} color="#B85C2E" /> : null}
              </View>
              <Text style={styles.answerTime}>
                {[ap?.designation, timeAgo(ans.created_at)].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </TouchableOpacity>

          {isMine ? (
            <TouchableOpacity onPress={() => handleDeleteAnswer(ans.id)}>
              <Ionicons name="trash-outline" size={16} color="#C0392B" />
            </TouchableOpacity>
          ) : null}
        </View>

        <Text style={styles.answerBody}>{ans.body}</Text>

        <View style={styles.answerActions}>
          <TouchableOpacity
            style={[styles.miniBtn, isUp && styles.miniBtnActive]}
            onPress={() => handleToggleAnswerUpvote(ans)}
          >
            <Ionicons
              name={isUp ? 'arrow-up-circle' : 'arrow-up-circle-outline'}
              size={16}
              color={isUp ? '#B85C2E' : '#7A6E5D'}
            />
            <Text style={[styles.miniBtnText, isUp && { color: '#B85C2E' }]}>
              {ans.upvotes || 0}
            </Text>
          </TouchableOpacity>

          {!isReply ? (
            <TouchableOpacity
              style={styles.miniBtn}
              onPress={() => setReplyTo({ id: ans.id, name: aName })}
            >
              <Ionicons name="return-down-forward-outline" size={15} color="#7A6E5D" />
              <Text style={styles.miniBtnText}>Reply</Text>
            </TouchableOpacity>
          ) : null}

          {!isReply && isPostOwner ? (
            <TouchableOpacity
              style={[styles.miniBtn, ans.is_accepted && styles.bestBtnActive]}
              onPress={() => handleAcceptAnswer(ans)}
            >
              <Ionicons
                name={ans.is_accepted ? 'checkmark-circle' : 'checkmark-circle-outline'}
                size={15}
                color={ans.is_accepted ? '#2E6B4F' : '#7A6E5D'}
              />
              <Text style={[styles.miniBtnText, ans.is_accepted && { color: '#2E6B4F' }]}>
                {ans.is_accepted ? 'Accepted' : 'Mark Best'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {!isReply && (repliesByParent[ans.id] || []).length > 0 ? (
          <View style={styles.repliesWrap}>
            {(repliesByParent[ans.id] || []).map((reply) => renderAnswer(reply, true))}
          </View>
        ) : null}
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#2E2E2E" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Discussion</Text>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <TouchableOpacity onPress={handleToggleSave}>
            <Ionicons
              name={isSaved ? 'bookmark' : 'bookmark-outline'}
              size={22}
              color={isSaved ? '#B85C2E' : '#2E2E2E'}
            />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleShare}>
            <Ionicons name="share-social-outline" size={22} color="#B85C2E" />
          </TouchableOpacity>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.questionCard}>
            <TouchableOpacity
              style={styles.cardHeader}
              onPress={() => openProfile(post.author_id)}
              disabled={!post.author_id}
            >
              {postAuthor?.avatar_url ? (
                <Image source={{ uri: postAuthor.avatar_url }} style={styles.avatarImg} />
              ) : (
                <View style={styles.avatar}>
                  <Ionicons name="person" size={18} color="#B85C2E" />
                </View>
              )}
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={styles.authorName}>{postAuthorName}</Text>
                  {postAuthor?.is_verified ? (
                    <Ionicons name="checkmark-circle" size={15} color="#B85C2E" />
                  ) : null}
                </View>
                <Text style={styles.timeAgo}>
                  {[postAuthor?.designation, timeAgo(post.created_at)].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </TouchableOpacity>

            <View style={styles.categoryBadge}>
              <Text style={styles.categoryBadgeText}>{post.category || 'Doubt'}</Text>
            </View>

            <Text style={styles.questionTitle}>{post.title}</Text>
            {post.body ? <Text style={styles.questionBody}>{post.body}</Text> : null}

            {post.tags ? (
              <View style={styles.tagsRow}>
                {post.tags.split(/\s+/).filter(Boolean).map((tag, idx) => (
                  <Text key={`${tag}-${idx}`} style={styles.tag}>{tag}</Text>
                ))}
              </View>
            ) : null}

            <View style={styles.statsRow}>
              <TouchableOpacity
                style={[styles.miniBtn, postUpvoted && styles.miniBtnActive]}
                onPress={handleTogglePostUpvote}
              >
                <Ionicons
                  name={postUpvoted ? 'arrow-up-circle' : 'arrow-up-circle-outline'}
                  size={18}
                  color={postUpvoted ? '#B85C2E' : '#7A6E5D'}
                />
                <Text style={[styles.miniBtnText, postUpvoted && { color: '#B85C2E' }]}>
                  {post.upvotes || 0} upvotes
                </Text>
              </TouchableOpacity>
              <Text style={styles.statsText}>{answers.length} replies</Text>
            </View>
          </View>

          <Text style={styles.answersHeading}>
            {answers.length === 0
              ? 'No answers yet — be the first!'
              : `${topLevelAnswers.length} Answer${topLevelAnswers.length > 1 ? 's' : ''}`}
          </Text>

          {loading ? (
            <ActivityIndicator size="large" color="#B85C2E" style={{ marginTop: 20 }} />
          ) : (
            topLevelAnswers.map((ans) => renderAnswer(ans, false))
          )}

          <View style={{ height: 24 }} />
        </ScrollView>

        {replyTo ? (
          <View style={styles.replyingBar}>
            <Text style={styles.replyingText}>Replying to {replyTo.name}</Text>
            <TouchableOpacity onPress={() => setReplyTo(null)}>
              <Ionicons name="close-circle" size={18} color="#8B6D50" />
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.answerInputBox}>
          <TextInput
            placeholder={replyTo ? `Reply to ${replyTo.name}...` : 'Write your answer...'}
            placeholderTextColor="#A89B89"
            style={styles.answerInput}
            value={newAnswer}
            onChangeText={setNewAnswer}
            multiline
          />
          <TouchableOpacity
            style={[styles.sendBtn, (!newAnswer.trim() || submitting) && { opacity: 0.5 }]}
            onPress={handleSubmitAnswer}
            disabled={!newAnswer.trim() || submitting}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Ionicons name="send" size={19} color="#FFF" />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F1E8' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: '#E8D5BC',
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#2E2E2E' },
  scroll: { flex: 1, paddingHorizontal: 16, paddingTop: 12 },
  questionCard: {
    backgroundColor: '#FFF', borderRadius: 16, padding: 16,
    marginBottom: 18, borderWidth: 1, borderColor: '#E8D5BC',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  avatar: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: '#F5E6D3',
    justifyContent: 'center', alignItems: 'center',
  },
  avatarImg: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F5E6D3' },
  authorName: { fontSize: 14, fontWeight: '700', color: '#2E2E2E' },
  timeAgo: { fontSize: 11, color: '#8B7F74', marginTop: 1 },
  categoryBadge: {
    alignSelf: 'flex-start', backgroundColor: '#F5E6D3',
    borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, marginBottom: 8,
  },
  categoryBadgeText: { fontSize: 11, fontWeight: '700', color: '#7A4E2D' },
  questionTitle: { fontSize: 18, fontWeight: '700', color: '#2E2E2E', marginBottom: 8, lineHeight: 25 },
  questionBody: { fontSize: 14, color: '#4A4139', lineHeight: 22, marginBottom: 10 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  tag: {
    fontSize: 11, color: '#B85C2E', backgroundColor: '#FDEEDE',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F0E0CC',
  },
  statsText: { fontSize: 12, color: '#8B7F74', fontWeight: '600' },
  answersHeading: { fontSize: 15, fontWeight: '700', color: '#2E2E2E', marginBottom: 10, marginLeft: 2 },
  answerCard: {
    backgroundColor: '#FFF', borderRadius: 14, padding: 14, marginBottom: 12,
    borderWidth: 1, borderColor: '#E8D5BC',
  },
  acceptedCard: { borderColor: '#8BC3A3', backgroundColor: '#F7FCF9' },
  replyCard: { marginTop: 8, marginBottom: 0, backgroundColor: '#FDFAF6', padding: 12 },
  bestBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 8,
    alignSelf: 'flex-start', backgroundColor: '#EAF4EE', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6,
  },
  bestBannerText: { fontSize: 11, fontWeight: '700', color: '#2E6B4F' },
  answerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  answerAvatar: {
    width: 30, height: 30, borderRadius: 15, backgroundColor: '#F5E6D3',
    justifyContent: 'center', alignItems: 'center',
  },
  answerAvatarImg: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#F5E6D3' },
  answerAuthor: { fontSize: 13, fontWeight: '700', color: '#2E2E2E' },
  answerTime: { fontSize: 11, color: '#8B7F74' },
  answerBody: { fontSize: 14, color: '#3E362F', lineHeight: 21 },
  answerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  miniBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, backgroundColor: '#F7F1E8',
  },
  miniBtnActive: { backgroundColor: '#FDEEDE' },
  bestBtnActive: { backgroundColor: '#EAF4EE' },
  miniBtnText: { fontSize: 12, fontWeight: '600', color: '#7A6E5D' },
  repliesWrap: { marginTop: 8, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: '#E8D5BC' },
  replyingBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#FFF3E0', paddingHorizontal: 16, paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: '#E8D5BC',
  },
  replyingText: { fontSize: 12, fontWeight: '700', color: '#7A4E2D' },
  answerInputBox: {
    flexDirection: 'row', alignItems: 'flex-end',
    paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12,
    backgroundColor: '#FFF', borderTopWidth: 1, borderTopColor: '#E8D5BC',
  },
  answerInput: {
    flex: 1, backgroundColor: '#F7F1E8', borderRadius: 20,
    paddingHorizontal: 16, paddingVertical: 10, fontSize: 14,
    color: '#2E2E2E', maxHeight: 100, borderWidth: 1, borderColor: '#E8D5BC', marginRight: 10,
  },
  sendBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#B85C2E', justifyContent: 'center', alignItems: 'center',
  },
})
