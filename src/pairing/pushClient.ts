function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const bytes = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    bytes[i] = rawData.charCodeAt(i);
  }
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export async function enablePushPing(
  workerUrl: string,
  coupleId: string,
  role: 'A' | 'B',
  coupleToken: string
): Promise<void> {
  const base = workerUrl.trim().replace(/\/+$/, '');
  if (!base) throw new Error('Add your Push Worker URL in More → Settings first.');
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('This browser does not support Web Push notifications.');
  }

  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    throw new Error('Notification permission denied.');
  }

  const keyRes = await fetch(`${base}/vapid-public-key`);
  if (!keyRes.ok) throw new Error('Could not reach Push Worker.');
  const { publicKey } = (await keyRes.json()) as { publicKey: string };
  if (!publicKey) throw new Error('Push Worker missing VAPID public key.');

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey)
    });
  }

  const res = await fetch(`${base}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      coupleId,
      role,
      coupleToken,
      subscription: sub.toJSON()
    })
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Push register failed (${res.status})`);
  }
}

export async function sendPushPing(
  workerUrl: string,
  coupleId: string,
  fromRole: 'A' | 'B',
  coupleToken: string
): Promise<{ ok: boolean; message: string }> {
  const base = workerUrl.trim().replace(/\/+$/, '');
  if (!base) {
    return { ok: false, message: 'No Push Worker URL configured — partner just needs to tap Connect.' };
  }
  const res = await fetch(`${base}/ping`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ coupleId, fromRole, coupleToken })
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    return { ok: false, message: text || `Ping failed (${res.status})` };
  }
  return { ok: true, message: 'Sent wakeup ping to partner’s phone!' };
}
