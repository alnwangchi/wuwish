const base = 'https://api.line.me/v2/bot';

export function validGroupId(id) {
  return typeof id === 'string' && /^C[0-9a-fA-F]{32}$/.test(id);
}

export async function groupMatches(fetcher, token, id, name) {
  if (!validGroupId(id) || !name) return false;
  const response = await fetcher(`${base}/group/${id}/summary`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) return false;
  const summary = await response.json();
  return summary.groupId === id && summary.groupName === name;
}

export async function attempt(fetcher, token, config, item) {
  // A claimed record snapshots its destination and message. Configuration
  // changes must not redirect a retry to another group.
  if (item.group_id !== config.groupId || item.group_name !== config.groupName) {
    return { outcome: 'rejected', error: 'destination_configuration_changed' };
  }
  try {
    if (!(await groupMatches(fetcher, token, item.group_id, item.group_name))) {
      return { outcome: 'rejected', error: 'group_verification_failed' };
    }
  } catch {
    return { outcome: 'rejected', error: 'group_check_unavailable' };
  }

  try {
    const response = await fetcher(`${base}/message/push`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Line-Retry-Key': item.retry_key
      },
      body: JSON.stringify({
        to: item.group_id,
        messages: [{ type: 'text', text: item.message }]
      }),
      signal: AbortSignal.timeout(12000)
    });
    if (response.status === 200) {
      return { outcome: 'accepted', requestId: response.headers.get('x-line-request-id') };
    }
    const accepted = response.headers.get('x-line-accepted-request-id');
    if (response.status === 409 && accepted) {
      return { outcome: 'accepted', requestId: accepted };
    }
    if (response.status >= 400 && response.status < 500 && response.status !== 409) {
      return { outcome: 'rejected', error: `line_http_${response.status}` };
    }
    return { outcome: 'uncertain', error: `line_http_${response.status}` };
  } catch {
    return { outcome: 'uncertain', error: 'line_push_unconfirmed' };
  }
}

export async function verifySignature(bytes, signature, secret) {
  if (!signature || !secret) return false;
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const supplied = Uint8Array.from(atob(signature), (c) => c.charCodeAt(0));
    return await crypto.subtle.verify('HMAC', key, supplied, bytes);
  } catch {
    return false;
  }
}

export function joinedGroups(payload) {
  if (!Array.isArray(payload?.events)) return [];
  return [
    ...new Set(
      payload.events
        .filter((event) => event?.type === 'join' && event.source?.type === 'group')
        .map((event) => event.source.groupId)
        .filter(validGroupId)
    )
  ];
}
