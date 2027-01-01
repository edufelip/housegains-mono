import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Page } from '@/components/housegains/transition';
import { useAppearance } from '@/features/appearance';
import { SignInScreen, useAuth } from '@/features/auth';
import { HouseGainsApp } from '@/features/housegains-screens';
import ThemePickerScreen from '@/features/onboarding/theme-picker-screen';
import { useLocale } from '@/localization/locale-context';

export default function HouseGainsEntry() {
  const { hydrated, selected, tokens } = useAppearance();
  const auth = useAuth();
  const { diagnostic } = useLocale();
  const spinner = (
    <View
      style={{
        flex: 1,
        backgroundColor: tokens.canvas,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <ActivityIndicator color={tokens.primary} />
    </View>
  );
  if (!hydrated || auth.status === 'loading' || diagnostic.hydration === 'pending')
    return (
      <Page key="loading" motion="fade">
        {spinner}
      </Page>
    );
  if (auth.status === 'signedIn') return <HouseGainsApp />;
  return <SignedOut selected={Boolean(selected)} />;
}

function SignedOut({ selected }: { selected: boolean }) {
  const [startedWithPicker] = useState(!selected);
  if (!selected)
    return (
      <Page key="theme" motion="fade">
        <ThemePickerScreen onContinue={() => {}} />
      </Page>
    );
  return (
    <Page key="auth" motion={startedWithPicker ? 'forward' : 'fade'}>
      <SignInScreen />
    </Page>
  );
}
