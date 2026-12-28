'use client';

import { useState, type FormEvent } from 'react';
import { Input, Modal } from 'antd';
import { updateCredentials } from '@/services/session';
import { accountHint, changeError, passwordHint, type AdminProfile } from '@/lib/adminCredentials';

export default function AccountSettings({ profile }: { profile: AdminProfile }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const account = String(fields.get('account') ?? '').trim();
    const currentPassword = String(fields.get('currentPassword') ?? '');
    const newPassword = String(fields.get('newPassword') ?? '');
    const change = { account, currentPassword, newPassword };
    const invalid = changeError(profile, change);
    if (invalid) return setError(invalid);
    if (newPassword !== fields.get('confirmation')) return setError('兩次輸入的新密碼不一致。');

    setBusy(true);
    setError('');
    try {
      const status = await updateCredentials(change);
      if (status === 200 || status === 401) {
        window.location.replace(status === 200 ? '/login?updated=1' : '/login');
        return;
      }
      if (status === 403) setError('目前密碼不正確或權限已變更，請確認後重試。');
      else if (status === 429) setError('嘗試次數過多，請稍後再試。');
      else if (status === 400 || status === 422)
        setError('無法儲存，請確認帳號格式或改用更強的新密碼。');
      else setError('無法確認儲存結果，請重新登入確認。');
    } catch {
      setError('網路連線中斷，請重新登入確認變更是否生效。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="bg-primary-yellow rounded px-4 py-2 font-semibold text-slate-950 hover:bg-yellow-300"
        onClick={() => {
          setError('');
          setOpen(true);
        }}
      >
        帳號設定
      </button>
      <Modal
        title="管理員帳號設定"
        open={open}
        footer={null}
        destroyOnHidden
        closable={!busy}
        keyboard={!busy}
        mask={{ closable: false }}
        onCancel={() => setOpen(false)}
      >
        <form method="post" onSubmit={submit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block font-medium" htmlFor="account">
              登入帳號
            </label>
            <Input
              id="account"
              name="account"
              defaultValue={profile.account}
              autoComplete="username"
              readOnly={!profile.canRename}
              required
              spellCheck={false}
              autoCapitalize="none"
            />
            <p className="mt-1 text-xs text-slate-600">
              {profile.canRename ? accountHint : '電子郵件登入的管理員只能在此修改密碼。'}
            </p>
          </div>
          <div>
            <label className="mb-1 block font-medium" htmlFor="currentPassword">
              目前密碼
            </label>
            <Input.Password
              id="currentPassword"
              name="currentPassword"
              autoComplete="current-password"
              required
            />
          </div>
          <div>
            <label className="mb-1 block font-medium" htmlFor="newPassword">
              新密碼
            </label>
            <Input.Password
              id="newPassword"
              name="newPassword"
              autoComplete="new-password"
              placeholder="只修改帳號時請留空"
            />
            <p className="mt-1 text-xs text-slate-600">{passwordHint}</p>
          </div>
          <div>
            <label className="mb-1 block font-medium" htmlFor="confirmation">
              確認新密碼
            </label>
            <Input.Password id="confirmation" name="confirmation" autoComplete="new-password" />
          </div>
          <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-950">
            儲存後，所有裝置都需要重新登入後台。
          </p>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => setOpen(false)}
              className="rounded border px-4 py-2"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
            >
              {busy ? '儲存中…' : '儲存並重新登入'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
