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
        if (error.code === '23505') throw new Error('errors.usernameTaken')
        throw error
      }
      return data as Profile
    },
    onSuccess: (profile) => qc.setQueryData(['profile', uid], profile),
  })
}

/** The part of the photo to keep, in pixels of the original image (from the cropper). */
export interface CropArea {
  x: number
  y: number
  width: number
  height: number
}

const AVATAR_SIZE = 512
const PREVIEW_MAX = 2048

/**
 * Makes any picked photo safe for the cropper: decodes it (applying the phone's rotation),
 * shrinks it to at most 2048 px and re-encodes it as JPEG.
 * Big camera photos and formats the browser can't show directly would otherwise leave
 * the cropper blank. Throws Error('unsupported-image') if the browser can't read it at all
 * (e.g. an iPhone HEIC file opened in Chrome on Windows).
 */
export async function preparePhoto(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('unsupported-image')
  }
  const scale = Math.min(1, PREVIEW_MAX / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('unsupported-image'))), 'image/jpeg', 0.92),
  )
}

/**
 * Cuts `area` out of the photo (or the centre square if no area), resizes it to 512×512,
 * compresses it as JPEG, uploads it and returns its public URL.
 */
export async function uploadAvatar(userId: string, file: Blob, area?: CropArea): Promise<string> {
  const bitmap = await createImageBitmap(file) // respects the phone's photo rotation (EXIF)
  const side = Math.min(bitmap.width, bitmap.height)
  const src = area ?? { x: (bitmap.width - side) / 2, y: (bitmap.height - side) / 2, width: side, height: side }

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = AVATAR_SIZE
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff' // transparent PNGs get a white background instead of black
  ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, src.x, src.y, src.width, src.height, 0, 0, AVATAR_SIZE, AVATAR_SIZE)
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
