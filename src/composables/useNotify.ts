// Thin wrapper around tauri-plugin-notification. Browser preview
// degrades to a console.info — keeps callers from having to guard
// on isTauri() every time.

import { isTauri } from './useIsTauri'

let permissionChecked = false

async function ensurePermission(): Promise<boolean> {
  if (!isTauri()) return false
  const { isPermissionGranted, requestPermission } = await import(
    '@tauri-apps/plugin-notification'
  )
  let granted = await isPermissionGranted()
  if (!granted && !permissionChecked) {
    granted = (await requestPermission()) === 'granted'
    permissionChecked = true
  }
  return granted
}

export interface Notice {
  title: string
  body?: string
}

export async function notify(notice: Notice): Promise<void> {
  if (!isTauri()) {
    console.info('[notify]', notice.title, notice.body ?? '')
    return
  }
  try {
    const granted = await ensurePermission()
    if (!granted) return
    const { sendNotification } = await import('@tauri-apps/plugin-notification')
    sendNotification({
      title: notice.title,
      body: notice.body,
    })
  } catch (err) {
    console.warn('[notify] failed', err)
  }
}
