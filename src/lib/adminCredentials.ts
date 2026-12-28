export type AdminProfile = { account: string; canRename: boolean };
export type CredentialChange = { account: string; currentPassword: string; newPassword: string };

export const accountHint = '帳號限 3～32 個英文字母、數字、點、底線或連字號，區分大小寫。';
export const passwordHint = '新密碼至少 12 個字元，最多 72 個 UTF-8 位元組。';
export const validAccount = (name: string) => /^[a-zA-Z0-9._-]{3,32}$/.test(name);

export function changeError(profile: AdminProfile, change: CredentialChange) {
  const { account, currentPassword, newPassword } = change;
  if (account !== profile.account && (!profile.canRename || !validAccount(account)))
    return accountHint;
  if (!currentPassword || currentPassword.length > 4096) return '請輸入目前密碼。';
  if (newPassword) {
    if (
      !newPassword.trim() ||
      [...newPassword].length < 12 ||
      new TextEncoder().encode(newPassword).length > 72
    )
      return passwordHint;
    if (newPassword === currentPassword) return '新密碼不能與目前密碼相同。';
  } else if (account === profile.account) return '請修改帳號或輸入新密碼。';
}
