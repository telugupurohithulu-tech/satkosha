import * as ImagePicker from 'expo-image-picker'
import { Platform } from 'react-native'
import { supabase } from './supabase'
import { showAlert } from './alert'

const BUCKET = 'profile-media'

export async function pickImage({ aspect = [1, 1], allowsEditing = true, quality = 0.75 } = {}) {
  try {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (status !== 'granted') {
        showAlert(
          'Photos permission needed',
          'Please allow photo library access so you can upload a picture.'
        )
        return null
      }
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing,
      aspect,
      quality,
    })

    if (result.canceled || !result.assets?.[0]) return null
    return result.assets[0]
  } catch (e) {
    showAlert('Could not pick image', e?.message || 'Unable to open photo library.')
    return null
  }
}

export async function uploadProfileMedia(userId, asset, folder = 'posts') {
  if (!userId || !asset?.uri) throw new Error('Missing image or user')

  const mimeType = asset.mimeType || 'image/jpeg'
  const extFromMime = mimeType.split('/')[1]?.replace('jpeg', 'jpg')
  const ext = extFromMime && extFromMime.length <= 5 ? extFromMime : 'jpg'
  const path = `${folder}/${userId}/${Date.now()}.${ext}`

  const response = await fetch(asset.uri)
  const buffer = await response.arrayBuffer()

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, buffer, {
      contentType: mimeType,
      upsert: true,
    })

  if (uploadError) throw uploadError

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  return data.publicUrl
}
