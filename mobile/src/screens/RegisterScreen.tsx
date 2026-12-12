import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import LoginScreen from './LoginScreen';
import type { AuthStackParams } from '../navigation';

type Props = NativeStackScreenProps<AuthStackParams, 'Register'>;

export default function RegisterScreen({ navigation, route }: Props) {
  return (
    <LoginScreen
      navigation={navigation as any}
      route={{ ...route, name: 'Login', params: { initialMode: 'register' } } as any}
    />
  );
}
