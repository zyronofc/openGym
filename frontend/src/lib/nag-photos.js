// The meal pictures. On the phone each is a JPEG in the app's own folder; in a browser, IndexedDB.
// They never leave the device: S.nag only carries the picture's id. Drawn anew on a canvas before
// saving, so the file is small and the place it was taken is not in it.
import { MOBILE } from './mobile.js'

const EDGE = 1080
const DIR = 'nagfit-meals'
const urls = new Map()

export async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const k = Math.min(1, EDGE / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k))
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close?.()
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.82))
}
const asBase64 = blob => new Promise((res, rej) => {
  const r = new FileReader()
  r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error)
  r.readAsDataURL(blob)
})

let dbP = null
const idb = () => dbP || (dbP = new Promise((res, rej) => {
  const q = indexedDB.open('nagfit-meals', 1)
  q.onupgradeneeded = () => q.result.createObjectStore('p')
  q.onsuccess = () => res(q.result); q.onerror = () => { dbP = null; rej(q.error) }
}))
const tx = async (mode, fn) => {
  const db = await idb()
  return new Promise((res, rej) => { const q = fn(db.transaction('p', mode).objectStore('p')); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error) })
}
const fs = async () => { const m = await import('@capacitor/filesystem'); return { F: m.Filesystem, directory: m.Directory.Data } }

/** Shrinks and saves a picture; resolves with its id. Rejects when it is not a picture. */
export async function saveMealPhoto(file) {
  const blob = await shrink(file)
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  if (MOBILE) {
    const { F, directory } = await fs()
    await F.writeFile({ path: `${DIR}/${id}.jpg`, data: await asBase64(blob), directory, recursive: true })
  } else await tx('readwrite', s => s.put(blob, id))
  urls.set(id, URL.createObjectURL(blob))
  return id
}
/** An address an <img> can show, or null when the picture is gone. */
export async function mealPhotoUrl(id) {
  if (urls.has(id)) return urls.get(id)
  try {
    let url = null
    if (MOBILE) {
      const { F, directory } = await fs()
      const { Capacitor } = await import('@capacitor/core')
      const path = `${DIR}/${id}.jpg`
      await F.stat({ path, directory })
      url = Capacitor.convertFileSrc((await F.getUri({ path, directory })).uri)
    } else {
      const blob = await tx('readonly', s => s.get(id))
      if (blob) url = URL.createObjectURL(blob)
    }
    if (url) urls.set(id, url)
    return url
  } catch { return null }
}
/** The JPEG as base64, for the AI the person connected. Null when it is gone. */
export async function mealPhotoBase64(id) {
  try {
    if (MOBILE) { const { F, directory } = await fs(); return String((await F.readFile({ path: `${DIR}/${id}.jpg`, directory })).data) }
    const blob = await tx('readonly', s => s.get(id))
    return blob ? await asBase64(blob) : null
  } catch { return null }
}
export async function dropMealPhoto(id) {
  urls.delete(id)
  try {
    if (MOBILE) { const { F, directory } = await fs(); await F.deleteFile({ path: `${DIR}/${id}.jpg`, directory }) }
    else await tx('readwrite', s => s.delete(id))
  } catch { /* gone already */ }
}
