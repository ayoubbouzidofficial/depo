import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useUserId } from '../auth/useAuth'

export interface Profile {
  id: string
  username: string
  full_name: string
  avatar_url: string | null
  main_currency: string
  language: 'en' | 'fr' | 'ar' | 'es' | 'it'
  theme: 'light' | 'dark' | 'system'
  created_at: string
  updated_at: string
}

export type ProfilePatch = Partial<Pick<Profile, 'full_name' | 'username' | 'avatar_url' | 'main_currency' | 'language' | 'theme'>>

export function useMyProfile() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['profile', uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', uid!).single()
      if (error) throw error
      return data as Profile
    },
  })
}

export function useUpdateProfile() {
  const uid = useUserId()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (patch: ProfilePatch) => {
      const { data, error } = await supabase.from('profiles').update(patch).eq('id', uid!).select().single()
      if (error) {
        // 23505 = unique violation (username already used)
        if (error.code === '23505') throw new Error('That username is taken')
        throw error
      }
      return data as Profile
    },
    onSuccess: (profile) => qc.setQueryData(['profile', uid], profile),
  })
}

/** Crops the photo to a square, shrinks it to 256×256 JPEG, uploads it and returns its public URL. */
export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  canvas
    .getContext('2d')!
    .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256)
  bitmap.close()

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process image'))), 'image/jpeg', 0.85),
  )

  const path = `${userId}/avatar.jpg`
  const { error } = await supabase.storage
    .from('avatars')
    .upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' })
  if (error) throw error

  const { data } = supabase.storage.from('avatars').getPublicUrl(path)
  return `${data.publicUrl}?v=${Date.now()}` // ?v= forces phones to show the new photo, not a cached one
}
