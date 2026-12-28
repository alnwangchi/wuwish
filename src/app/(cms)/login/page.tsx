'use client';
import React from 'react';
import { message } from 'antd';
import { useForm, SubmitHandler, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { useRouter, useSearchParams } from 'next/navigation';
import { signIn } from '@/services/session';
import InputField from '@/components/InputField';
import Button from '@/components/Button';

const loginSchema = yup
  .object({
    account: yup.string().required(),
    password: yup.string().required()
  })
  .required();

type FormValues = {
  account: string;
  password: string;
};

const Login = () => {
  const router = useRouter();
  const updated = useSearchParams().get('updated') === '1';
  const { handleSubmit, control } = useForm({
    resolver: yupResolver(loginSchema)
  });

  const onSubmit: SubmitHandler<FormValues> = async (data) => {
    if (await signIn(data.account, data.password).catch(() => false)) {
      router.push('/dashboard/list');
    } else {
      message.error('登入失敗，請確認帳號密碼與管理員權限');
    }
  };
  return (
    <div className="container mx-auto flex	justify-center p-4">
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex w-full max-w-sm flex-col rounded-xl bg-white p-6"
      >
        <h1 className="mb-5 text-xl font-bold text-slate-900">管理員登入</h1>
        {updated && (
          <p role="status" className="mb-4 rounded bg-green-50 p-3 text-green-900">
            帳號設定已更新，請重新登入。
          </p>
        )}
        <Controller
          control={control}
          name="account"
          render={(props) => <InputField required label="帳號" {...props} />}
        />

        <Controller
          control={control}
          name="password"
          render={(props) => <InputField required label="密碼" {...props} type="password" />}
        />
        <Button text="登入" />
      </form>
    </div>
  );
};

export default Login;
