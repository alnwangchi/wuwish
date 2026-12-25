import { Input } from 'antd';
import type { InputProps } from 'antd';
import type { ControllerFieldState } from 'react-hook-form';

interface InputFieldProps {
  label: string;
  required?: boolean;
  type?: 'input' | 'password';
  placeholder?: string;
  field: Pick<InputProps, 'name' | 'value' | 'onChange' | 'onBlur' | 'disabled'>;
  fieldState: ControllerFieldState;
}

export default function InputField({
  label,
  required = true,
  type = 'input',
  placeholder = '',
  field,
  fieldState
}: InputFieldProps) {
  const Control = type === 'password' ? Input.Password : Input;
  return (
    <div className="mb-4">
      <label className={required ? 'labelText-required labelText' : 'labelText'}>{label}</label>
      <Control {...field} className="py-2" placeholder={placeholder} />
      {fieldState.error && <p className="errorInput">{fieldState.error.message}</p>}
    </div>
  );
}
