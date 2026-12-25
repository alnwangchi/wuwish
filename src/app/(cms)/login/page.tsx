'use client';
import React from 'react';
import { message } from 'antd';
import { useForm, SubmitHandler, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { useRouter } from 'next/navigation';
import { authenticationService } from '@/hooks/useAuthenticate';
import InputField from '@/components/Input/Input';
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
  const { handleSubmit, control } = useForm({
    resolver: yupResolver(loginSchema)
  });

  const onSubmit: SubmitHandler<FormValues> = async (data) => {
    if (await authenticationService(data.account, data.password).catch(() => false)) {
      router.push('/dashboard/list');
    } else {
      message.error('登入失敗，請確認帳號密碼與管理員權限');
    }
  };
  return (
    <div className="container mx-auto flex	justify-center p-4">
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col">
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
        <Button text="提交" />
      </form>
    </div>
  );
};

export default Login;
