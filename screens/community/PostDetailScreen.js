import React, { useState, useEffect } from 'react'
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  StatusBar, TextInput, KeyboardAvoidingView,
  Platform, ActivityIndicator, Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../../lib/supabase'

export default function PostDetailScreen({ route, navigation }) {
  const { post } = route.params
  const [answers, setAnswers] = useState([])
  const [loading, setLoading] = useState(true)
  const [newAnswer, setNewAnswer] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [authorName, setAuthorName] = useState('Scholar')

  useEffect(() => {
    fetchAnswers()
    const loadAuthor = async () => {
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
    loadAuthor()
  }, [])

  const fetchAnswers = async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('answers')
        .select('*')
        .eq('post_id', post.id)
        .order('created_at', { ascending: true })
      if (error) throw error
      setAnswers(data || [])
    } catch (error) {
      console.log('Error fetching answers:', error.message)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmitAnswer = async () => {
    if (!newAnswer.trim()) return
    setSubmitting(true)
    try {
      const { error } = await supabase
        .from('answers')
        .insert({
          post_id: post.id,
          body: newAnswer.trim(),
          author_name: authorName,
        })
      if (error) throw error
      setNewAnswer('')
      fetchAnswers()
    } catch (error) {
      Alert.alert('Could not submit answer', error.message)
    } finally {
      setSubmitting(false)
    }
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
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#2E2E2E" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Discussion</Text>
        <View style={{ width: 24 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>

          {/* Question Card */}
          <View style={styles.questionCard}>
            <View style={styles.cardHeader}>
              <View style={styles.avatar}>
                <Ionicons name="person" size={18} color="#B85C2E" />
              </View>
              <View>
                <Text style={styles.authorName}>{post.author_name}</Text>
                <Text style={styles.timeAgo}>{timeAgo(post.created_at)}</Text>
              </View>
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
              <Ionicons name="arrow-up-circle" size={16} color="#B85C2E" />
              <Text style={styles.statsText}>{post.upvotes} upvotes</Text>
              <Ionicons name="chatbubble-outline" size={16} color="#888" style={{ marginLeft: 12 }} />
              <Text style={styles.statsText}>{answers.length} answers</Text>
            </View>
          </View>

          {/* Answers Section */}
          <Text style={styles.answersHeading}>
            {answers.length === 0 ? 'No answers yet — be the first!' : `${answers.length} Answer${answers.length > 1 ? 's' : ''}`}
          </Text>

          {loading ? (
            <ActivityIndicator size="large" color="#B85C2E" style={{ marginTop: 20 }} />
          ) : (
            answers.map((answer, index) => (
              <View key={answer.id} style={styles.answerCard}>
                <View style={styles.answerHeader}>
                  <View style={styles.answerAvatar}>
                    <Ionicons name="person" size={16} color="#B85C2E" />
                  </View>
                  <View>
                    <Text style={styles.answerAuthor}>{answer.author_name}</Text>
                    <Text style={styles.answerTime}>{timeAgo(answer.created_at)}</Text>
                  </View>
                  {index === 0 && answers.length > 1 && (
                    <View style={styles.topAnswerBadge}>
                      <Text style={styles.topAnswerText}>Top Answer</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.answerBody}>{answer.body}</Text>
              </View>
            ))
          )}

          <View style={{ height: 20 }} />
        </ScrollView>

        {/* Answer Input — paddingBottom clears the Android system nav bar */}
        <View style={styles.answerInputBox}>
          <TextInput
            placeholder="Write your answer..."
            placeholderTextColor="#AAA"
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
            <Ionicons name="send" size={20} color="#FFF" />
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
    alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#2E2E2E' },
  scroll: { flex: 1, paddingHorizontal: 16 },
  questionCard: {
    backgroundColor: '#FFF', borderRadius: 16, padding: 18,
    marginBottom: 20, borderWidth: 1, borderColor: '#E8D5BC',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  avatar: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: '#F5E6D3',
    justifyContent: 'center', alignItems: 'center', marginRight: 10,
  },
  authorName: { fontSize: 14, fontWeight: '600', color: '#2E2E2E' },
  timeAgo: { fontSize: 12, color: '#999' },
  questionTitle: { fontSize: 18, fontWeight: '700', color: '#2E2E2E', marginBottom: 8, lineHeight: 26 },
  questionBody: { fontSize: 14, color: '#555', lineHeight: 22, marginBottom: 12 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  tag: {
    fontSize: 12, color: '#B85C2E', backgroundColor: '#F5E6D3',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, fontWeight: '500',
  },
  statsRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F0E0CC' },
  statsText: { fontSize: 13, color: '#888', marginLeft: 4 },
  answersHeading: { fontSize: 16, fontWeight: '700', color: '#2E2E2E', marginBottom: 12, marginLeft: 4 },
  answerCard: {
    backgroundColor: '#FFF', borderRadius: 12, padding: 16, marginBottom: 12,
    borderWidth: 1, borderColor: '#E8D5BC',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03, shadowRadius: 2, elevation: 1,
  },
  answerHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  answerAvatar: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: '#F5E6D3',
    justifyContent: 'center', alignItems: 'center', marginRight: 10,
  },
  answerAuthor: { fontSize: 13, fontWeight: '600', color: '#2E2E2E' },
  answerTime: { fontSize: 11, color: '#999' },
  topAnswerBadge: {
    marginLeft: 'auto', backgroundColor: '#F5E6D3',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6,
  },
  topAnswerText: { fontSize: 11, color: '#B85C2E', fontWeight: '700' },
  answerBody: { fontSize: 14, color: '#444', lineHeight: 22 },
  answerInputBox: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: '#FFF',
    borderTopWidth: 1,
    borderTopColor: '#E8D5BC',
  },
  answerInput: {
    flex: 1, backgroundColor: '#F7F1E8', borderRadius: 20,
    paddingHorizontal: 16, paddingVertical: 10, fontSize: 14,
    color: '#2E2E2E', maxHeight: 100, borderWidth: 1, borderColor: '#E8D5BC',
    marginRight: 10,
  },
  sendBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#B85C2E', justifyContent: 'center', alignItems: 'center',
  },
})