import {
  Geist_400Regular,
  Geist_500Medium,
  Geist_700Bold,
  useFonts,
} from '@expo-google-fonts/geist';
import { GeistMono_500Medium } from '@expo-google-fonts/geist-mono';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MotionProvider, useReduceTravel } from '@/components/housegains/transition';
import { statusBarStyleFor, ThemeProvider, useAppearance } from '@/features/appearance';
import { AuthProvider } from '@/features/auth';
import { GamificationProvider } from '@/features/gamification';
import { HouseholdProvider } from '@/features/household';
import { useReminderTokenSync } from '@/features/notifications/reminders';
import { HouseGainsCrashBoundary } from '@/features/observability/crashlytics';
import { LocaleProvider } from '@/localization/locale-context';

function HouseGainsStack() {
  // Invite links can leave the home route mounted alongside the new entry.
  useReminderTokenSync();
  const reduced = useReduceTravel();
  const { tokens } = useAppearance();
  useFonts({ Geist_400Regular, Geist_500Medium, Geist_700Bold, GeistMono_500Medium });
  return (
    <>
      <StatusBar style={statusBarStyleFor(tokens.canvas)} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: reduced ? 'none' : 'slide_from_right',
          contentStyle: { backgroundColor: tokens.canvas },
        }}
      />
    </>
  );
}
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LocaleProvider>
        <ThemeProvider>
          <HouseGainsCrashBoundary>
            <AuthProvider>
              <HouseholdProvider>
                <GamificationProvider>
                  <MotionProvider>
                    <HouseGainsStack />
                  </MotionProvider>
                </GamificationProvider>
              </HouseholdProvider>
            </AuthProvider>
          </HouseGainsCrashBoundary>
        </ThemeProvider>
      </LocaleProvider>
    </SafeAreaProvider>
  );
}
