import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useState } from 'react';
import { Field } from '../../components/Field/Field';
import { uk } from '../../strings/uk';
import styles from './LoginScreen.module.css';

type Props = {
  value: string;
  onValueChange: (value: string) => void;
  error: string | null;
  hint?: string;
  disabled: boolean;
  /** For password managers: the saved password or a new one. */
  autoComplete: 'current-password' | 'new-password';
};

/** «Пароль» with «Показати пароль» / «Сховати пароль» (spec/login.md, «Екран»). */
export const PasswordField = forwardRef<HTMLInputElement, Props>(function PasswordField(props, ref) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <Field
      {...props}
      ref={ref}
      label={uk.login.passwordLabel}
      type={shown ? 'text' : 'password'}
      name="password"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      trailing={
        <button
          type="button"
          className={styles.eye}
          disabled={props.disabled}
          aria-label={shown ? uk.login.hidePassword : uk.login.showPassword}
          onClick={() => setShown((v) => !v)}
          data-icon
        >
          <Icon aria-hidden="true" />
        </button>
      }
    />
  );
});
